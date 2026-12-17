# Paint and gradients

A supplied style requires `:fill`, `:stroke`, and `:stroke-width` (0–100). Text styles additionally require `:typography`. Colors are quoted `#RRGGBB` or `#RRGGBBAA`. Transparent black is `"#00000000"`.

| Optional style field | Values |
| --- | --- |
| `:background` | Text box background. Fill colors the glyphs. |
| `:radius` | 0–10000 |
| `:blend` | `normal multiply screen overlay darken lighten color-dodge color-burn hard-light soft-light difference exclusion hue saturation color luminosity` |
| `:effect` | `none glass blur shadow glow` |
| `:blur :depth` | 0–100 each |
| `:gradient` | Required `:kind` (`none horizontal vertical diagonal linear radial`) and `:color`. Optional `:angle`, `:scaled`, and `:stops`. Each stop has `:offset` in 0–1 and `:color`. Sort by increasing offset. |
| `:start-cap :end-cap` | Open paths in drawing order. `flat round square arrow triangle stealth dot diamond` |
| `:start-cap-size :end-cap-size` | Each has `:width` and `:length`, each one of `sm med lg`. |
