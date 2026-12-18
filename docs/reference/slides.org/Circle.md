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

## PowerPoint

| Circle geometry | Editable PowerPoint shape |
| --- | --- |
| Full disk | Ellipse |
| Full ring | Doughnut |
| Partial disk | Pie |
| Partial ring | Block arc |

Angles use 60,000 units per degree in PPTX. A negative sweep uses a vertical flip. A full disk or ring has no visible start angle, so its start resets to zero on import. The hole ratio converts to band thickness as a fraction of the diameter. A ratio of 60% leaves a band 20% of the diameter wide.

Circular presets with unequal width and height, a sweep below 1° or a hole above 99% use editable paths. An open arc also uses a path.
