# Keyframe heading

`** Keyframe` creates a destination. Its place in the outline determines its index in the owner's timeline. A keyframe can introduce new objects, change existing ones through warp data, or do both.

```org
* Phase
** Keyframe: First :click:
*** Circle
** Keyframe: Explain :auto:
:PROPERTIES:
:DELAY: 0.5
:END:
*** Text
Half a second later
```

## Properties

| Field | Semantics |
| --- | --- |
| Name | Optional text following the colon. Names may repeat. |
| Trigger | Final `:click:` (default) or `:auto:` tag |
| `:ID:` | Destination UUID in `warp.lisp`. Generated when absent. |
| `:DELAY:` | Seconds before starting. Default 0, maximum 86400. |
| `:OWNER:` | Legacy group UUID. Opening the deck merges this track into the slide timeline, matching keyframes by index and appending extra steps. |
| Body | Paragraphs and lists introduce text objects. |
| Children | Three-star object headings introduce artwork. A nested Frame carries its descendants. |

Keep keyframes at level two. Use an object's `:APPEAR:` drawer when its spatial parent or paint order requires a different heading location. Elucidate may insert a warp link before the trigger. See [transition data](../animation.md) and [Keyframe fields](../types/Keyframe.md).
