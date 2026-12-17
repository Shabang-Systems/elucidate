# Timeline positions

The key is the UUID of a slide or group. The value is a keyframe UUID in that owner's sequence. IDs stay attached to their destinations if the outline is reordered. A missing match displays pose zero. To reset one timeline, remove its entry. To reset all timelines, use an empty object.

Changing the editing playhead updates this map without adding an undo step. The file does not change an object's introduction or the presentation's starting slide.
