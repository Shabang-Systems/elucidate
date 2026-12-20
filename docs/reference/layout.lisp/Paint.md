# Paint and gradients

A supplied style requires `:fill`, `:stroke`, and `:stroke-width` (0–100). Text styles additionally require `:typography`. Colors are quoted `#RRGGBB` or `#RRGGBBAA`. Transparent black is `"#00000000"`.

| Optional style field | Values |
| --- | --- |
| `:background` | Text box background. Fill colors the glyphs. |
| `:stroke-join` | `"round"`, `"miter"` or `"bevel"`. Paths default to round and rectangles to miter. |
| `:miter-limit` | Ratio of miter length to stroke width, at least 1. Defaults to 10. A longer point becomes a bevel. |
| `:radius` | 0–10000 |
| `:oval` | Image outline, 0–100 percent. Zero keeps the corner radius. At 100 the ellipse fills the box. Defaults to 0. |
| `:brightness` | Image brightness from −100 to 100 percent. Negative values darken the image. Defaults to 0. |
| `:contrast` | Image contrast from −100 to 100 percent. At −100 all colors become the same shade. At 100 each channel switches between its minimum and maximum. Defaults to 0. |
| `:grayscale` | Image desaturation, 0–100 percent. Zero keeps the source colors. At 100 only shades of gray remain. Defaults to 0. |
| `:blend` | `normal multiply screen overlay darken lighten color-dodge color-burn hard-light soft-light difference exclusion hue saturation color luminosity` |
| `:effect` | `none glass blur shadow glow repeat` |
| `:repeat-count` | 1–128 evenly spaced instances around a circle, including the original. Defaults to 8. Fractional counts round to the nearest integer for display. |
| `:repeat-x :repeat-y` | Rotation center, −1000 to 1000 percent of width and height from the top left. Defaults to 50 and 100. Group members with matching Repeat settings share the group bounds. |
| `:blur :depth` | 0–100 each |
| `:effect-color` | Shadow or glow color, including optional alpha. Defaults to `"#0D182140"` for a shadow and the fill for a glow. |
| `:shadow-x :shadow-y` | Signed pixel offsets to the right and down. Defaults are zero and half the blur, respectively. |
| `:shadow-scale-x :shadow-scale-y` | Signed percentages. Both default to 100. Negative values reflect the shadow. |
| `:shadow-skew-x :shadow-skew-y` | Shear angles in degrees strictly between −90 and 90. Both default to 0. |
| `:shadow-origin-x :shadow-origin-y` | Percentages from 0 to 100, measured from the left and top. Defaults are 50 and 100. |
| `:shadow-rotate` | `t` applies scale, skew and offset in the object's coordinate system. The default `nil` uses the slide axes and the rotated object's enclosing rectangle. |
| `:gradient` | Required `:kind` (`none horizontal vertical diagonal linear radial`) and `:color`. Optional `:angle`, `:scaled`, `:ellipse`, `:focus` and `:stops`. Each stop has `:offset` in 0–1 and `:color`. Sort by increasing offset. |
| `:start-cap :end-cap` | Open paths in drawing order. `flat round square arrow triangle stealth dot diamond` |
| `:start-cap-size :end-cap-size` | Each has `:width` and `:length`, each one of `sm med lg`. |

## Radial gradients

```lisp
:gradient (:kind "radial" :color "#3E7CB1" :ellipse (0.25 0.5 0.65 0.4) :focus (-0.5 0))
```

Only radial gradients accept `:ellipse`. The four values give the center X, center Y, radius X and radius Y. X values are fractions of the width and Y values are fractions of the height. The center is measured from the top left and may lie outside the object. Both radii must be positive. Omitting `:ellipse` sets all four values to 0.5.

The optional radial `:focus` pair gives the starting point relative to the center, in units of the horizontal and vertical radii. The sum of the two squared values must be at most 1. The default is `(0 0)`. The example starts halfway from the center to the left edge of the ellipse.
