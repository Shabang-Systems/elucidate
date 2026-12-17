# Morph

Match the preceding pose of the source to the incoming pose of the destination. Copy keeps the source visible. Anchors pair source and target indices.

| Field | Value |
| --- | --- |
| `:from` | `string` |
| `:to` | `string` |
| `:mode` | `"move"` or `"morph"` or `"crossfade"` or `"typewriter"` or `"draw"` or `"scale"` or `"wipe"` or `"instant"` |
| `:unit` | `"textbox"` or `"paragraph"` or `"line"` or `"word"` or `"character"` or `"glyph"` or `"custom"` |
| `:matching` | `"content"` or `"position"` or `"manual"` |
| `:anchors` | List of `number`, `number` |
| `:copy` | `t` or `nil` |

[Morphs](../warp.lisp/Morphs.md) · [Data types](../types.md)
