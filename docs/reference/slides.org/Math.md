# Math heading

The body contains an unnumbered LaTeX equation environment. The editor exposes just the inner formula.

```org
* Example
** Math
:PROPERTIES:
:ID: 6bf26c9e-39e3-4a53-880a-62334c0702d4
:END:
\begin{equation*}
\dv{x}{t} = {\color{red}v}
\end{equation*}
```

## Fields

| Field | Value |
| --- | --- |
| Content | `math` |
| Default free box | 320 × 180 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("6bf26c9e-39e3-4a53-880a-62334c0702d4"
 (:x 96 :y 96 :style (:fill "#0D1821" :stroke "#0D1821" :stroke-width 0)))
```

An inline color command overrides the base fill locally. Elucidate also accepts a LaTeX source block. Omit `:artwork` when generating a new equation. [MathArtwork](../types/MathArtwork.md) describes the optional cache.

## Moving an equation

When two copies of the same formula have cached previews, **Move** aligns the visible symbols as the box changes size. **Morph** interpolates the editable glyph contours. Changing the source or fill invalidates the preview.

The optional `:ink` field inside `:artwork` gives the transparent left, top, right and bottom margins as fractions of the preview image. For example, `:ink (0.1 0 0.2 0)` excludes the leftmost 10% and rightmost 20% when aligning symbols. Values are nonnegative and each opposite pair must sum to less than one. Without this field, Move uses the full preview. The still image keeps all four margins.
