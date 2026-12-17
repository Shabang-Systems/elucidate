# Circle heading

A circle can also render a sector, arc or ring. Free circles require equal width and height.

```org
* Example
** Circle
:PROPERTIES:
:ID: 8b325e90-78c4-4975-962b-936072bdab46
:END:
```

## Fields

| Field | Value |
| --- | --- |
| Content | `circle` |
| Default free box | 200 × 200 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("8b325e90-78c4-4975-962b-936072bdab46"
 (:x 96 :y 96 :arc (:start 0 :sweep 270 :ratio 65)))
```

The [CircularArc](../types/CircularArc.md) uses degrees for start (0–360) and sweep (absolute 1–360). Ratio is the inner radius as a percentage (0–99). Omit the arc for a full disk. A negative sweep reverses direction.
