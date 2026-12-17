# Rectangle heading

A rectangle has independent width and height. Unlike a Frame, it has no children.

```org
* Example
** Rectangle
:PROPERTIES:
:ID: 3929ad45-c02b-4475-b000-f1decd25812e
:END:
```

## Fields

| Field | Value |
| --- | --- |
| Content | `rectangle` |
| Default free box | 320 × 180 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("3929ad45-c02b-4475-b000-f1decd25812e"
 (:x 96 :y 96 :style (:fill "#3E7CB1" :stroke "#0D1821" :stroke-width 0 :radius 16)))
```

Place `:radius` inside `:style` to round the corners. It accepts 0–10000 logical units. [Paint](../layout.lisp/Paint.md) controls the surface, outline, blend, effect and gradient.
