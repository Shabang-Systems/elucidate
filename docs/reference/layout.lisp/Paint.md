# Paint and gradients

A supplied style requires `:fill`, `:stroke`, and `:stroke-width` (0–100). Text styles additionally require `:typography`. Colors are quoted `#RRGGBB` or `#RRGGBBAA`. Transparent black is `"#00000000"`.

| Optional style field | Values |
| --- | --- |
| `:background` | Text box background. Fill colors the glyphs. |
| `:stroke-join` | `"round"`, `"miter"` or `"bevel"`. Paths default to round and rectangles to miter. |
| `:miter-limit` | Ratio of miter length to stroke width, at least 1. Defaults to 10. A longer point becomes a bevel. |
| `:radius` | 0–10000 |
| `:blend` | `normal multiply screen overlay darken lighten color-dodge color-burn hard-light soft-light difference exclusion hue saturation color luminosity` |
| `:effect` | `none glass blur shadow glow` |
| `:blur :depth` | 0–100 each |
| `:effect-color` | Shadow or glow color, including optional alpha. Defaults to `"#0D182140"` for a shadow and the fill for a glow. |
| `:shadow-x :shadow-y` | Signed pixel offsets to the right and down. Defaults are zero and half the blur, respectively. |
| `:gradient` | Required `:kind` (`none horizontal vertical diagonal linear radial`) and `:color`. Optional `:angle`, `:scaled`, `:ellipse` and `:stops`. Each stop has `:offset` in 0–1 and `:color`. Sort by increasing offset. |
| `:start-cap :end-cap` | Open paths in drawing order. `flat round square arrow triangle stealth dot diamond` |
| `:start-cap-size :end-cap-size` | Each has `:width` and `:length`, each one of `sm med lg`. |

## Radial gradients

```lisp
:gradient (:kind "radial" :color "#3E7CB1" :ellipse (0.25 0.5 0.65 0.4))
```

Only radial gradients accept `:ellipse`. The four values give the center X, center Y, radius X and radius Y. X values are fractions of the width and Y values are fractions of the height. The center is measured from the top left and may lie outside the object. Both radii must be positive. Omitting `:ellipse` sets all four values to 0.5.
