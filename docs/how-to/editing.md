# Edit a slide on the canvas

![Design and Select active](../assets/controls/design.png){ width="532" }

## Place and select

1. Press <kbd>S</kbd> to pick up a slide. Move its footprint into place and click to drop it. Click the name above the slide to rename it.
2. Press <kbd>T</kbd>, click inside the slide and type a title. Press <kbd>Esc</kbd> once to finish typing and keep the box selected. The box grows as you type until you resize it.
3. Press <kbd>R</kbd> and drag out a rectangle. Return to **Select** with <kbd>V</kbd>. Hold <kbd>Shift</kbd> and click to add to the selection, or drag a marquee across the objects.
4. Click a slide **border** to select the slide itself. Change its background, gradient or opacity in the upper right. Enable **Page number** to place an editable number near the lower right.

An object dragged onto a slide travels with that slide. Deleting a slide also deletes its contents. To keep an object, move it outside the slide first.

## Continue a list item

Press <kbd>Shift</kbd>+<kbd>Enter</kbd> inside a bullet or numbered item to start another line under the same marker. Press <kbd>Enter</kbd> for the next item. In Animate, the visibility control beside the marker reveals all its lines together.

## Adjust a layout

| To do this | Use |
| --- | --- |
| Pan without changing tools | Hold <kbd>Space</kbd> and drag in Design. |
| Nudge a selection | Press an arrow key for one slide unit. Hold Shift for ten. |
| Duplicate in place and move the copy | Hold Option on Mac or Alt on Windows while dragging. Add Shift to constrain the direction. |
| Edit a number | Drag horizontally over the field. Hold Shift for finer steps, or click to type. For example, drag Duration from 0.6 to 0.7 seconds, then Shift-drag to 0.75. |
| Resize a group without scaling text and strokes | Drag a selection handle with **Select**. Hold Shift to keep the aspect ratio. |
| Scale a group including text and strokes | Press <kbd>K</kbd> and drag a handle. |
| Reopen a tool family | Right-click the tool with the small corner triangle, or drag from it and release over a choice. |

**Group** objects when their relative positions should stay together. Select them and press <kbd>⌘</kbd>+<kbd>G</kbd> or <kbd>Ctrl</kbd>+<kbd>G</kbd>. Double-click to work inside the group. Press <kbd>Esc</kbd> to step out. Add Shift to the group shortcut to ungroup.

**Frame** objects when the container should arrange them. Press <kbd>F</kbd>, draw a frame and drop items inside. Choose a row or column in its properties. Use **Fill** to share available space, **Hug** to follow the contents, or **Fixed** for a specific dimension. Watch the footprint before releasing a drop to check which container will receive it.

## Edit an animated object

In **Design**, drag the object within its slide or change **X** or **Y**. The whole motion path moves with it. For example, dragging a circle 50 units right shifts both its starting and ending positions 50 units right. Its timing and the distance it travels stay the same. This also works when a later keyframe is visible.

The same rule applies to every Design property. Increasing a title’s size by 4 adds 4 to its keyed sizes, within the allowed range. Correcting a word updates every pose that uses the same text. A pose with its own wording keeps it. Changing a slide background works the same way.

An object added while keyframe 3 is visible first appears at 3. Editing it later in Design updates it back to 3. It stays absent from 0 through 2.

To animate a change, switch to **Animate**, select the keyframe and edit the property there. Later poses inherit that value until the next change to that property.

## Reuse a design

For a slide, clear the selection, point inside the slide and press <kbd>Tab</kbd>. For an object, select it and press <kbd>Tab</kbd>. Type a new name and choose the row marked **+** to save a template in this deck. If the name also matches part of an existing template’s name, use the arrow keys to highlight the **+** row before pressing <kbd>Enter</kbd>.

Select another item of the same kind, press Tab, hover over a match to preview it and press Enter to apply it. Escape dismisses the preview. A slide template includes its children and animation.

To reuse a frame, select the destination frame and press Tab. Hover over a template to check how its children fit at the destination. In Design, applying it replaces the frame’s children. In Animate, the preview uses the children already in the frame. Press Escape to leave the frame unchanged.

To change the look of an object starting at keyframe 3, switch to **Animate**, select 3 and apply the template there. Keyframes 0 through 2 keep their appearance. A frame keeps its children and takes the new layout and style. Applying a slide template hides the old artwork at 3, introduces the new artwork there and inserts any template builds before the next existing keyframe. Use **Design** to replace the entire slide or the contents of a frame.

To use a template automatically, open **Edit → Templates** (<kbd>Tab</kbd>), highlight the saved template and click the star at the lower left (**Make Default**). Press <kbd>Escape</kbd> to leave the current object alone. Draw a new object of the same kind to try it. Click the filled star to clear the [default for this deck](../reference/template.lisp/Defaults.md).

For a second version of a layout, undo to the branching point and make the new edit. Open **Undo Tree** to switch between versions. See the [shortcut reference](../usage/shortcuts.md) for keyboard navigation.

## Crop a picture

Select one or more images. Under **Crop**, drag an edge value or type a percentage of the original image size. Positive values trim pixels and negative values add space. The box stays in place. Left and right together must leave some width, and top and bottom must leave some height. Use the reset arrow to restore the entire image. The source asset stays intact.

## Adjust lettering and gradients

After resizing a free-standing text box, select it in Design and turn on **Auto-size text** to fit its contents again. Turn it off to keep the current dimensions as you type.

In **Typography**, the horizontal arrow beside line height adjusts letter spacing in pixels. Negative values bring letters closer. Hold Shift while dragging for tenths of a pixel.

Choose **Gradient → Custom** to enter an angle. Turn on **Scale with box** to stretch the gradient as the box changes shape. Turn it off to keep the angle fixed on the canvas.
