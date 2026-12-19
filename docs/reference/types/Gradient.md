# Gradient

The main fill or background supplies the base color. Stop offsets are ordered from zero to one. Angles use degrees.

| Field | Value |
| --- | --- |
| `:kind` | `"none"` or `"vertical"` or `"horizontal"` or `"diagonal"` or `"linear"` or `"radial"` |
| `:color` | `string` |
| `:angle` | `number` |
| `:scaled` | `t` or `nil` |
| `:ellipse` | `number`, `number`, `number`, `number` |
| `:focus` | `number`, `number` |
| `:stops` | List of offset (`number`), color (`string`) |

[Paint](../layout.lisp/Paint.md) · [Data types](../types.md)
