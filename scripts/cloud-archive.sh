#!/bin/bash
# Prepare a Tauri bundle for automatic Developer ID distribution with Xcode.
set -euo pipefail
work=${1:?Pass an empty working directory}
archive="$work/Elucidate.xcarchive"
app="$archive/Products/Applications/Elucidate.app"
team=9TEPY3US76
bundle=io.shabang.elucidate
source_app=src-tauri/target/release/bundle/macos/Elucidate.app
info="$source_app/Contents/Info.plist"
version=$(plutil -extract version raw package.json)
test "$(plutil -extract CFBundleIdentifier raw "$info")" = "$bundle"
test "$(plutil -extract CFBundleShortVersionString raw "$info")" = "$version"
test "$(plutil -extract CFBundleVersion raw "$info")" = "$version"
test "$(lipo -archs "$source_app/Contents/MacOS/elucidate")" = arm64
test "$(lipo -archs "$source_app/Contents/MacOS/elucidator")" = arm64
mkdir "$archive"
ditto "$source_app" "$app"

# Give Xcode an explicit nested code signature to replace during distribution.
codesign --force --options runtime --sign - --identifier "$bundle.elucidator" "$app/Contents/MacOS/elucidator"
codesign --force --options runtime --sign - "$app"
codesign --verify --deep --strict "$app"

python3 - "$archive" "$version" "$team" "$bundle" <<'PY'
import datetime
from pathlib import Path
import plistlib
import sys

archive = Path(sys.argv[1])
version, team, bundle = sys.argv[2:]
app = "Applications/Elucidate.app"
metadata = {
    "ArchiveVersion": 2,
    "Name": "Elucidate",
    "SchemeName": "Elucidate",
    "CreationDate": datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None),
    "ApplicationProperties": {
        "ApplicationPath": app,
        "Architectures": ["arm64"],
        "CFBundleIdentifier": bundle,
        "CFBundleShortVersionString": version,
        "CFBundleVersion": version,
        "IconPaths": [app + "/Contents/Resources/icon.icns"],
    },
}
(archive / "Info.plist").write_bytes(plistlib.dumps(metadata))
for destination in ("export", "upload"):
    options = dict(method="developer-id", teamID=team, signingStyle="automatic", destination=destination)
    (archive.parent / (destination + ".plist")).write_bytes(plistlib.dumps(options))
PY
