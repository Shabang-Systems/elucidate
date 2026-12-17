# Animating a slide

Draw a slide and a circle. Press **Shift+Tab** or select **Animate**. The editor fits the slide under your pointer. Outside a slide, it keeps an active group or picks the slide with the most visible area. Returning to **Design** restores your original view.

1. The slide is cel 0. Press **Right** to create cel 1.
2. **Option-click** the circle's blue dot on macOS or **Alt-click** it on Windows to hide it on earlier cels and show it here. Select the circle and set **Appear** to **Draw**.
3. Press **Right** again. Drag the circle to its destination. The faint previous pose shows where it started.
4. Press **Right** once more. Click the blue dot to hide the circle. Right-click the dot to select it and set **Disappear** to **Fade**.
5. Click cel 0. Press **Space** to preview each step. To run the entire sequence on one click, select cels 2 and 3 in turn and press **Enter** on each to switch to automatic playback.

Design shows each slide at its saved keyframe. Dragging an object or group whose placement is already animated updates the visible keyframe. To move its starting position, return to keyframe 0 first.

## Working with time

| Interaction | Result |
| --- | --- |
| Left or Right | Move one cel. A fresh Right at the end appends one. |
| Shift+Right or + | Insert a cel after the current one. |
| Click a numbered keyframe | Show that pose and close transition settings. |
| Click a connecting line | Choose On click or Automatic and set the start delay. |
| Click a link on the canvas | Set that link’s easing and duration. |
| Drag along a line | Scrub through the transition. Escape returns to the authored pose. |
| Double-click a line | Insert a pose sampled there. The first part keeps the original trigger and delay. The second advances automatically. |
| Delete a selected cel | Remove its changes. Keep objects it introduced on the preceding cel. |
| Delete a selected object | Same as turning off Show. Visibility carries forward until restored. Design mode deletes the underlying artwork. |
| Double-click a group | Open its timeline. Escape returns to its parent. |
| Tab | Open Templates for the selected object, including while typing. |
| Shift+Tab | Save the current text edit and switch modes. |
| ⌘+] or Ctrl+] | Indent a list item. Use ⌘+[ or Ctrl+[ to outdent. |
| K or V | Switch to Resize or Select in either mode while keeping your selection. |

A new cel remains provisional until its first edit. Motion defaults to **Ease** and visibility changes to **Cut**. Text edits use **Move** by word. A dot above a cel means playback waits for input.

After the trigger and delay, all links start together. Cuts take effect immediately. Each link holds its final pose when it finishes. Automatic playback waits for the longest link, including nested groups. Use successive automatic cels to stagger starts.

**Show shadows** shows changed marks from the previous two cels at 20% and 4%. Manual navigation turns a snapshot of the sheet. Play, scrubbing and reduced motion skip the turn.

## Editing a pose

Hold Shift while dragging to constrain movement to one axis in either mode. In Design, hold Option (Alt on Windows) with Shift to duplicate along that axis.

While editing text, use Command on macOS or Ctrl on Windows with B, I, U or Shift+X to toggle bold, italic, underline or strikethrough. Select text to format a range, or use the shortcut at the caret to format new typing. Shift+L, Shift+E and Shift+R with the same modifier align the box left, center and right.

Use **Select** to edit the object's position, size, rotation, appearance, text, and anchors. Double-click a path to edit individual knots. Each property you change is keyed independently and carries forward. An explicit change on a later cel still wins.

Rotations and arc start angles take the shortest turn. To turn farther than 180°, add an intermediate keyframe. Lines and arrows interpolate their length and direction. If one endpoint stays put, the line turns around it.

**Handle (A)** shows one candidate per crossing. Click a crossing to join the objects there, or drag between two anchors to bring them together. Centers, corners, knots and points along Bézier curves snap on approach. Click empty space for a free handle. Select a handle to edit or lock X and Y.

Dragging one handle translates the object. With two handles, dragging one rotates and uniformly scales the object around the other. With more handles, the solver fits the closest uniform transform. The original Bézier knots and tangents stay intact.

**Measure (M)** previews the distance and angle as you drag between points. Click the midpoint control to lock either property. Scrub a value on a later keyframe to animate it. Unlocking releases that property from the current keyframe forward. Delete, Backspace or the trash button removes the selected control and its dependent measurements across the timeline. Escape clears the current selection. Press Escape again on an unfocused slide to return to Design.

Click a movement arrow to edit its timing and tangents. With **Bend** (U), click the path to insert a waypoint or drag a segment to bend it. Drag interior anchors and their tangents to refine the curve. The end positions come from the two poses.
In Design, click a curve with **Bend** (U) to reveal its anchors. Click a segment to add an anchor without changing the curve, or drag the segment to reshape it. **Pen** (P) inserts an anchor directly on an existing stroke when you are not drawing a new path. Enter commits the open path and Escape cancels the current edit.

In either editor, hold **Option** (Mac) or **Alt** (Windows) and drag a segment to create a point with mirrored handles. Hold the same modifier while dragging one handle to separate it from its partner. Double-click an interior anchor to switch between a corner and a smooth point. Shift constrains the drag angle to 45° increments.

Only the keyframe with the visibility edit shows a hidden outline. Shapes use a dotted stroke and text uses a fine glyph outline. Playback hides both.

Each bulleted item has a visibility dot. Click it to show or hide the entire item, including its marker and wrapped lines. The other items keep their positions.

## Transforming one object into another

On a new cel, switch to **Design**, draw the destination, and switch back to **Animate**. Choose **Connect (C)** and drag from the previous object's position until the destination highlights. Release to link them and return to Select. Click the line or the link icon at its midpoint to choose the transition method and text units. Easing applies to that link. Select **Keep source** to animate a copy.

Use **Move** to rearrange text fragments or **Morph** to interpolate outlines. With **Word** and **Content**, Morph keeps matching words together, then pairs replacements in reading order. Choose **Position** to pair words strictly by index. Manual pairs count from 1 in the inspector. Custom text pairs work on words. All object pairs offer the same effects. A text-to-shape connection starts with Crossfade. Choose Morph to interpolate outlines, Move to travel between centers, or Typewriter to erase and reveal in steps.

Group timelines follow the parent cel index and hold their final pose. Nested groups share the parent's playback clock. See [the storage guide](STORAGE.md) for editing sequences from Org and Lisp.

## Media transitions

Use Connect between two HTML objects, or change the HTML source on a later keyframe. Give matching elements the same `id` or `data-layout-id` in both versions, especially for reordered lists. Without IDs, the editor matches unchanged text first and then positions in the element tree. The timeline drives layout and paint together. Choose Crossfade on the edge to dissolve the entire object.

Linked equations keep shared symbols and interpolate the outlines of changed symbols. Use braces around a local LaTeX color change, such as `{\color{red}x}`.

Select (V) resizes boxes within a group and preserves font sizes and stroke widths. Shift keeps the aspect ratio. Resize (K) scales boxes and styles together. Circles stay round in either tool.

## Presenting a deck

In Design, hover a slide edge and drag its connector to another slide. Click the connection to animate between the source’s final pose and the destination’s initial pose. The triangle starts on the first slide. The square follows the longest connected route from the triangle, counting slide links and ignoring loops back to an ancestor. Ties follow outline order. Without connections, playback follows outline order to the last slide.

Click either marker to pin it independently. Pinned markers use full color. Click a pinned marker again to restore automatic placement.

Press **F5** to present. The presenter window shows a timer and the next build. Use **Right** to advance, **Left** to review, **Tab** to cycle outgoing branches, **B** for blackout, **Home** to restart and **Esc** to exit.

**File → Export → HTML** creates an offline player. Open it and start the presentation to request fullscreen and a presenter window. The browser may require popup permission. **PDF** and **PPTX** export the final state of each slide by default. Select **Export each keyframe** for a separate static page per build. See [the storage guide](STORAGE.md) for source preservation and export limits.
