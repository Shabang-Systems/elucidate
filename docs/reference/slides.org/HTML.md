# HTML heading

An HTML source block creates a single responsive object. The editor stores the source and sanitizes rendered HTML and CSS.

```org
* Example
** HTML
:PROPERTIES:
:ID: bbba619b-1a0b-447f-adb1-53cccaaabdc2
:END:
#+begin_src html
<style>strong { color: #3E7CB1 }</style>
<strong id="total">42</strong>
#+end_src
```

## Fields

| Field | Value |
| --- | --- |
| Content | `html` |
| Default free box | 320 × 180 logical units on Org import |
| Parent | [Slide](Slide.md), [Canvas](Canvas.md), [Frame](Frame.md) or [Keyframe](Keyframe.md) |
| Drawer | [Common object properties](Drawers.md) |
| Geometry | `:x :y :width :height :rotation :opacity` or child `:sizing` for layout inside a Frame |
| Paint | [ObjectStyle](../types/ObjectStyle.md) |

## Layout entry

```lisp
("bbba619b-1a0b-447f-adb1-53cccaaabdc2"
 (:x 96 :y 96 :width 640 :height 360))
```

Use one HTML block with inline CSS. Prefix literal source lines starting with `#+` with a comma. Stable element IDs help match elements across poses. The object box sets the available viewport. Change `:content (:source …)` in a [destination patch](../animation.md).
