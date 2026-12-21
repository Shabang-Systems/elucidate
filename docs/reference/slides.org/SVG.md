# SVG heading

One SVG block creates one editable vector drawing. The presentation contains its source, so the original file can move.

```org
* Diagram
** SVG
:PROPERTIES:
:ID: 34bd9f34-12ef-4083-ad5f-a4d8353146f7
:END:
#+begin_src svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
  <circle cx="160" cy="90" r="70" fill="#3E7CB1"/>
</svg>
#+end_src
```

## Fields

| Field | Value |
| --- | --- |
| Content | `svg` with a `:source` string |
| Default box without layout | 320 × 180 logical units |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` in a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Source

Use a single `<svg>` root. A `viewBox` defines the drawing coordinates. Local references such as `href="#shape"` and `fill="url(#gradient)"` resolve within that drawing. Scripts, event handlers and external resources cannot run or load. Use Elucidate keyframes for animation.

Prefix literal lines starting with `#+` or an Org heading with a comma. To replace the drawing on a keyframe, set `:content (:source …)` in its [destination patch](../animation.md). The [SVG editor](../../usage/tools/svg.md) previews the result.
