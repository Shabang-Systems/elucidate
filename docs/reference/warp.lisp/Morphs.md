# Morph records

Each item of `:morphs` pairs one previous object with one incoming object. Use the same ID twice to animate a change within an existing object.

```lisp
(:from "20d4dbab-e20a-40b6-a842-4f35f8632289"
 :to "6724cb5c-671a-4e14-8aba-585b3d31dd85"
 :mode "move" :unit "word" :matching "content")
```

| Field | Use |
| --- | --- |
| `:from :to` | Existing source and destination UUIDs |
| `:mode` | `move morph crossfade typewriter draw scale wipe instant` |
| `:unit` | `textbox paragraph line word character glyph custom` |
| `:matching` | `content position manual` |
| `:anchors` | Pairs of nonnegative source and destination indices for manual matching |
| `:copy` | Boolean. Defaults to false. True keeps the source after a transfer. |

Specify the mode, unit and matching strategy explicitly in generated records. The incoming object's [timing](Timing.md) controls the transformation. With different IDs, the default consumes the source and reveals the target. This visibility change can occur even without a separate show patch. Artwork with incompatible geometry may produce an approximate transformation.
