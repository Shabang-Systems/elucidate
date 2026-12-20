# Template records

A template is a complete record inside `:templates`. The editor uses the pair of name and kind for lookup. Saving again replaces that pair.

| Field | Meaning |
| --- | --- |
| `:name` | Nonblank single-line string |
| `:kind` | `slide text rectangle circle frame image html math line sketch pen`. Use the drawing tool for a path. |
| `:root` | Original target UUID |
| `:objects` | Ordered pairs of object UUID and full [scene object](../api.md#scene) |
| `:slide` | Optional slide with geometry, name, children, background, opacity and gradient |
| `:animation` | Optional [Animation](../types/Animation.md) for the slide, with string-keyed maps for embedded UUIDs |

Applying a slide template keeps the target slide identity and position. Child IDs, groups and internal animation IDs are remapped. Connections to other slides stay in the surrounding deck. A text template preserves the destination's text. Use the editor to save an example before copying nested templates. Referenced media must remain in [assets](../assets/index.md).

A text template saved from a newly imported PDF carries its embedded font when available. You can apply it to ordinary text even after removing the original label. Keep the PDF in `assets/` so the font remains available in the picker and template previews. A subset may lack characters you add.

Older templates may store a fallback font name. When the original PDF is available, the template picker uses the label’s page and text index to recover its embedded font for previews and applications. Choosing **Make Default** saves the recovered reference for future text boxes. An explicit system font choice stays in place.

## Applying a template in Design

Slide and frame templates replace their contents. For individual objects, Design applies the template to the displayed pose and carries the edit across the track. For example, if a rectangle rotates from 0° to 30° to 90°, applying a 45° template while viewing the middle pose gives 15°, 45° and 105°. The keyframes keep their timing.

A frame template captures its children as they look when saved. Applying it on a slide stores their visibility, paragraph visibility, content scale and offsets on [keyframe 0](../warp.lisp/Changes.md). This adds no playback step. To reuse the complete animation, save a slide template.

## Applying a template in Animate

An object template writes property changes on the active keyframe. Earlier poses stay intact. Later keys still override those properties. A frame keeps its current children so the layout of earlier poses stays intact.

Hovering over a slide template previews keyframe 0, including its background, gradient and opacity changes. Objects introduced on later builds stay hidden in the preview.

Applying the slide template places that opening pose on the active keyframe. Existing artwork is hidden there and new artwork is introduced there or on the template’s own later builds. Template builds are inserted immediately after that keyframe. Later destination keyframes retain their IDs, timing and changes.

The slide background, gradient and opacity take effect at the same keyframe. For example, applying a plain white template at keyframe 2 clears the gradient there. Keyframes 0 and 1 keep their original fills.

## Text formatting

With **Auto-size text** enabled, the template preview and the applied box fit the destination text at its new size. Fixed boxes and boxes inside frames keep their sizing rules. In Animate, the measured dimensions take effect at the current keyframe.

A style that covers the entire sample applies to the entire destination, even when the new label is longer. If you make that template the default, an empty box uses the style for the first characters you type.

Mixed formatting follows character positions. For example, if only the first letter of **A**BC is bold, applying the template to “Go” makes **G** bold. An emoji or a letter with a combining accent counts as one character. Ranges past the end of the destination disappear. Extra characters use the base typography.
