#!/bin/bash
set -euo pipefail
image=${1:?Pass the path to the release DMG}
hdiutil verify "$image" >/dev/null
mount_dir=$(mktemp -d)
hdiutil attach -readonly -nobrowse -mountpoint "$mount_dir" "$image" >/dev/null
trap 'hdiutil detach "$mount_dir" >/dev/null; rmdir "$mount_dir"' EXIT
test "$(readlink "$mount_dir/Applications")" = /Applications
cmp src-tauri/icons/installer.tiff "$mount_dir/.background.tiff"
if codesign -d "$image" 2>/dev/null; then
  codesign --verify --strict --verbose "$image"
  xcrun stapler validate "$image"
  spctl --assess --type open --context context:primary-signature --verbose "$image"
  bash scripts/check-macos.sh "$mount_dir/Elucidate.app" signed
else
  bash scripts/check-macos.sh "$mount_dir/Elucidate.app" notarized
fi
