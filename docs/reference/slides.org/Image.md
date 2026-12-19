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

`:shear` is the signed horizontal displacement of the bottom edge relative to the top edge, divided by the box width. Values must be greater than −1 and less than 1. The default is 0. For example, `:shear 0.25` offsets the bottom of a 400-unit picture by 100 units to the right. The projected image stays inside the box. Shear applies after crop and tiling, before transpose and mirror.

For PDF imports, an aligned rectangular clip, including a PDF form boundary, contributes to the crop fractions. Curved and angled clips stay attached as vector masks from the linked PDF.

When a PDF draws the rectangle as a series of lines, Elucidate records `:path-crop t` alongside the crop. Keep this flag when editing or resetting `:crop` so the original outline does not clip the image a second time. Older entries without the flag retain the original box and clipping path. Ordinary image files need no flag.

## Repeated images

An image can repeat inside its original box. Keep the same Org link and add a [tile](../types/ImageTile.md) to its layout entry.

```lisp
:tile (:enabled t :width 160 :height 90 :x 16 :y -8 :flip-x t :flip-y nil)
```

All seven fields are required when `:tile` is present. Width and height are positive and describe one copy after cropping. The first copy starts 16 units to the right and 8 units above the image origin. Copies extend in both directions. Here every other column is mirrored. Set `:flip-y t` to mirror alternate rows. The image’s own orientation applies to the whole pattern. Omitting `:tile` or setting `:enabled nil` stretches the crop to the image box.

A PowerPoint tile alignment becomes a local offset at import. Changing the box later keeps that offset. The importer reads PNG pixel density and JPEG JFIF density when available, with 144 pixels per inch as the fallback. Other density metadata and rounding in PowerPoint can change the spacing. PPTX export keeps a native picture fill. PDF export renders the pattern as an image.
