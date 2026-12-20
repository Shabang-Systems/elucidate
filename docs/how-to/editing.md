# Basic interactions

**Design** is where you draw and arrange things. Press <kbd>Shift</kbd>+<kbd>Tab</kbd> to switch between **Design** and **Animate**.

![Design toolbar](../assets/controls/design.png){ width="532" }

## Place a slide

1. Press <kbd>S</kbd> for **Slide**.
2. Move the dashed outline into place.
3. Click to place the slide.

Select its border to change the background or enable **Page number**. The name above the slide is for you. To show a title to the audience, add text inside the slide.

## Connect two slides

In **Design**, the arrow between slides shows which slide plays next.

![Connection dot halfway down the slide’s right edge](../assets/controls/slide-dot.png){ width="195" }

1. Point halfway down the first slide’s right edge.
2. Drag the dot to the second slide’s left edge.

![The arrow points from the first slide to the second](../assets/controls/slide-route.png){ width="825" }

Hover over either slide to see the arrow again. Click it to [change the transition](animation.md#change-the-transition-between-slides) or choose **Disconnect slides**.

## Choose where playback starts and ends

1. Hover above the first slide’s upper-left corner.
2. Click the triangle to set **Start**.
3. Hover above the last slide’s upper-left corner.
4. Click the square to set **End**.

## Add text

1. Press <kbd>T</kbd> for **Text**.
2. Click inside the slide.
3. Type your title.
4. Press <kbd>Esc</kbd> to finish typing.

The box grows with your text until you resize it. Enable **Auto-size text** to restore that behavior.

In a list, <kbd>Enter</kbd> starts another item. <kbd>Shift</kbd>+<kbd>Enter</kbd> continues under the same bullet.

## Arrange objects

An **object** is anything you put on a slide, including text, shapes and pictures. Press <kbd>V</kbd> for **Select**.

| To | Do this |
| --- | --- |
| Select several objects | Hold Shift and click each one. |
| Nudge a selection | Press an arrow key. Shift moves ten times farther. |
| Move in a straight line | Hold Shift while dragging. |
| Duplicate an object | Hold Option (Mac) or Alt (Windows) while dragging. |
| Pan the canvas | Hold Space and drag. |
| Change a number | Drag sideways over it. Hold Shift for smaller changes. |
| See related tools | Right-click a tool with a corner triangle. |

Dragging a slide’s border moves everything inside. To keep an object when deleting a slide, drag it outside first.

## Keep objects together

1. Select several objects.
2. Press <kbd>⌘</kbd>+<kbd>G</kbd> on Mac or <kbd>Ctrl</kbd>+<kbd>G</kbd> on Windows.

The selection is now a **group**. Drag its edge to move everything. Select a child directly to edit it. Add Shift to the same shortcut to ungroup.

**Select** resizes the boxes while keeping text and stroke sizes. Press <kbd>K</kbd> for **Resize** to scale everything. Hold Shift while resizing to keep proportions.

## Arrange objects in a row or column

A **frame** arranges its contents for you.

1. Press <kbd>F</kbd> for **Frame**.
2. Drag to draw the frame.
3. Drop objects inside its border.
4. Select the border.
5. Choose a row or column in the properties panel.

**Fixed** sets a size. **Hug** fits the contents. **Fill** shares the available space.

## Save a template

A **template** saves a design you can reuse in this presentation.

1. Select an object.
2. Press <kbd>Tab</kbd>.

    ![The plus sign prompts you to type a name](../assets/controls/template-empty.png){ width="526" }

3. Type a name.
4. Choose the row marked **+**.

![The plus sign beside a new template name](../assets/controls/template-add.png){ width="526" }

For a slide template, clear the selection and point inside the slide before pressing <kbd>Tab</kbd>. A slide template includes the objects and their animations.

## Apply a template

1. Select another object of the same kind.
2. Press <kbd>Tab</kbd>.
3. Click a preview to apply it.

![A saved template with the default star at bottom left](../assets/controls/template-use.png){ width="526" }

To use this look for new objects, click the star before applying. Click the filled star to [clear the default](../reference/template.lisp/Defaults.md).

## Edit an animated slide

A **keyframe** captures one moment of an animation.

- Use **Design** to move an entire path or correct repeated text. A new object first appears on the keyframe you’re viewing.
- Use **Animate** to change a property from one keyframe onward. The change lasts until the next edit to that property.

Applying a template in Design replaces a frame’s contents. In Animate, the frame keeps its contents. A slide template applied in Animate replaces the artwork starting at the current keyframe. Earlier keyframes stay intact.

## Crop a picture

1. Select the picture.
2. Find **Crop** in the properties panel.
3. Increase an edge percentage to trim that side.

Negative values add space. The reset arrow restores the full picture. The original image stays in the file.

## Repeat a picture

![Tile settings with both flip buttons on](../assets/controls/tile.png){ width="230" }

1. Enable **Tile** below **Crop**.
2. Set **Width** and **Height** for one copy.
3. Adjust **Offset X** and **Offset Y** to move the pattern.

The flip buttons mirror alternating columns or rows. Turn **Tile** off to stretch the picture again.
