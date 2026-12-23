#!/bin/bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root="$PWD"
out="${ILS_OUTPUT_DIR:?ILS_OUTPUT_DIR required}"
[[ "$out" == /* && "$out" != "$root"* ]]
mode="${1:---adhoc}"
[[ "$#" -le 1 && ( "$mode" == --adhoc || "$mode" == --simulator ) ]]
sha="$(git rev-parse HEAD)"
[[ "${ILS_GIT_COMMIT:-$sha}" == "$sha" ]]
version="${ILS_VERSION:-0.1.0}"
build="${ILS_BUILD_NUMBER:-$(git rev-list --count HEAD)}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$build" =~ ^[1-9][0-9]*$ ]]
if [[ "$mode" == --adhoc ]]; then
 [[ "${ILS_APPLE_TEAM_ID:-}" =~ ^[A-Z0-9]{10}$ ]] || { echo 'Black Relay needs an Apple Developer Team and an Ad Hoc profile' >&2; exit 2; }
 export APPLE_DEVELOPMENT_TEAM="$ILS_APPLE_TEAM_ID"
fi
export CARGO_TARGET_DIR="${ILS_CARGO_CACHE_DIR:-$out/cargo-target}" CI=1
[[ "$CARGO_TARGET_DIR" == /* && "$CARGO_TARGET_DIR" != "$root"* ]]
export PATH="$(dirname "$(rustup which cargo)"):$PATH"
host="$(rustc -vV | sed -n 's/^host: //p')"
[[ -x "$(rustc --print sysroot)/lib/rustlib/$host/bin/llvm-objcopy" ]] ||
 { echo 'rustup llvm-tools is required by Tauri Swift linkage on Xcode 27' >&2; exit 2; }
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_UPGRADE=1 HOMEBREW_NO_INSTALL_CLEANUP=1
for x in xcodegen pod idevice_id; do command -v "$x" >/dev/null || { echo "required iOS build tool missing: $x" >&2; exit 2; }; done
stage="$out/build-source"
mkdir -p "$out"; mkdir "$stage"
cmp "$root/console/web/ai-team-robot.svg" "$root/desktop/ai-team/launcher/robot.svg"
/usr/bin/ditto "$root/desktop/ai-team/launcher" "$stage/launcher"
mkdir "$stage/src-tauri"
for entry in Cargo.toml Cargo.lock build.rs tauri.conf.json tauri.ios.conf.json icons src; do
 /usr/bin/ditto "$root/desktop/ai-team/src-tauri/$entry" "$stage/src-tauri/$entry"
done
cd "$stage"
phase=preflight
trap 'rc=$?; if ((rc)); then printf "ILS_EVENT {\"stage\":\"%s\",\"state\":\"failed\"}\n" "$phase"; fi' EXIT
printf 'ILS_EVENT {"stage":"preflight","state":"started","message":"生成 iOS 工程与机器人 AppIcon"}\n'
cargo tauri icon launcher/robot.svg --output src-tauri/icons >/dev/null
cfg="$out/tauri-release-ios.json"
printf '{"version":"%s","identifier":"com.ioant.openclaw.aiteam.mobile","bundle":{"iOS":{"bundleVersion":"%s","minimumSystemVersion":"16.0"}}}\n' "$version" "$build" > "$cfg"
cargo tauri ios init --ci --skip-targets-install --config "$cfg"
# Xcode 27 requires an explicit UIKit scene lifecycle declaration. The
# updated Tao runtime supports single-scene apps and owns the delegate.
python3 - <<'PYSCENE'
from pathlib import Path
import plistlib
plists=list(Path("src-tauri/gen/apple").glob("*_iOS/Info.plist")); assert len(plists)==1
p=plists[0]; data=plistlib.loads(p.read_bytes())
data["UIApplicationSceneManifest"]={"UIApplicationSupportsMultipleScenes":False,"UISceneConfigurations":{"UIWindowSceneSessionRoleApplication":[{"UISceneConfigurationName":"Default Configuration","UISceneDelegateClassName":"TaoSceneDelegate"}]}}
p.write_bytes(plistlib.dumps(data))
PYSCENE
generated="$(find src-tauri/gen/apple -type d -name 'AppIcon.appiconset' -print -quit)"
[[ -n "$generated" && -f "$generated/Contents.json" ]] || { echo "generated AppIcon set is missing" >&2; exit 1; }
python3 -c 'import json,pathlib,shutil,sys; out=pathlib.Path(sys.argv[1]); src=pathlib.Path("src-tauri/icons/ios"); names={x["filename"] for x in json.loads((out/"Contents.json").read_text())["images"] if "filename" in x}; assert names; [shutil.copyfile(src/n,out/n) for n in names]' "$generated"
if [[ "$mode" == --adhoc ]]; then
 profile_path="$(/usr/bin/python3 -c '
import base64,datetime,pathlib,plistlib,subprocess,sys
home=pathlib.Path.home(); target=sys.argv[1]+".com.ioant.openclaw.aiteam.mobile"
profiles=[]
for p in (home/"Library/Developer/Xcode/UserData/Provisioning Profiles").glob("*.mobileprovision"):
 d=subprocess.run(["/usr/bin/security","cms","-D","-i",str(p)],capture_output=True)
 if d.returncode:continue
 j=plistlib.loads(d.stdout); ent=j.get("Entitlements",{})
 if j.get("Name")=="Black Relay - Owner iPhone Ad Hoc" and ent.get("application-identifier")==target and not ent.get("get-task-allow") and len(j.get("ProvisionedDevices",[]))==1 and j["ExpirationDate"]>datetime.datetime.utcnow():
  profiles.append(p)
 if len(profiles)>1:raise SystemExit("multiple matching Black Relay signing profiles; resolve explicitly")
if len(profiles)!=1:raise SystemExit("no matching installed Black Relay Ad Hoc profile")
print(profiles[0])
' "$ILS_APPLE_TEAM_ID")"
 [[ -f "$profile_path" ]]
 profile_uuid_plist="$out/build-provision.plist"
 /usr/bin/security cms -D -i "$profile_path" > "$profile_uuid_plist"
 export BLACK_RELAY_PROFILE_UUID="$(/usr/libexec/PlistBuddy -c 'Print :UUID' "$profile_uuid_plist")"
 /bin/rm "$profile_uuid_plist"
 [[ "$BLACK_RELAY_PROFILE_UUID" =~ ^[a-fA-F0-9-]{36}$ ]]
 /usr/bin/python3 -c '
from pathlib import Path
import os,plistlib
paths=list(Path("src-tauri/gen/apple").glob("*.xcodeproj/project.pbxproj")); assert len(paths)==1
p=paths[0]; s=p.read_text(); a="CODE_SIGN_IDENTITY = "+chr(34)+"iPhone Developer"+chr(34)+";"
assert s.count(a)==2
q=chr(34); profile="Black Relay - Owner iPhone Ad Hoc"; uuid=os.environ["BLACK_RELAY_PROFILE_UUID"]
lines=[f"CODE_SIGN_IDENTITY = {q}Apple Distribution{q};","CODE_SIGN_STYLE = Manual;",f"PROVISIONING_PROFILE_SPECIFIER = {q}{profile}{q};",f"PROVISIONING_PROFILE = {q}{uuid}{q};"]
p.write_text(s.replace(a, "\n".join(lines)))
with (p.parent.parent/"ExportOptions.plist").open("wb") as f:
 plistlib.dump(dict(method="release-testing",signingStyle="manual",signingCertificate="Apple Distribution",teamID=os.environ["APPLE_DEVELOPMENT_TEAM"],provisioningProfiles={"com.ioant.openclaw.aiteam.mobile":profile},manageAppVersionAndBuildNumber=False),f)
'

fi
printf 'ILS_EVENT {"stage":"preflight","state":"succeeded"}\n'
phase=build
printf 'ILS_EVENT {"stage":"build","state":"started","message":"编译 Black Relay iOS"}\n'
if [[ "$mode" == --adhoc ]]; then
 cargo tauri ios build --ci --target aarch64 --export-method release-testing --config "$cfg"
 source="$(find "$stage" "$CARGO_TARGET_DIR" -type f -name '*.ipa' -print -quit | head -1)"
 [[ -s "$source" ]]
 artifact="$out/Black-Relay-$version-$build-adhoc.ipa"; cp "$source" "$artifact"
 unzip -q "$artifact" -d "$out/verify-ipa"
 app="$(find "$out/verify-ipa/Payload" -maxdepth 1 -name '*.app' -type d -print -quit)"
 [[ -f "$app/embedded.mobileprovision" ]]
 security cms -D -i "$app/embedded.mobileprovision" > "$out/profile.plist"
 [[ "$(/usr/libexec/PlistBuddy -c 'Print :UUID' "$out/profile.plist")" == "$BLACK_RELAY_PROFILE_UUID" ]]
 /usr/libexec/PlistBuddy -c 'Print :ProvisionedDevices:0' "$out/profile.plist" >/dev/null
 /usr/bin/codesign --verify --deep --strict "$app"
 lane=ios-adhoc; distribution=release-testing; sdk=iphoneos
else
 cargo tauri ios build --ci --no-sign --archive-only --target aarch64-sim --config "$cfg"
 app="$(find "$stage" "$CARGO_TARGET_DIR" -type d -name '*.app' -print -quit | head -1)"
 [[ -d "$app" ]]
 artifact="$out/Black-Relay-$version-$build-iOS-Simulator-arm64.zip"; ditto -c -k --keepParent "$app" "$artifact"
 lane=ios-simulator; distribution=simulator; sdk=iphonesimulator
fi
plist="$app/Info.plist"
/usr/libexec/PlistBuddy -c 'Print :UIApplicationSceneManifest:UISceneConfigurations:UIWindowSceneSessionRoleApplication:0:UISceneDelegateClassName' "$plist" | grep -qx 'TaoSceneDelegate'
/usr/libexec/PlistBuddy -c 'Print :UIApplicationSceneManifest:UIApplicationSupportsMultipleScenes' "$plist" | grep -qx 'false'
for entry in "CFBundleIdentifier|com.ioant.openclaw.aiteam.mobile" "CFBundleVersion|$build" "CFBundleShortVersionString|$version" "DTPlatformName|$sdk"; do
 key="${entry%%|*}"; expected="${entry#*|}"
 [[ "$(/usr/libexec/PlistBuddy -c "Print :$key" "$plist")" == "$expected" ]]
done
execname="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$plist")"
[[ "$(/usr/bin/lipo -archs "$app/$execname")" == arm64 ]]
digest="$(/usr/bin/shasum -a 256 "$artifact" | awk '{print $1}')"
/usr/bin/python3 -c 'import json,sys; p,a,v,b,h,c,l,d=sys.argv[1:]; f=open(p,"x"); json.dump(dict(schema_version=1,lane=l,status="succeeded",platform="ios",artifact=a,version=v,build=b,architecture="arm64",bundle_id="com.ioant.openclaw.aiteam.mobile",distribution=d,sha256=h),f,indent=2); f.write("\n")' "$out/ils-result.json" "$artifact" "$version" "$build" "$digest" "$sha" "$lane" "$distribution"
printf 'ILS_EVENT {"stage":"build","state":"succeeded"}\nILS_EVENT {"stage":"complete","state":"succeeded","message":"Black Relay iOS 产物已校验"}\n'
printf '{"source_commit":"%s"}\n' "$sha" > "$out/source-receipt.json"
trap - EXIT
