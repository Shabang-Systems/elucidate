# Text Run

Start is inclusive and end exclusive, in UTF-16 code units. Keep runs sorted and disjoint. Missing values inherit the base typography.

| Field | Value |
| --- | --- |
| `:start` | `number` |
| `:end` | `number` |
| `:font` | `string` |
| `:casing` | `"normal"` or `"small-caps"` or `"uppercase"` or `"lowercase"` |
| `:fill` | `string` |
| `:stroke` | `string` |
| `:stroke-width` | `number` |
| `:size` | `number` |
| `:letter-spacing` | `number` |
| `:font-weight` | `number` |
| `:font-width` | `number` |
| `:bold` | `t` or `nil` |
| `:italic` | `t` or `nil` |
| `:underline` | `t` or `nil` |
| `:strikethrough` | `t` or `nil` |
| `:kerning` | `t` or `nil` |

[Typography](../layout.lisp/Typography.md) · [Data types](../types.md)
