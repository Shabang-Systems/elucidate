# Text heading

One box holds the complete multiline body. Use a comma before a literal heading or drawer. A list renders as one box with one marker style. A list's default height grows with its line count.

```org
* Example
** Text
:PROPERTIES:
:ID: 36357ad4-63bc-4d59-9fb9-4c8db30f6835
:END:
- First
  - Detail
- Second
```

## Fields

| Field | Value |
| --- | --- |
| Content | `text` |
| Default free box | 1728 × 96 for ordinary text logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("36357ad4-63bc-4d59-9fb9-4c8db30f6835"
 (:x 96 :y 96 :auto-size t))
```

Set `:auto-size t` to grow during editing. A manual resize fixes the box. A supplied style requires [Typography](../types/Typography.md). Use `:style :fill` for glyphs and `:style :background` for the box. Runs use UTF-16 offsets. In a list, a literal Unicode line separator (U+2028) continues the item on a new line and counts as one unit. A newline starts a separate item. Use `{{{page}}}` alone or inside a line to render the route number. Run offsets count the full field in the source. The number takes the style of the first opening brace. See [Typography fields](../layout.lisp/Typography.md).

## Inline emphasis

Write emphasis within a line. The same syntax works in paragraphs, explicit text boxes and list items.

```org
* Forecast
** Text
- *Revenue* rose /slightly/.
  - _April_ exceeded +March+ expectations.
- *Review /both/ forecasts*
```

| Markup | Text style |
| --- | --- |
| `*Revenue*` | Bold |
| `/slightly/` | Italic |
| `_April_` | Underline |
| `+March+` | Strikethrough |

Start and end on word boundaries. Keep the markers against the text. Nested spans combine their styles. The word “both” in the example is bold and italic. A marker inside a word, as in `file_name_here`, stays literal.

Paired code and verbatim markers protect their contents. For example, `~*example*~` keeps the stars visible. An unmatched opener leaves later formatting intact. In `=x *bold*`, only “bold” is bold. In `/usr/bin/env /here/`, the path stays literal and only “here” is italic.

To show the markers themselves, prefix the line with a comma, as in `,Show *stars*`. In a list, put the comma after the bullet and space. The editor adds escapes automatically for literal text.

Ranges in [layout.lisp](../layout.lisp/Typography.md) count the displayed text, excluding emphasis markers. A nested list level contributes one tab. A color or font override can overlap emphasis. Formatting that cannot be written as Org emphasis without changing the selection stays in layout.lisp.
