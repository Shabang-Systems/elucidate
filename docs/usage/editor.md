# Editor reference

Choose an entry from the page contents or search for the tool name. For a guided exercise, start with [Your first presentation](../tutorials/editor.md).

## Workspace

**Help → Elucidate Manual** opens this guide offline in your browser. **Help → Keyboard Shortcuts** goes directly to the [key list](shortcuts.md).

### Tutorial

The tutorial opens the first time you visit Home. Opening a presentation from Home closes the tutorial. **View → Tutorial** reopens it. The example runs separately from your presentation. Its templates, notes and slides disappear when you leave.

| Control | What it does |
| --- | --- |
| **Start** | Begins the exercise. |
| Outlined button | Shows the next action. Hover for its name and shortcut. |
| Moving pointer | Demonstrates a click or drag. It pauses when you take over. |
| Back arrow · **Next** | Repeats or skips one step. |
| **Skip** | Returns to the workspace. |
| **Practice** | Plays the two slides you made. Click the slide to advance. |
| **Export** in the tutorial | Shows the available formats without writing a file. |
| **Done** | Ends Practice at any time. After you open Export, the heading reminds you that you can finish when ready. |
| **Get Started** | Returns to the workspace. |

In Practice you can replay the movement, show or hide the circle, switch slides and try the notes field. Close Practice to return to the exercise.

See [Your first presentation](../tutorials/editor.md) to make a presentation you can keep.

### New, Open and Recent

Choose **New** to create a presentation or **Open…** to open one or more `.elucidation` files. Changes save as you edit.

You can also drop presentations onto Home or any editor window. Each opens in its own window. If you drop presentations and media together, Elucidate opens only the presentations.

**Recent** shows the folder below each name. Hover for the full path. Click a row to open it, or use **↑** and **↓** followed by **Enter**.

**View → New Window** opens the home screen. Opening the same file again brings its window forward. Closing the last presentation returns you to Home. Close the last Home window to quit.

### Storage errors

