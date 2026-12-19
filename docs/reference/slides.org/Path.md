# Path heading

A pen curve can be open or closed. Open paths need at least two knots and closed paths at least three.

```org
* Example
** Path
:PROPERTIES:
:ID: ed27d26c-184b-4eee-aa7b-181d85e5b5ae
:END:
```

A closed path with four anchors at the ends of the horizontal and vertical radii and standard quarter-ellipse handles displays as a smooth ellipse. It stays a path. Move an anchor or bend a handle to reshape it.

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

## PDF transparency

A PDF soft mask supplies opacity from brightness or alpha. It follows the object when you move, resize or rotate it. The mask comes from the linked PDF and has no separate Org heading. Keep the source file in `assets/`. Blend modes use the object's ordinary `:blend` property. When a PDF group supplies a blend or opacity, its members inherit it. Overlapping members can therefore composite differently from a group painted as one layer.
