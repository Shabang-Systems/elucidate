# Line heading

A straight open segment uses the line tool. Its two knots have no tangent vectors.

```org
* Example
** Line
:PROPERTIES:
:ID: add31cac-4ea5-4035-ad5a-86fa92afa786
:END:
```

## Fields

| Field | Value |
| --- | --- |
| Content | `path` · Tool `line` |
| Default free box | 320 × 1 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("add31cac-4ea5-4035-ad5a-86fa92afa786"
 (:x 96 :y 96 :nodes ((:x 0 :y 0.5) (:x 1 :y 0.5)) :closed nil))
```

These are the default endpoints. Coordinates are box fractions. [Cap](../types/Cap.md) fields `:start-cap` and `:end-cap` in `:style` follow knot order. Use a [Path](Path.md) for bends.
