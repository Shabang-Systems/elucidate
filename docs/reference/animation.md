# Animation format

A timeline belongs to a slide or group. Each index addresses a destination. At index zero the owner supplies the initial state. At index one the first Keyframe heading supplies the incoming transition.

| Question | Record |
| --- | --- |
| Who owns a timeline and what starts a build? | [Keyframe heading](slides.org/Keyframe.md) |
| Which properties change? | [Transition](warp.lisp/Transitions.md) and [change](warp.lisp/Changes.md) |
| When does each change finish? | [Timing](warp.lisp/Timing.md) |
| What follows a curve? | [Motion](warp.lisp/Motion.md) |
| Which objects transform into one another? | [Morphs](warp.lisp/Morphs.md) |
| What drives another property? | [Connections](warp.lisp/Connections.md) |
| Which geometry stays fixed? | [Constraints](constraints.lisp/index.md) |
| Where does the presenter go next? | [Slide links](warp.lisp/SlideLinks.md) |
| What was the author looking at? | [Playheads](playheads.json/index.md) |

## Inheritance

Start with the base [layout](layout.lisp/index.md). Apply the owner transition, then apply changes in heading order. A field retains its last value until another destination replaces it. Each object introduced later is hidden before its introduction. Use `:show nil` for a departure and `:show t` for a return. Removing a heading deletes the object across the sequence.

A frame’s visibility applies to its descendants. A child without its own change on that step uses the frame’s entrance or exit and its timing. A child that was already hidden stays hidden when the frame returns.

Nested group timelines follow the parent index and hold their final pose when shorter. An entered group can have its own editing playhead. Keyframe timing changes when a transition begins. Each object's timing controls its interpolation. The longest active track, including nested groups, sets the playback interval.

## Slide routes

The default start is the first slide in outline order. With no explicit links, playback proceeds through the outline and the last slide is the default end. With links, the default end follows the longest reachable route, ignoring active loopbacks. Start and end pins override the defaults independently.

A [page number](slides.org/Text.md) starts at one. With links, it is one plus the shortest directed edge distance from the start. A breadth-first traversal assigns the first reachable number. A branch can share a page number with another branch at the same distance. Without links, numbers follow outline order from the start. Unreachable slides have no assigned number.
