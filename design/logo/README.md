# Elucidate · Fan

[fan.svg](fan.svg) is the master, copied unchanged from concept 17. Use it for the full-color logo at any size.

| Use | File |
| --- | --- |
| Edit individual shapes | [Named SVG groups](svg/fan-layered.svg) |
| Apply a platform mask | [Square, full bleed](svg/fan-square.svg) |
| Place on a custom background | [Transparent mark](svg/fan-mark.svg) |
| Render without gradients or shadows | [Flat tile](svg/fan-flat.svg) |
| Print or overlay in one color | [Ink](svg/fan-ink.svg) or [white](svg/fan-white.svg) |
| Inherit CSS text color | [Inline SVG with currentColor](svg/fan-mono.svg) |
| Use a bitmap | [PNG sizes](png/) from 16 to 2048 px for the master, 512 and 1024 px for alternate treatments |
| Supply a desktop icon | [macOS ICNS](desktop/fan.icns) or [Windows ICO](desktop/fan.ico) |
| Place in a layout | [RGB PDFs](print/) of the master, transparent mark and ink mark |

The ICNS includes a transparent margin of about 10% on each side. The ICO and master PNGs use the full canvas. Avoid adding another margin to the ICNS.

## Recompose or animate

Stack the six [layer files](layers/) in numerical order on the same 128 × 128 canvas. Keep each layer at the origin and scale them together. Omit 01 for transparency. Move 05 and 06 together to preserve the shadow offset.

| Element | Center | Rotation | Color |
| --- | --- | --- | --- |
| Tile | 64, 64 | 0° | #1486FF to #0046D7 |
| Back | 56, 59 | −45° | #39BDFF |
| Middle | 66, 67 | −22.5° | #88EAFF |
| Front | 72, 78 | 0° | #FFFFFF |
| Shadow | 85, 52 | 0° | #0049B9 at up to 29% opacity |
| Disc | 85, 48 | 0° | #EDFF66 to #C0FF03 |

Each slide measures 68 × 46 with a corner radius of 6. The disc radius is 20. The shadow radius is 26.
