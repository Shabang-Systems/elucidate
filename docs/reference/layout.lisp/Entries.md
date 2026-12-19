# Geometry entries

```lisp
(:version 2 :viewport (:x 32 :y 48 :zoom 0.5)
 :entries (("8e0320ec-57f2-4382-aa43-7c2b58a2179a"
   (:x 0 :y 0 :width 1920 :height 1080 :background "#FFFFFF"))))
```

The viewport maps a world point to `world × zoom + (x,y)` inside the canvas. Zoom ranges from 0.025 to 8. Positive X points right and positive Y points down. Slide positions are world coordinates. Free children use slide-local coordinates. Unparented objects use world coordinates. Flex children get their boxes from layout. The association list order has no effect on paint order.

| Entry fields | Rules |
| --- | --- |
| `:x :y :width :height` | Top-left box in logical units. Slides default to 1920 × 1080. Valid slide dimensions are 1–100000 each. |
| `:opacity` | 0–1, default 1. On slides this affects the background. |
| `:background :gradient` | Slide color and optional gradient. For objects use fields inside `:style`. |
| `:rotation` | Object angle in degrees, initially 0. |
| `:style :explicit-style` | Paint and typography. Elucidate marks an explicit style equal to the inferred default to preserve that distinction. |
| `:auto-size` | Text follows measured content when true. A manual resize fixes the box. |
| `:layout :sizing` | Frame configuration and child layout inputs respectively. |
| `:arc` | Circle `(:start 0 :sweep 270 :ratio 40)`. Start 0–360°, absolute sweep 1–360°, inner radius 0–99 percent. |
| `:nodes :closed` | Path geometry and closure. |
| `:shear :mirror :transpose` | [Image orientation](../slides.org/Image.md#layout-entry) after cropping. |
| `:tile` | [Repeated image](../slides.org/Image.md#repeated-images) size, offset and reflection. |
| `:crop :path-crop` | [Image crop and PDF clipping paths](../slides.org/Image.md#layout-entry). |
| `:artwork :pdf-page :pdf-index` | [Media metadata](../assets/index.md). |
