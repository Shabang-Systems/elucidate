# File formats

| File | Use it for | What it keeps |
| --- | --- | --- |
| `.elucidation` | Editing | Slides, objects, animations, templates, media and notes |
| HTML | Presenting offline | Interactive playback, branches and notes |
| PDF | Handouts | One still image of each slide or animation step |
| PPTX | Editing in PowerPoint | Supported objects and effects, plus notes |
| MP4 | Video | Silent audience view at 1920 × 1080, 60 fps |

The HTML player creates the MP4. See [Import and export](../how-to/import-export.md) for the steps.

## Slide order

A **build** is one step on a slide. The opening view counts as the first state. The triangle marks the first slide and the square marks the last.

Without arrows, slides play in document order. Once you connect slides, only slides reachable from the triangle play. The show stops after the square’s final build.

PDF and PPTX list each reachable slide once, nearest to the start first. Ties follow document order.

| Export each keyframe | PDF | PPTX |
| --- | --- | --- |
| Off | Final state of each slide | One slide with supported builds |
| On | One page per state | One slide per state |

A slide with keyframes 0, 1 and 2 produces three pages when the switch is on.

## HTML

The file contains a [player](playback.md#recorded-html-playback) and the rendered animation frames for every route. Changes to your presentation require a new export. Long animations take more time and storage.

Anyone with the file can read the presenter notes, even with **Presenter notes** turned off. The opening comment in the HTML source lists the player’s licenses and credits.

## PDF

Each imported page becomes a slide. Artwork on hidden PDF layers starts at 0% opacity.

| Content | What you can edit |
| --- | --- |
| Text | Embedded fonts may contain only the original letters. [Choose another font](tools/pdf.md) for missing characters. Outlined letters remain paths. |
| Pictures | An aligned rectangle becomes a crop. Resetting the crop leaves curved masks and cutouts intact. |
| Lines | A clipped stroke can become an [editable outline](../reference/slides.org/Path.md#clipped-pdf-strokes). |
| Gradients | Linear and radial fills usually keep editable color stops. Mesh gradients and intersecting radial circles become pictures. |
| Transparency | A mask moves with its artwork. Editing individual parts can change overlapping colors. |

PDF export preserves many simple shapes as vectors. Arrowheads and underlines can return as separate shapes on import. For selectable text, use **Carlito** or a font marked **Deck**. Missing characters or complex effects can turn a text box into an image.

Remove sensitive content from the original before importing. A crop can leave the complete picture in the file. See [PDF assets](../reference/assets/PDF.md) for details.

## PowerPoint

PowerPoint files import locally. Each slide, including a hidden one, retains its place in the editor. [Hidden slides](../reference/assets/PowerPoint.md#hidden-slides) usually sit outside the playback route.

PPTX export is best effort. For the closest editable copy, import into a new presentation and keep **Export each keyframe** off. A slide with unsupported effects can become a picture. Use HTML to preserve Elucidate playback.

### Text and pictures

| Item | Behavior |
| --- | --- |
| Line spacing | **Line height** uses a percentage of font size. Fixed 36 pt spacing on 20 pt text reads 180%. PowerPoint’s 95% single spacing reads 114%. |
| Lists | A manual line break keeps both lines on the same click. A new paragraph can have a separate click. |
| Case | Uppercase and small caps retain their settings. Lowercase exports as editable lowercase letters. |
| Slide numbers | The number can remain a live field when it matches the page. Otherwise it can become ordinary text. |
| Backgrounds | A logo inherited from a master has a separate copy on each slide. Stretched picture backgrounds support [cropping and tiling](../how-to/editing.md#crop-a-picture). |
| Tables | Shared borders become single lines. Moving individual cells can turn the table into grouped shapes. |
| Frames | Frames without clipping can become groups. PowerPoint keeps child positions without automatically arranging them on resize. |

### Animations

A click can start several effects, even if its first object is invisible. Use the [timeline](playback.md#interval) to check the delay. **Separate rotation timing** lets a shape finish growing while it continues turning.

- Keep a group together to preserve a shared spin.
- Keep a label and its shape together to preserve a shared animation.
- For a PowerPoint Morph, matching names beginning with `!!` in the Selection Pane pair two objects.
- A moving group can share an emphasis effect when the members use identical timing.

A PPTX can retain presenter notes and unused media from the original. See [PowerPoint assets](../reference/assets/PowerPoint.md) for fonts, equations, shapes and effect support.
