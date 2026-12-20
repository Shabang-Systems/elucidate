# Import, present and export a deck

## Bring in an existing presentation

1. Open an empty Elucidate deck for a separate presentation, or open the deck you want to add to.
2. In **Design**, choose **File → Import…** and select a PDF or PPTX file. Elucidate adds the slides and fits the first imported slide into view.
3. Check a page with small text, one with images and one with animation. For a PPTX, switch to Animate and scrub a transition. Use <kbd>F5</kbd> to test the actual sequence of clicks.

**PDF.** File import creates a slide for each page. Objects on hidden PDF layers start at 0% opacity. The original PDF can still contain the hidden content. Remove sensitive material from the source before sharing.

Double-click a group to reach its members. Rectangular clips aligned to an image become editable crops, including rectangles drawn with straight lines. Select the image and reset **Crop** to reveal the full picture within its box. Curved or angled clipping paths and cutouts stay attached when you move or resize the image. Resetting the crop leaves those masks in place. Filled shapes cut by curved masks keep their visible contours as editable Bézier paths. When a mask cuts through a line, edit the [outline](../reference/slides.org/Path.md#clipped-pdf-strokes) to change its width.

If the same graphic appears twice, select the picture in the second copy and adjust **Crop**. Move its caption, then choose **File → Export → PDF…**. Open the PDF and check that the first copy is unchanged and you can still select the caption text.

Select a linear or radial fill to edit its **Gradient** stops. For a radial fill, adjust the center and radii as percentages of the object’s width and height. A stencil keeps its mask when you recolor the shape. To move the brightest spot of a light-to-dark radial gradient to the left, set **Focus X** to −50% and **Focus Y** to 0%. Mesh gradients and radial gradients whose circles cross import as images.

For a shadow or fade, select the object it belongs to. A PDF soft mask controls the object’s transparency and moves with it. Use **Blend** to change how its colors interact with objects behind it. Overlapping objects in isolated or knockout groups can differ from the original after editing.

Letters drawn as outlines remain paths. An embedded font subset may lack characters you add later. If a replacement character appears, choose a font that includes it. To put a PDF on the canvas as artwork instead, choose **PDF** from the multimedia tool family.

**PPTX.** Elucidate converts slides and builds into editable deck objects and keyframes locally. You can edit, play and export HTML without PowerPoint. Start with an empty deck if you plan to export the edited slides back to PowerPoint. Keep the original file when comparing complex effects or fonts. If another editor created the PPTX, you can leave its internal filenames intact. Elucidate follows the links in the file to find slides, layouts, themes and embedded pictures. External media stays offline.

To adjust a shape that grows and spins on one click, open **Animate** and click its transition link. With **Separate rotation timing** enabled, choose **Transition** to adjust the size change or **Rotation** to adjust the turn. Both play on the same keyframe. For example, give the size change 0.5 seconds and the turn 1 second. The shape reaches its final size halfway through the turn.

To bring a hidden slide into a show, connect it between the two slides that currently skip it. Check the Start and End markers, then open Practice to verify the route. The slide keeps its notes and keyframes.

To change which object covers another, select the whole shape or group and use **Bring to front** or **Send to back**. Keep labels with their shapes to preserve [native animation targets](../reference/assets/PowerPoint.md#original-presentation-and-index). Remove sensitive media from the original presentation before importing it. Deleting a picture can leave its file inside a PPTX export.

To change capitalization, select the words in a text box and choose **Case**. Original case, uppercase and small caps remain editable in PPTX. PowerPoint has no lowercase switch, so the exported copy contains editable lowercase letters. The original spelling stays in Elucidate.

To edit a PowerPoint paragraph that contains manual line breaks, change the words on either side of each break and leave the breaks in place. Export as PPTX and advance through the paragraph builds. The lines in that paragraph appear together, and the following paragraph keeps its own click.

To adjust fixed PowerPoint line spacing, select the text box and edit **Line height**. Elucidate shows the spacing as a percentage of the font size. For example, 36 pt spacing on 20 pt text appears as 180%. When exporting edits to the original paragraph, Elucidate converts the percentage back to points. One text box shares the first paragraph’s line height. In a Calibri or Carlito box with a uniform font size, manual breaks and wrapped lines both count toward vertical alignment. A blank line reserves a full row.

For wrapped titles, check **Line height** before adjusting the text box. A PowerPoint setting of 95% appears as 114% in Elucidate because PowerPoint’s single spacing is 1.2 times the font size. Resizing the box changes the line breaks and keeps the same spacing.

To change a logo or other artwork inherited from a PowerPoint master or layout, select it on the slide you want to change. Each slide has its own editable copy. When you export a slide with edited background artwork, its inherited objects become local shapes behind the slide content. Other slides keep their own artwork. Hidden background graphics and sample placeholder text stay out of the canvas.

To reframe a PowerPoint picture, select it and adjust the four percentages under **Crop**. Export as PPTX and reopen the file. The picture keeps its full source image, so you can reset the crop. Cropping alone preserves the original animation targets.

To crop a picture background, select an exposed part of the picture and use **Crop**. A stretched picture fill imports as the bottom image on its slide. Its crop, position and opacity are editable. After you resize the picture, the slide color shows through the uncovered area.

For a repeating background, turn on **Tile** below **Crop**. Set **Width** and **Height** for one repeat, then drag **Offset X** or **Offset Y** to place the seams. The two flip buttons mirror alternate columns or rows. Turn **Tile** off to stretch the image again. The editor remembers the pattern settings.

![Tile controls with a 160 by 90 repeat and both reflections enabled](../assets/controls/tile.png){ width="230" }

If a click seems empty after import, check the next keyframe in **Animate**. A hidden shape or a text box with no visible background can still start other effects on that click. Elucidate keeps the trigger and the delays of those effects.

To check a nested list, advance one build at a time in **Practice**. A line break inside a paragraph keeps both lines on the same build. In a list, use Shift+Enter to add another line under the same marker. Character emphasis follows the original text even when list indentation adds tabs. A slide number changes color as one field.

To change when an imported build starts, open **Animate** and click the line between its keyframes. Choose **On click** or **Automatic** and set **Delay**. When you export as PPTX, a build with its own trigger keeps its simultaneous effects and their relative start times.

To change a PowerPoint entrance or exit, select the object’s transition line and choose **Fade** or a directional wipe under **Appear** or **Disappear**. For a standard visibility build, **Linear** and **Smooth** timing keep the effect editable in PPTX. The effect follows the original shape or paragraph range.

To repeat an entrance or exit, set **Cycles** to the total number of passes. **Duration** covers all passes together. With **Auto-reverse**, each pass includes the return trip. For example, a one-second fade with two cycles and Auto-reverse fades in for a quarter second, fades out for a quarter second and repeats once. The object ends hidden. In the macOS Save dialog, use the switch beside **Export each keyframe**. Leave it off to keep the effect in PPTX.

To adjust an imported fade, click the connector between slides. An ordinary PowerPoint fade uses an editable Bézier curve. A fade through black uses a linear clock because the blackout already eases in and out. Linked text takes its color from the presentation theme when available.

During an imported Morph transition, the old page number fades out before the new one appears. To move the number continuously instead, use the same forced name for both fields.

To force two shapes to morph, give them the same unique name beginning with `!!` in the PowerPoint Selection Pane. An unmatched forced name keeps a shape separate even if another object occupies the same position. When rebuilding a PPTX, Elucidate writes these names for Morph partners.

On a slide with equations, check the labels beside the math. PPTX export keeps adjacent sans-serif text in the same box as the editable equation. A stack of left-aligned or right-aligned equations uses separate paragraphs. Matrices keep their rows and columns. Double-click a sum, product or integral to edit its LaTeX. Use `\limits` to stack the bounds above and below the symbol or `\nolimits` to put them beside it. These export as editable PowerPoint equations.

To keep frame contents editable in PowerPoint, turn off clipping and export as PPTX. A frame becomes a group with a separate background shape. Nested frames keep their groups. You can move each child in PowerPoint, but resizing the group won’t run the frame’s layout rules. For a single entrance or exit, animate the frame. To reveal a caption on a later click, add it inside the frame at that keyframe. In the macOS Save dialog, use the switch beside **Export each keyframe**. Leave it off to keep both steps on one slide. Reopen the file and advance twice to check the order.

To keep a PowerPoint **Spin** on a group, leave the members together and retime the turn in **Animate**. Scrub halfway through the turn to check the spacing. Moving one member independently can break the shared pivot.

To adjust a circular PowerPoint pie, block arc or doughnut, select it in **Design**. Use **Start** and **Sweep** to move the ends and **Ratio** to change the hole. Export as PPTX to keep the shape adjustable. See [Circle](../reference/slides.org/Circle.md#powerpoint) for limits.

To rotate a PowerPoint shape with an off-center label, rotate the group. The label keeps its position within the shape. To turn just the label around its own center, double-click the group and select the text box.

To adjust artwork in a flipped PowerPoint group, double-click the group and select the child. Rotate it or drag a curve handle directly. Leave the group intact to keep the parent reflection when exporting the edited curve.

Double-click an imported table to edit its labels, cell backgrounds and borders. A shared border is one line. Move the whole group to keep the table intact on PPTX export. Moving individual cells can turn it into grouped shapes. Check theme-only table styles and patterned borders against the original.

**Images and HTML.** Drop an image onto the canvas, or use the multimedia tool. Choose **HTML** to edit a responsive object with a live preview. Double-click it to return to its source.

## Rehearse and add notes

Press <kbd>F5</kbd> to preview the slide with the largest visible area. If the slide under the pointer shows at least 90% as much area, Preview starts there. In Animate, Preview starts on the active slide. The count beside the status dot in Preview and Presenter includes remaining automatic and manual builds on this slide. It excludes the transition to the next slide. Step through the builds with the arrows below the preview. Type your speaking cues in the **Presenter notes** box below the controls. Each slide has one entry in [notes.org](../reference/notes.org/index.md), shared by all its builds.

Click the export button below the preview. Choose **HTML** for interactive playback, **PDF** for a handout or **PPTX** for a PowerPoint copy. The **Best** label marks the format that preserves interactive playback. HTML and PPTX include presenter notes. Anyone with either file can read them. PDF omits notes.

You can export immediately after opening a deck. Elucidate waits for available embedded PDF glyphs before recording edited slides.

## Choose a delivery format

| Deliverable | File menu | What to check |
| --- | --- | --- |
| Interactive presentation | **Export → HTML…** | Open the exported file offline. Test a click, an automatic build and a slide connection. |
| Handout | **Export → PDF…** | Check page count, text and cropping. Each page shows one still state. |
| PowerPoint copy (best effort) | **Export → PPTX…** | Reopen it and test a shape, a text edit and a build. Some effects or layouts require a rendered slide image. |

Check the Start triangle and End square before exporting. HTML, PDF and PPTX include only slides reachable from Start, stopping after End’s last build. With no connectors, the show follows outline order. Once you draw any connector, link each slide you want to include. Leave drafts disconnected. PDF and PPTX list each reachable slide once, in order of distance from Start, with ties in outline order.

After you confirm the destination, a small spinner in the upper right shows that the export is running. You can switch windows while Elucidate loads the artwork. Keep the deck open until the spinner disappears. Your system may slow or suspend background windows.

In the PDF or PPTX save dialog, choose **Export each keyframe** to put each build on its own page or slide. For a slide with states 0, 1 and 2, that produces three pages. Leave it off for one page per slide. PDF then shows the final state. PPTX can retain supported native builds. To pause between two builds, insert an empty keyframe. Choose **On click** to wait for the presenter or **Automatic** with a delay for a timed pause. Both keep the preceding pose on screen.

PDF export keeps simple rectangles, circles, lines, arrows and Bézier paths as vectors, even after rotation. On reimport, arrowheads can be separate paths. You can add these shapes, selectable text and original-resolution PNG or JPEG images over an imported PDF page. Keep the source artwork in place and add the new objects above it to preserve the original page. Cropping can leave the full image in the file. Remove sensitive pixels from the source image before sharing.
For selectable PDF text, use **Carlito** or a [font stored in the deck](../reference/assets/PowerPoint.md#embedded-fonts) marked **Deck**. You can mix these families in one text box. You can choose a system font for **Bullet font** and still select the list text in the PDF. The markers become separate shapes. A missing body font or character can turn the whole box into an image. You can select and copy regular, bold, italic, underlined and struck-through text, including rotated, flipped and stretched labels. Underlines and strike marks import as separate shapes. When you import the PDF again, each styled line or part of a line is editable. Other fonts, text outlines, complex effects and clipped frames may be rasterized.

To emphasize a moving object on the same click, add an emphasis marker to its movement keyframe. For a native PPTX build, use linear or smooth motion. Blink, temporary opacity and hue changes share the movement timing. For a group, give every member the same effect and timing to keep a single group target in PPTX. A group can fly in or grow and change hue, blink or change opacity on the same click.

When editing an imported build, click its emphasis marker to change the blink count, opacity or hue. Adjust **Duration** there to retime the movement and emphasis together. Export to PPTX with **Export each keyframe** off. For synchronized commands, Elucidate updates the existing effects in the original slide. Commands with different internal delays or durations can require rebuilding the presentation.

PPTX keeps the color and width of fully transparent shape strokes. To remove the stroke, set its width to zero.

A standalone page number can remain a live PPTX field when its route number matches the physical page. If a branch or expanded build gives the page a different number, generated slides keep the displayed number as editable text.

To check the offline player’s license and third-party credits, open the exported HTML file in a text editor. The notices appear near the top, before the slide data. They cover the player and its dependencies. Your slides retain their own copyright.

## Use the HTML player on two displays

Export renders every build and slide transition ahead of time, including alternate branches. Allow extra time and disk space for long animations. After changing a slide or its timing, export again to update the recording.

Open the HTML file and check the slide grid and the player path under the title. The browser tab uses the deck filename without its extension. The presenter window adds a presenter label. Leave **Presenter view** set to **Off** for a single screen. For a second window, choose **Current**, **Current and next** or **Next**. To see your speaking cues, check **Presenter notes**. Click **Present**.

![Current and next with Presenter notes enabled](../assets/controls/presenter.png){ width="320" }

If you chose a layout, move the presenter window with the timer to your own display. Leave the audience view on the projector. If a second window did not open, allow pop-ups for the local file and try again.

Press <kbd>→</kbd> to advance and <kbd>←</kbd> to go back. Press <kbd>B</kbd> to black out the audience display and again to restore it. Press <kbd>Esc</kbd> to exit. See [Playback](../usage/playback.md) for more controls.

## Record a talk as an MP4

1. Open a freshly exported HTML file and click **Record**. If the button is disabled, use a browser with H.264 encoding at 1080p60.
2. Follow the live preview in the same window. Your pauses, slide jumps, route choices and blackouts appear in the recording.
3. Click the red square or press <kbd>Esc</kbd> to end the recording.
4. Once **Creating MP4** appears, you can switch tabs. Leave the player open and return to click **Save MP4**. Closing the page or dismissing the recording discards the unsaved video.

The recording is silent. It contains only the audience slide. You can use the presenter notes without showing them in the video.
