# warp.lisp

Version 1 records transitions by destination UUID. The [outline](../slides.org/index.md) defines ordering. A missing file leaves the headings and introductions in place.

```lisp
(:version 1 :transitions ())
```

| Top-level field | Value |
| --- | --- |
| `:version` | Required integer 1 |
| [`:transitions`](Transitions.md) | Required list of keyframe or owner UUID and transition pairs |
| [`:slide-links`](SlideLinks.md) | Optional list of route UUID and slide-link pairs |
| `:start` | Optional pinned starting slide UUID |
| `:ends` | Optional list of terminal slide UUIDs |
| `:end-delays` | Pairs of terminal slide UUID and nonnegative delay in seconds |
| [`:handles`](Connections.md#property-pins) | Optional list of exposed property controls |

Transition fields include [changes](Changes.md), [timing](Timing.md), [motion](Motion.md), [morphs](Morphs.md) and [connections](Connections.md). [Constraints](../constraints.lisp/index.md) supply the initial geometry of handles and measurements.
