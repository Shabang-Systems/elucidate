# Text Steps

Reveal text or switch formatting by word or character. Offsets are UTF-16 boundaries. Interval sets the fraction of progress between starts. Fade range selects a section of a whole text box’s fade.

| Field | Value |
| --- | --- |
| `:unit` | `"character"` or `"word"` |
| `:offsets` | List of `number` |
| `:interval` | `number` |
| `:backwards` | `t` or `nil` |
| `:fade-range` | `number`, `number` |

[Formatting steps](../warp.lisp/Timing.md) · [Data types](../types.md)
