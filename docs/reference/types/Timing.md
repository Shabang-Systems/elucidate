# Timing

Duration and offset use seconds. Ease selects the interpolation rule. The curve is the pair of cubic control points in normalized time and value coordinates.

| Field | Value |
| --- | --- |
| `:run-holds` | List of until (`number`), runs (List of [TextRun](TextRun.md)) |
| `:text-steps` | [TextSteps](TextSteps.md) |
| `:hue` | `number` |
| `:rgb` | `t` or `nil` |
| `:temporary-opacity` | `number` |
| `:absolute-opacity` | `t` or `nil` |
| `:flash` | `"in"` or `"out"` |
| `:offset` | `number` |
| `:cycles` | `number` |
| `:auto-reverse` | `t` or `nil` |
| `:ramp` | `number`, `number` |
| `:spin` | `t` or `nil` |
| `:blinks` | `number` |
| `:duration` | `number` |
| `:ease` | `string` |
| `:curve` | `number`, `number`, `number`, `number` |

[Timing rules](../warp.lisp/Timing.md) · [Data types](../types.md)
