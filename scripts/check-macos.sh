#!/bin/bash
# Run from the repository root against a staged app or the mounted installer.
set -euo pipefail
app=${1:?Pass the path to Elucidate.app}
mode=${2:-notarized}
version=$(plutil -extract version raw package.json)
info="$app/Contents/Info.plist"
tool="$app/Contents/MacOS/elucidator"
test "$(plutil -extract CFBundleIdentifier raw "$info")" = io.shabang.elucidate
test "$(plutil -extract CFBundleShortVersionString raw "$info")" = "$version"
test -x "$tool"
test -s "$app/Contents/Resources/docs/reference/elucidator.md"
test -s "$app/Contents/Resources/docs/reference/slides.org/SVG.md"
case "$mode" in
  unsigned) ;;
  signed|notarized)
    for item in "$tool" "$app"; do
      codesign --verify --strict --verbose "$item"
      details=$(codesign --display --verbose=4 "$item" 2>&1)
      grep -E '^(Identifier=|Authority=|TeamIdentifier=|Timestamp=|CodeDirectory )' <<<"$details"
      identifier=io.shabang.elucidate
      if [[ "$item" == "$tool" ]]; then identifier+=.elucidator; fi
      grep -Fxq "Identifier=$identifier" <<<"$details"
      grep -Fxq 'Authority=Developer ID Application: Shabang Systems, LLC (9TEPY3US76)' <<<"$details"
      grep -Fxq 'TeamIdentifier=9TEPY3US76' <<<"$details"
      grep -Eq '^CodeDirectory .*flags=.*runtime' <<<"$details"
      grep -q '^Timestamp=' <<<"$details"
    done
    codesign --verify --deep --strict --verbose "$app"
    if [[ "$mode" == notarized ]]; then
      xcrun stapler validate "$app"
      spctl --assess --type execute --verbose=2 "$app"
      syspolicy_check distribution "$app"
    fi
    ;;
  *) exit 2 ;;
esac

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
deck=examples/mechanics.elucidation
"$tool" --version | grep -Fx "elucidator $version"
"$tool" validate "$deck"
"$tool" status "$deck" "Fixed pulley" 1 > "$tmp/pose.json"
test "$(plutil -extract build raw "$tmp/pose.json")" = 1
"$tool" render "$deck" 1 1 > "$tmp/lift.png"
"$tool" render "$deck" 1 0..last --fps 6 -o "$tmp/motion"
test -s "$tmp/motion/index.html"
cmp "$tmp/lift.png" "$tmp/motion/000010.png"
cmp "$tmp/motion/000000.png" "$tmp/motion/000020.png"
