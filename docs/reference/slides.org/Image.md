# Image heading

The body holds one relative file link. Supply the image bytes under the package's assets directory.

```org
* Example
** Image
:PROPERTIES:
:ID: d38265de-0597-4f6e-a7cf-71ad39952416
:END:
[[file:assets/plot.png]]
```

## Fields

| Field | Value |
| --- | --- |
| Content | `image` |
| Default free box | 320 × 180 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("d38265de-0597-4f6e-a7cf-71ad39952416"
 (:x 96 :y 96 :crop (0.1 0 0.1 0) :mirror (t nil)))
```

The example crops 10% from each side and flips the result horizontally. The two `:mirror` flags are horizontal and vertical, in that order. With `:transpose t`, the image swaps axes before applying the flips. Both options default to no change. The image file stays intact.

Crop fractions run left, top, right, bottom. Negative fractions add space. Opposing edges must sum to less than one. Omitting crop uses the entire source. See [media](../storage.md#media-and-source-files) for formats and file names.

For PDF imports, an aligned rectangular clip, including a PDF form boundary, contributes to the crop fractions. Other image clips use the PNG alpha channel at the image’s original resolution. The linked PDF retains its original clipping paths.
