"""Apply Tauri's Finder layout on macOS runners without a Finder session."""
import json
import os
from pathlib import Path

root = Path("src-tauri")
config = json.loads((root / "tauri.conf.json").read_text())
layout = config["bundle"]["macOS"]["dmg"]
application = config["productName"] + ".app"
# Keep the signed app untouched. Forcing a hidden extension adds FinderInfo.
files = [os.environ.get("ELUCIDATE_SIGNED_APP", str(root / "target/release/bundle/macos" / application))]
symlinks = {"Applications": "/Applications"}
icon = str(root / next(path for path in config["bundle"]["icon"] if path.endswith(".icns")))
background = str(root / layout["background"])
_window = layout["windowSize"]
window_rect = ((160, 120), (_window["width"], _window["height"]))
icon_locations = {
    name: (layout[key]["x"], layout[key]["y"])
    for name, key in [(application, "appPosition"), ("Applications", "applicationFolderPosition")]
}
