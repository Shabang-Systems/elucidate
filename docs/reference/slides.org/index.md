# slides.org

The outline assigns identity, parentage, painting order and introduction time. Use UTF-8. Leading blank lines and lines starting with `#` form a preamble. A heading starts in column one with stars followed by a space. Unknown object labels turn into text.

## Top level

- [Slide](Slide.md) creates a page and owns a timeline.
- [Canvas](Canvas.md) collects unparented artwork.
- [Keyframe](Keyframe.md) appears under a slide at level two.

## Object headings

| Body | Types |
| --- | --- |
| Text and children | [Text](Text.md), [Frame](Frame.md) |
| Empty | [Circle](Circle.md), [Rectangle](Rectangle.md), [Line](Line.md), [Path](Path.md), [Sketch](Sketch.md) |
| Linked or embedded source | [Image](Image.md), [HTML](HTML.md), [Math](Math.md) |

Each heading accepts a [property drawer](Drawers.md). At the same level, later objects paint over earlier ones. Add a star to descend into a Frame or introduce artwork beneath a Keyframe. See [identity and ordering](../storage.md#identity-and-ordering).
