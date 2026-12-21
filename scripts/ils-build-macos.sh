#!/bin/bash
set -euo pipefail
umask 077
[[ "${1:---test}" == --test && "$#" -le 1 ]] || { echo "only the macOS internal-test lane is implemented" >&2; exit 2; }
cd "$(dirname "$0")/.."
root="$PWD"
out="${ILS_OUTPUT_DIR:?ILS_OUTPUT_DIR required}"
[[ "$out" == /* && "$out" != "$root"* ]] || { echo "ILS output must be outside the source checkout" >&2; exit 2; }
sha="$(git rev-parse HEAD)"
[[ "${ILS_GIT_COMMIT:-$sha}" == "$sha" ]]
version="${ILS_VERSION:-0.1.0}"
build="${ILS_BUILD_NUMBER:-$(git rev-list --count HEAD)}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$build" =~ ^[1-9][0-9]*$ ]]
mkdir -p "$out"
export CARGO_TARGET_DIR="$out/cargo-target"
cfg="$out/tauri-release.json"
stage="$out/dmg-stage"
artifact="$out/Black-Relay-$version-$build-macOS-arm64-test.dmg"
result="$out/ils-result.json"
[[ ! -e "$result" && ! -e "$artifact" ]]
phase=preflight
trap 'rc=$?; if ((rc)); then printf "ILS_EVENT {\"stage\":\"%s\",\"state\":\"failed\"}\n" "$phase"; fi' EXIT
printf 'ILS_EVENT {"stage":"preflight","state":"started","message":"验证源码版本与 Tauri 工具链"}\n'
cargo tauri --version
printf '{"version":"%s","bundle":{"macOS":{"bundleVersion":"%s"}}}\n' "$version" "$build" > "$cfg"
printf 'ILS_EVENT {"stage":"preflight","state":"succeeded"}\n'
phase=build
printf 'ILS_EVENT {"stage":"build","state":"started","message":"编译并封装 Tauri 桌面客户端"}\n'
cmp "$root/console/web/ai-team-robot.svg" "$root/desktop/ai-team/launcher/robot.svg"
mkdir "$out/build-source"
/usr/bin/ditto "$root/desktop/ai-team/launcher" "$out/build-source/launcher"
mkdir "$out/build-source/src-tauri"
for entry in Cargo.toml Cargo.lock build.rs tauri.conf.json icons src; do /usr/bin/ditto "$root/desktop/ai-team/src-tauri/$entry" "$out/build-source/src-tauri/$entry"; done
cd "$out/build-source"
/usr/bin/env cargo tauri build --target aarch64-apple-darwin --bundles app --config "$cfg" -- --locked
app="$CARGO_TARGET_DIR/aarch64-apple-darwin/release/bundle/macos/Black Relay.app"
plist="$app/Contents/Info.plist"
for entry in "CFBundleIdentifier|com.ioant.openclaw.aiteam" "CFBundleVersion|$build" "CFBundleShortVersionString|$version"; do
 key="${entry%%|*}"; expected="${entry#*|}"
 [[ "$(/usr/libexec/PlistBuddy -c "Print :$key" "$plist")" == "$expected" ]]
done
[[ "$(/usr/bin/lipo -archs "$app/Contents/MacOS/openclaw-ai-team")" == arm64 ]]
/usr/bin/codesign --force --sign - --timestamp=none "$app"
/usr/bin/codesign --verify --deep --strict "$app"
printf 'ILS_EVENT {"stage":"build","state":"succeeded"}\n'
phase=package
printf 'ILS_EVENT {"stage":"package","state":"started","message":"创建并校验 DMG"}\n'
mkdir "$stage"
/usr/bin/ditto "$app" "$stage/Black Relay.app"
ln -s /Applications "$stage/Applications"
/usr/bin/hdiutil create -volname "Black Relay" -srcfolder "$stage" -format UDZO "$artifact" >/dev/null
/usr/bin/hdiutil verify "$artifact" >/dev/null
digest="$(/usr/bin/shasum -a 256 "$artifact" | awk '{print $1}')"
/usr/bin/python3 -c 'import json,sys; p,a,v,b,h,c=sys.argv[1:]; f=open(p,"x"); json.dump(dict(schema_version=1,lane="macos-test",status="succeeded",platform="macos",artifact=a,version=v,build=b,architecture="arm64",bundle_id="com.ioant.openclaw.aiteam",distribution="internal-test",sha256=h),f,indent=2); f.write("\n")' "$result" "$artifact" "$version" "$build" "$digest" "$sha"
printf 'ILS_EVENT {"stage":"package","state":"succeeded"}\nILS_EVENT {"stage":"complete","state":"succeeded","message":"Black Relay 内测 DMG 已通过验证"}\n'
printf '{"source_commit":"%s"}\n' "$sha" > "$out/source-receipt.json"
trap - EXIT
