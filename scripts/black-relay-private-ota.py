#!/usr/bin/env python3
"""Generate an Apple Ad Hoc OTA directory from a previously verified ILS IPA."""
import argparse
import hashlib
import html
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import urllib.parse
import zipfile

BUNDLE = "com.ioant.openclaw.aiteam.mobile"


def private_base(value):
    u = urllib.parse.urlsplit(value)
    host = u.hostname or ""
    if (u.scheme != "https" or not host.endswith(".ts.net") or host.count(".") < 3
            or u.username is not None or u.password is not None or u.query or u.fragment
            or not re.fullmatch(r"/[a-z0-9/-]+", u.path.rstrip("/"))):
        raise ValueError("use a private Tailnet HTTPS URL with a dedicated path")
    if len(set(u.path.split("/")) & {"..", "."}):
        raise ValueError("invalid target path")
    return value.rstrip("/")


def materialize(receipt, target, base):
    base = private_base(base)
    data = json.loads(receipt.read_text())
    if (data.get("bundle_id"), data.get("lane"), data.get("status"), data.get("distribution")) != (
        BUNDLE, "ios-adhoc", "succeeded", "release-testing"
    ):
        raise ValueError("a successful Black Relay Ad Hoc result is required")
    ipa = Path(data["artifact"])
    with ipa.open("rb") as stream:
        digest = hashlib.sha256()
        while chunk := stream.read(1 << 20):
            digest.update(chunk)
    if digest.hexdigest() != data["sha256"]:
        raise ValueError("IPA checksum mismatch")
    with zipfile.ZipFile(ipa) as archive:
        records = [name for name in archive.namelist() if re.fullmatch(r"Payload/[^/]+\.app/Info\.plist", name)]
        if len(records) != 1:
            raise ValueError("expected a single app payload")
        key = records[0]
        app = plistlib.loads(archive.read(key))
        if not key.removesuffix("Info.plist") + "embedded.mobileprovision" in archive.namelist():
            raise ValueError("IPA provisioning profile is missing")
        if (app.get("DTPlatformName"), app.get("CFBundleIdentifier"), str(app.get("CFBundleVersion")),
            str(app.get("CFBundleShortVersionString"))) != ("iphoneos", BUNDLE, data["build"], data["version"]):
            raise ValueError("signed bundle metadata mismatch")
    target.mkdir(mode=0o700)
    with ipa.open("rb") as source, (target / "Black-Relay.ipa").open("xb") as dest:
        shutil.copyfileobj(source, dest)
    manifest = base + "/manifest.plist"
    document = {"items": [{"assets": [{"kind": "software-package", "url": base + "/Black-Relay.ipa"}],
                           "metadata": {"bundle-identifier": BUNDLE, "bundle-version": data["build"],
                                        "kind": "software", "title": "Black Relay"}}]}
    (target / "manifest.plist").write_bytes(plistlib.dumps(document))
    link = "itms-services://?action=download-manifest&url=" + urllib.parse.quote(manifest, safe="")
    (target / "index.html").write_text(
        '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
        '<title>Black Relay</title><body><main><h1>Black Relay</h1><p>仅限已登记的 iPhone。请保持 Tailscale 已连接。</p>'
        f'<p><a href="{html.escape(link, quote=True)}">安装 Black Relay</a></p></main></body></html>'
    )
    print(json.dumps({"version": data["version"], "build": data["build"], "sha256": data["sha256"]}))


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("receipt", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--base", required=True)
    args = parser.parse_args()
    materialize(args.receipt, args.output, args.base)
