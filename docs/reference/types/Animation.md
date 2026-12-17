# Animation

Sequences give ordered destinations for each owner. Transitions are keyed by destination, initial owner or slide-link UUID.

| Field | Value |
| --- | --- |
| `:start` | `string` |
| `:ends` | List of `string` |
| `:end-delays` | Map of UUIDs to `number` |
| `:slide-links` | Map of UUIDs to [Slide link](../warp.lisp/SlideLinks.md) |
| `:sequences` | Map of UUIDs to List of [Keyframe](Keyframe.md) |
| `:introduced` | Map of UUIDs to `string` |
| `:transitions` | Map of UUIDs to [Transition](../warp.lisp/Transitions.md) |
| `:handles` | List of [Pin](Pin.md) |

[Embedded animation](../template.lisp/Templates.md) · [Data types](../types.md)