**Copy error** beside the file location copies the diagnostic, including any source line and underline. Fix the indicated file and save it. An open presentation resumes editing when the files are valid. You can also [validate the presentation in Terminal](../reference/elucidator.md#validate).

### Import and export

**File → Import…** reads a PDF or PPTX as slides. Choose **File → Export → HTML…** for the standalone player. PDF makes a handout. PPTX creates a best-effort copy for PowerPoint. See [Import and export](../how-to/import-export.md) for instructions and [File formats](formats.md) for compatibility.

### Design and Animate

![Design and Select active](../assets/controls/design.png){ width="532" }

**Design** places artwork on the canvas. **Animate** fits the slide under the pointer or uses the most visible slide when the pointer is outside. Groups and frames use the slide timeline. Hover over nested artwork and click a name in the breadcrumb to select that level. Drag a breadcrumb name to move that exact object, group or frame. The nearest point on its bounding box follows the pointer. In Design, dropping a child outside its frame detaches it. In Animate, dragging changes its position at the current keyframe and keeps its layout slot.

The full-width button below rotation and opacity shows **Visible** or **Hidden**. When only some selected objects are visible, click **Hide all** to hide the selection. Click **Hidden** to show it again. In Design, **Visible** changes the whole visibility track from the object’s introduction. In Animate, it changes the current pose and carries forward to the next visibility change. **Shift+Tab** switches modes once per press. While a floating menu is open, both Tab and Shift+Tab keep focus on the current control. Design remembers the displayed keyframe. The filled square above an animated slide marks its current pose.

In Design, inserting a bullet above an animated list keeps the existing bullets on their original clicks. The new bullet starts visible. Replacing the wording of a bullet keeps its reveal. Deleting a bullet removes its visibility settings and keeps the keyframe. A wrapped line or soft line break stays part of the same bullet.

In Design, you can edit both sides of an animated phrase in one pass. If you change “Go red fox!” to “See red fox now!”, the formatting and timing on “red fox” stay with those words. Editing inside a staggered phrase recalculates its word or character starts. With fewer than two units the stagger is removed. A whole-box reveal includes new words at either end. A keyframe with its own different wording keeps its own text ranges.

### Copy and paste

Use Command on Mac or Ctrl on Windows with **X** to cut, **C** to copy and **V** to paste. In Design, point to the destination slide. In Animate, paste into the current keyframe. Cutting there hides the original from that keyframe forward. Paste entire slides in Design.

Copy objects from one slide and paste onto another to keep the same X and Y distances from the upper left, even in another deck. A different slide size leaves those distances unchanged. Pasting again offsets the copy by 24 units to the right and down if the previous position is occupied.

Artwork stays editable across decks. Selected text carries its font, size, fill, stroke color and width, casing, bold, italic, underline and strikethrough into another text box. Copy the owning slide or group to include its timeline. Connections to objects outside the selection are omitted. A text caret gives ordinary text editing priority. Press Escape to finish typing before copying a whole text box.

### Undo Tree

**Edit → Undo Tree** lists the states in the open session. Select a node to return to it. Editing from an earlier state creates a branch. Pan and zoom can appear in the tree alongside document edits. The tree lives in memory. To keep a version across sessions, copy the deck package.

### View menu

**View → Minimap** toggles the small canvas overview in Design. Its visible area changes with the viewport. In Animate, the slide and timeline take priority and the minimap is unavailable.

**Slide Connections** keeps all slide links visible. Clear it to follow the last slide you hovered over.

**Zoom In**, **Zoom Out** and **Reset View** control the canvas. **Switch Mode** toggles between Design and Animate. **Practice** opens the preview or returns to editing. On macOS, **Toggle Full Screen** controls the window independently.

## Design tools

A corner triangle means the button has alternatives. Right-click it, or drag into the menu and release over the desired tool. The button remembers the last choice. [Keyboard shortcuts](shortcuts.md) select tools directly.

| Tool | Key | Purpose |
| --- | --- | --- |
| [Select](tools/select.md) | <kbd>V</kbd> | Select objects and resize their boxes. |
| [Resize](tools/resize.md) | <kbd>K</kbd> | Scale artwork as a unit. |
| [Pan](tools/pan.md) | <kbd>H</kbd> | Move the camera. |
| [Slide](tools/slide.md) | <kbd>S</kbd> | Create a presentation surface. |
| [Frame](tools/frame.md) | <kbd>F</kbd> | Lay out children automatically. |
| [Rectangle](tools/rectangle.md) | <kbd>R</kbd> | Draw a box with optional rounded corners. |
| [Circle](tools/circle.md) | <kbd>C</kbd> | Draw a disk, arc or ring. |
| [Line](tools/line.md) | <kbd>L</kbd> | Connect two endpoints visually. |
| [Sketch](tools/sketch.md) | <kbd>B</kbd> | Draw a freehand stroke. |
| [Pen](tools/pen.md) | <kbd>P</kbd> | Create a Bézier path. |
| [Bend](tools/bend.md) | <kbd>U</kbd> | Change curve geometry. |
| [Text](tools/text.md) | <kbd>T</kbd> | Insert editable text. |
| [Math](tools/math.md) | <kbd>M</kbd> | Typeset an equation. |
| [HTML](tools/html.md) | <kbd>E</kbd> | Place a responsive HTML object. |
| [SVG](tools/svg.md) | <kbd>G</kbd> | Import or edit a vector drawing. |
| [Image](tools/image.md) | <kbd>I</kbd> | Place a raster image. |
| [PDF](tools/pdf.md) | <kbd>D</kbd> | Place imported document artwork. |

For animation controls see [Playback](playback.md).

### Page number

Select a slide border and enable **Page number**. The resulting text object can be moved and styled. Its value follows [route distance](playback.md#page-order). Replacing the field with digits makes the value literal.

### Group

**Edit → Group** keeps selected artwork together with its relative layout. Double-click to enter the group, Escape to step out, and **Ungroup** to release its members. A group can also carry its own animation.

## Property controls

In Design or Animate, click **−** in the upper-right corner of the properties tray to hide the controls and keep your selection. The tray stays collapsed when you change selection or switch modes. Click the dot to reopen it for the current selection.

### Placement and alignment

X and Y set position. Width and height set dimensions. Rotation uses degrees and opacity uses percent. Click a number to type or drag it horizontally. Drag or use the up and down arrows to adjust seconds and relationship factors by 0.1, or by 0.01 with Shift. Other numeric fields step by 1 or by 0.1 with Shift. Whole counts stay integral. Align one item to its slide or several to the selection. For items inside a frame, sizing rules govern the box. The **Transform** row replaces **Alignment** and keeps flip, rotation and stacking available. A slide selection exposes opacity separately from the background.

| Operation | Selection behavior |
| --- | --- |
| Align left, center, right, top, middle or bottom | Match one axis of the reference bounds |
| Distribute horizontally or vertically | Space the selected objects along an axis |
| Flip horizontally or vertically | Reflect the selection |
| Rotate left or right | Turn by 90° |
| Bring forward · Send backward | Change the stacking order one step |
| Bring to front · Send to back | Move to an extreme of the stack |

### Fill, stroke and swatches

Open a color chip for HEX, RGB, HSV and HSL. **Transparent** removes visible paint. **On this page** samples existing colors. **Add swatch** stores the color in the deck. Right-click a saved swatch to delete it. **Color Picker** opens the system picker where supported.

### Gradient

**None** uses the ordinary fill. Direction presets include horizontal, vertical, diagonal and radial. Custom linear gradients expose an angle. A color stop has a position and color. **+** beside End color inserts a stop. **−** removes the corresponding stop. Angle accepts 0–360°. A stop has a percentage position between its neighbors.

In **Radial**, **Center X** and **Center Y** move the whole ellipse. **Focus X** and **Focus Y** move the starting color inside it. Both default to 0% at the center. Each value is a percentage of the corresponding radius. The controls limit the focus to the ellipse.

### Blend and effects

To make a flower like the landing page example, start with one tall rectangle.

1. Select the rectangle or a group of shapes.
2. Set **Effect** to **Repeat**.
3. Set **Count** to 16.
4. Set **Center X** to 50%.
5. Set **Center Y** to 106.34%.

The center sits just below the rectangle. Editing the original changes every petal. Choose **None** to remove the copies.

Choose **Shadow** and read each pair of fields as X on the left and Y on the right. **Color** sets the tint and opacity independently of the object fill.

- **Offset** moves the shadow in pixels. Negative values move it left or up.
- **Scale** stretches the shadow. Negative percentages reflect it.
- **Skew** slants it horizontally or vertically in degrees.
- **Origin** sets the point that stays in place during scale and skew. For example, leave the origin at 50% and 100% and reduce Y scale to 50% to flatten the shadow against the bottom edge.
- **Rotate with object** makes these directions follow the artwork as it turns. Leave it off for a light fixed to the slide.

**Blend** changes how the object combines with the layers behind it. **Multiply** darkens, **Screen** lightens and **Difference** exposes contrasting areas. Other modes include Overlay, Darken, Lighten, Color dodge, Color burn, Hard light, Soft light, Exclusion, Hue, Saturation, Color and Luminosity.

| Control | Values and availability |
| --- | --- |
| Effect | None, Repeat, Blur, Shadow, Glow or Glass. Glass requires a rectangle, circle or frame |
| Count | 1–128 including the original. Repeat starts at 8 |
| Center X, Center Y | Repeat center as percentages of the selection width and height, measured from the top left. Defaults to 50%, 100% |
| Blur | 0–100 px for Blur, Glass, Shadow or Glow, initially 12 px |
| Refraction | 0–100 px for Glass, initially 18 px. Place glass over detailed artwork to see it |
| Radius | 0–10000 px for rectangles, text, images, HTML and SVG. Frames have a separate radius in layout |

### Templates

Press **Tab** to open templates for the selected item. With nothing selected, point anywhere inside a slide and press **Tab** to open its slide templates. Tab leaves focus in place if several items are selected or if nothing is selected and the pointer is outside every slide. Holding Tab opens Templates once and keeps the cursor in its search field. Release Tab and press it again to navigate the dialog.

Each saved template shows its name above a full-width preview. Each preview fits its contents. Type to filter the list. Click a preview to apply it. You can also highlight one with the pointer or arrow keys and press Enter.

If there are no saved templates, the **+** row invites you to type a name. As you type, the row shows that name. Choose it to save the template.

Slide templates carry their children and animations. For individual objects, [applying a template](../reference/template.lisp/Templates.md#applying-a-template-in-design) in Design adjusts the whole track. In Animate it changes the current keyframe and carries forward until overridden. Escape dismisses the menu and returns to the editor.
