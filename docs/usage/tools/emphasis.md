# Emphasis

![Emphasis selected in the toolbar](../../assets/controls/emphasis.png){ width="472" }

Animate · <kbd>E</kbd>

## Highlight an object during a keyframe

Advance beyond keyframe 0. Click an object to place the emphasis marker. Open the marker to edit its effect. It runs during the current interval without introducing an extra advance.

## Behavior

Choose Hue shift (−360° to 360°), Opacity (0–100%) or Blinks (1–1000). Positive angles turn clockwise and negative angles turn counterclockwise. Use 360° or −360° for a full turn. The initial values for these controls are 120°, 50% and one blink respectively. Use the marker’s removal control to clear emphasis and keep the motion. Deleting the entire transition link clears both.

At 50% emphasis, an object that starts at 40% opacity dims to 20%. Check **Absolute opacity** to make it 50% opaque instead. The marker controls the interval. The object’s opacity property sets the value after the interval.

By default, emphasis follows the timing of the object’s other changes. To dim a shape for only part of a move, open its marker, choose **Opacity**, then check **Separate emphasis timing**. For a one-second move, try 50% opacity, a 0.2 s offset and a 0.4 s duration. The shape returns to its usual opacity after 0.6 seconds and keeps moving. The dimming lasts through any repeats or reversals within that interval. Clear the checkbox to use the movement timing again.

[All editor tools](../editor.md#design-tools) · [Playback](../playback.md) · [Shortcuts](../shortcuts.md)
