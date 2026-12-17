# Sketch heading

An open freehand stroke uses the sketch tool. It requires at least two knots. Closure is invalid.

```org
* Example
** Sketch
:PROPERTIES:
:ID: d1aee74c-8326-491f-99e9-731e114f7c47
:END:
```

## Fields

| Field | Value |
| --- | --- |
| Content | `path` · Tool `sketch` |
| Default free box | 320 × 180 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("d1aee74c-8326-491f-99e9-731e114f7c47"
 (:x 96 :y 96 :nodes ((:x 0 :y 1) (:x 0.4 :y 0) (:x 1 :y 0.7)) :closed nil))
```

Each [Knot](../types/Knot.md) is expressed in fractions of the box. Handle offsets use the same scale. Stroke width and caps belong in [paint](../layout.lisp/Paint.md).
