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

Set `:auto-size t` to grow during editing. A manual resize fixes the box. A supplied style requires [Typography](../types/Typography.md). Use `:style :fill` for glyphs and `:style :background` for the box. Runs use UTF-16 offsets. A body of `{{{page}}}` renders the route number. See [Typography fields](../layout.lisp/Typography.md).
