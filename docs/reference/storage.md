# Deck format

A `.elucidation` package is a directory. The files below are UTF-8 unless binary. The first two files are sufficient to start. See [Edit a deck programmatically](../tutorials/programming.md) for a complete example.

| Path | Contents |
| --- | --- |
| [slides.org](slides.org/index.md) | Outline, identity, membership, stacking, text, markup and keyframe order |
| [layout.lisp](layout.lisp/index.md) | Version 2 viewport, geometry and style |
| [notes.org](notes.org/index.md) | Optional presenter notes keyed by slide UUID and shared across the slide’s keyframes |
| [warp.lisp](warp.lisp/index.md) | Version 1 transitions, slide routes and property connections |
| [constraints.lisp](constraints.lisp/index.md) | Version 1 handles, measurements and lock intervals |
| [template.lisp](template.lisp/index.md) | Per-document templates and swatches |
| [playheads.json](playheads.json/index.md) | Object mapping timeline UUIDs to last viewed keyframe UUIDs. Missing entries start at zero. |
| [AGENTS.md](agents/index.md) | Optional one-line instructions with local paths to the manual and [elucidator](elucidator.md) |
| [assets](assets/index.md) | Original media, optional equation artwork and import sources |

Missing optional Lisp files imply empty data. A present file with zero bytes is invalid. External edits to the Org and Lisp files are detected while the deck is open. A playhead change stays outside the undo history. Each committed document edit can update several files. Files are saved individually, so an interruption can leave them out of sync. Keep a backup when changing structure externally.

## Org headings

[Slide](slides.org/Slide.md) · [Canvas](slides.org/Canvas.md) · [Keyframe](slides.org/Keyframe.md) · [Text](slides.org/Text.md) · [Circle](slides.org/Circle.md) · [Rectangle](slides.org/Rectangle.md) · [Frame](slides.org/Frame.md) · [Line](slides.org/Line.md) · [Sketch](slides.org/Sketch.md) · [Path](slides.org/Path.md) · [Image](slides.org/Image.md) · [HTML](slides.org/HTML.md) · [SVG](slides.org/SVG.md) · [Math](slides.org/Math.md)

## Identity and ordering

Use a hyphenated UUID string for every addressable item. Preserve case. The first occurrence of an outline ID keeps the ID, while later copies receive fresh IDs and can inherit geometry. Generate distinct IDs yourself when you need predictable references. Missing heading IDs are generated on read. Retain generated drawers when reordering. Elucidate may update headings with Org file links to matching layout and warp entries. The drawer supplies identity.

```org
* Diagram
:PROPERTIES:
:ID: 8e0320ec-57f2-4382-aa43-7c2b58a2179a
:END:
** Frame
*** Text
Source
*** Text
Destination
```

| Heading or drawer | Interpretation |
| --- | --- |
| `* Title` | A slide in document order. Slide names can repeat. |
| `:ELUCIDATE: canvas` on a top-level heading | Container for objects outside slides. Has an ID and no layout entry. |
| `** Text`, `Rectangle`, `Circle`, `Frame`, `Line`, `Path`, `Sketch`, `Image`, `HTML`, `SVG`, `Math` | Case-sensitive object types. Siblings paint back to front. A Frame accepts nested objects with one more star. |
| `:GROUPS:` | Space-separated group UUIDs from outermost to innermost. Members share a slide and immediate frame. Group membership preserves paint order. |
| `:PDF:` | A file link to the source PDF for an extracted object. |
| `** Keyframe: Name :click:` | Destination in timeline order. See [Keyframe](slides.org/Keyframe.md) and [object drawers](slides.org/Drawers.md) for `:auto:`, `:DELAY:`, `:APPEAR:` and `:OWNER:`. |

See [Object drawers](slides.org/Drawers.md) for optional properties, escaping, references and page fields.

## Lisp data syntax

