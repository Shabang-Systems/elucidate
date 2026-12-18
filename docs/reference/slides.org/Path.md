# Path heading

A pen curve can be open or closed. Open paths need at least two knots and closed paths at least three.

```org
* Example
** Path
:PROPERTIES:
:ID: ed27d26c-184b-4eee-aa7b-181d85e5b5ae
:END:
```

## Fields

| Field | Value |
| --- | --- |
| Content | `path` · Tool `pen` |
| Default free box | 320 × 180 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("ed27d26c-184b-4eee-aa7b-181d85e5b5ae"
 (:x 96 :y 96 :nodes ((:x 0 :y 1 :handle (:x 0.3 :y -1))
          (:x 1 :y 1 :incoming (:x -0.3 :y -1))) :closed nil))
```

Each [Knot](../types/Knot.md) has normalized X and Y. The outgoing handle and incoming vector are offsets. An omitted incoming vector reflects the outgoing one. Use `:straight t` for a straight preceding segment and `:move t` for a new subpath. End caps apply to open paths.

## Clipped PDF strokes

A stroke that crosses a mask becomes a filled path tracing the visible ink. Double-click the path to adjust its outline. Use **Fill** to recolor it. If the original shape had a fill too, the fill and outline are separate objects.

Lines with enough clearance inside a convex mask retain their stroke controls. Curved and compound masks can produce outlines even for lines fully inside them. Outlined dashes support a repeating pair of ink and gap lengths or a single length for both. More complex dash patterns currently appear solid.
