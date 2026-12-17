# Frame heading

A flex container arranges children in outline order. Add one star per nested level. Paragraphs directly inside a frame create child text boxes.

```org
* Example
** Frame
:PROPERTIES:
:ID: 0da99536-e370-426e-b787-2f20eb954dee
:END:
*** Text
Left
*** Frame
**** Text
Right
```

## Fields

| Field | Value |
| --- | --- |
| Content | `frame` |
| Default free box | 720 × 480 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("0da99536-e370-426e-b787-2f20eb954dee"
 (:x 96 :y 96 :layout (:direction "row" :gap-x 24 :padding (16 16 16 16))))
```

Use [Layout](../types/Layout.md) for the frame and [Sizing](../types/Sizing.md) for each child. A child can be another Frame. The default is a row with stretch alignment. Nesting depth is limited to 128. See [frame layout](../layout.lisp/Frames.md) for box sizing and spacing.