Each file holds one data value. No Lisp code executes. Whitespace separates tokens and a semicolon starts a comment through the end of the line. The maximum nesting depth is 48.

| Syntax | Meaning |
| --- | --- |
| `(:stroke-width 2 :fill "#3E7CB1")` | Property list. A keyword becomes a lower camel case field, such as `strokeWidth`. Duplicate keys fail. |
| `(("UUID" (:x 10)) ("UUID2" (:x 20)))` | Association list. Each pair is a two-element list. UUIDs stay strings. |
| `(map "UUID" (:x 10))` | String-keyed object, used for embedded animation maps in templates. |
| `(1 2 3)`, `()`, `empty-map` | List, empty list, empty object |
| `t`, `nil`, `null` | True, false, null |
| `-2`, `0.75`, `1e3` | Numeric values. Use finite coordinates. |
| `"A \"quote\""` | String. Backslash quotes the following character. Write a literal newline for a line break and two backslashes for one backslash. |

Keywords are lowercased before hyphen conversion. String values retain case, including names such as `"boldItalic"`. Unsupported fields on strict records fail decoding. Omit absent optional values. An unreferenced layout entry can disappear when the outline is saved.

## Layout and coordinates

[Geometry entries](layout.lisp/Entries.md) · [Viewport](layout.lisp/Viewport.md) · [Frame layout](layout.lisp/Frames.md) · [Paint and gradients](layout.lisp/Paint.md) · [Typography](layout.lisp/Typography.md) · [Path knots](layout.lisp/Paths.md)

## Media and source files

```org
** Image
[[file:assets/plot.png]]
** HTML
#+begin_src html
<style>strong { color: #3E7CB1 }</style>
<strong id="value">42</strong>
#+end_src
** Math
\begin{equation*}
\dv{x}{t} = {\color{red} v}
\end{equation*}
```

- **Image** uses a direct child of `assets/`. Names allow letters, digits, spaces, hyphens, underscores and periods with a nonempty stem and no leading period. Extensions include PNG, JPG, JPEG, WebP, GIF, AVIF and BMP. Elucidate accepts up to 64 MiB per asset. `:crop` lists left, top, right and bottom fractions.
- **SVG** stores one vector drawing in a `#+begin_src svg` block. Double-click it to edit the source.
- **HTML** stores the source in Org. Rendering uses sanitized HTML and CSS. Keep stable DOM IDs for matching during transitions.
- **Math** stores the formula in Org. Optional `:artwork` has `:src :x :y :width :height :stamp` and can include [`:ink` margins](slides.org/Math.md#moving-an-equation). The box is relative to the equation. The unsigned stamp is FNV-1a over the UTF-16 source units, one zero and the fill string's units. Omit cached artwork when generating a new equation.
- **PDF** objects store `:PDF: [[file:assets/chart.pdf]]` in their drawer. Preserve the one-based `:pdf-page` and zero-based `:pdf-index` even when restacking. The original supplies intact-page rendering and embedded fonts such as `pdf:assets/chart.pdf#FaceName`. A subset may lack new characters. Edits render through individual objects, which can differ in clipping or transparency.
- **PowerPoint** imports into an empty deck can include `assets/<first-slide-uuid>.pptx` and a JSON index for export. Preserve both. Keep any [embedded font files](assets/PowerPoint.md#embedded-fonts) referenced by text in the deck. The editable outline, layout and animation files drive playback. Preserving the source may also preserve notes or hidden slides in an export. Structural changes can require flattened output.

See [Data exchange](api.md) for complete embedded records and clipboard fragments.

## File errors

If an edit pauses the canvas, the alert identifies the file. A location such as
`layout.lisp:2:3` means line 2, column 3. Both start at 1. The underline
marks the offending text or the position of a missing delimiter.

For example, a file starting with `:version 1` needs an opening `(` before
`:version` and a matching `)` after its last field. Correct the file and save
it to resume editing. If the error appeared while opening a deck, reopen it
after saving the correction.
