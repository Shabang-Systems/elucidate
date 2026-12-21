# Data exchange

A complete presentation travels as a [package](storage.md). A selected subset travels as a [clipboard fragment](#clipboard). The same UUIDs join the outline, geometry, transitions and constraints inside either representation.

## Scene

A scene is the set of slides and artwork before any animation plays. The outline supplies the order and UUIDs. A complete object record inside a [template](template.lisp/Templates.md) also carries its own membership and content.

| Field | Value |
| --- | --- |
| `:parent` | Slide UUID or null for an object on the canvas |
| `:frame` | Immediate Frame UUID, if any |
| `:groups` | Group UUIDs, outermost first |
| `:x :y :width :height` | [Box](types/Box.md) before rotation. A child uses slide-local coordinates. |
| `:rotation :opacity :show :paragraphs :stretch` | Initial [pose](types/Pose.md) |
| `:frame-offset` | Horizontal and vertical displacement from a frame child’s layout position, in slide units |
| `:style :sizing` | [Paint](types/ObjectStyle.md) and optional [frame sizing](types/Sizing.md) |
| `:pdf :pdf-page :pdf-index` | Original PDF path, one-based page and zero-based source index |
| `:content` | One of the records below |

| `:kind` | Other content fields |
| --- | --- |
| `rectangle` | None |
| `circle` | Optional `:arc` |
| `frame` | `:layout` |
| `text` | `:text`, optional `:auto-size` |
| `path` | `:tool` (`line`, `pen` or `sketch`), `:nodes`, `:closed` |
| `image` | `:src`, optional `:crop`, [`:path-crop`](slides.org/Image.md#layout-entry), `:tile`, `:shear`, `:mirror`, `:transpose` |
| `html`, `svg` | `:source` |
| `math` | `:source`, optional `:artwork` |

In an ordinary deck, use [Org headings](slides.org/index.md) for the object's identity and body. Write only [layer fields](layout.lisp/Entries.md) in its layout entry. In a keyframe, a content patch can change a subset of the content record.

## Clipboard

A desktop selection uses a JSON envelope.

| Key | Value |
| --- | --- |
| `version` | Integer 1 |
| `files` | Object containing four UTF-8 strings keyed by `slides.org`, `layout.lisp`, `warp.lisp` and `constraints.lisp`, with an additional `notes.org` when slides have presenter notes |
| `sourceSlide` | Optional world origin `{x, y}` of the common source slide for copied objects |
| `assets` | Object mapping referenced relative paths to base64 data URLs for images and PDFs |

The fragment omits templates, playheads, history and playback start and end pins. A detached root uses world coordinates. A copied frame includes its children. Only complete groups and relationships inside the selection can travel with it. A link between two copied slides can survive the transfer. A link to an omitted slide is discarded.

Clipboard fragments include pictures used only in later keyframes and PDFs supplying embedded fonts. The standalone [HTML player](../usage/playback.md#recorded-html-playback) packages the rendered frames and their media separately from this clipboard format. If an optional equation preview is missing, the copy keeps the editable LaTeX and renders it locally. A missing file required by an image or PDF still stops the operation.

Each paste assigns fresh IDs. Pasting onto a slide subtracts `sourceSlide` from the detached coordinates of objects and their group tracks. Without a common source slide or destination slide, paste centers the selection around the destination point. Existing artwork keeps its identity. Media paths are updated for the destination deck. A plain text mention of a filename stays literal.

## Checks before sharing

1. Read each [heading](slides.org/index.md) and confirm the intended parent and order. Resolve every referenced UUID.
2. Verify positive dimensions, equal sides for free circles, sorted text runs and valid [asset](assets/index.md) paths.
3. For each timeline, check introductions, [incoming transitions](warp.lisp/Transitions.md), active [locks](constraints.lisp/Locks.md) and complete slide-link endpoints.
4. Open a copy, advance one step at a time and inspect the visible result. Reopen after saving to verify stable identity and playback.
