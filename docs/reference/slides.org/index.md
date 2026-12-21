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
| Linked or embedded source | [Image](Image.md), [HTML](HTML.md), [SVG](SVG.md), [Math](Math.md) |

Each heading accepts a [property drawer](Drawers.md). At the same level, later objects paint over earlier ones. Add a star to descend into a Frame or introduce artwork beneath a Keyframe. See [identity and ordering](../storage.md#identity-and-ordering).

## Comments and metadata

A line beginning with `#` followed by whitespace or the end of the line is a comment. Indentation is allowed. A hashtag such as `#forecast` stays visible. A comma before the hash, as in `,# Visible`, quotes a literal comment line.

```org
* Results
# Check this figure before presenting.
#+begin_comment
These notes can span lines.
#+end_comment
** Text
The visible result
** COMMENT Alternate caption
This whole subtree is omitted.
```

A heading whose first word is `COMMENT` hides its entire subtree through the next heading of the same or a higher level. You can also wrap complete object headings and their drawers in a comment block. Keep the IDs inside the block or subtree to restore placement and size when you uncomment the objects. Use `* ,COMMENT notes` for a visible slide named “COMMENT notes”.

Metadata lines such as `#+TITLE: Forecast` do not become objects. HTML, SVG and LaTeX source blocks retain their contents. When you open a hand-written outline, comments follow their headings as Elucidate adds IDs. Comment blocks before the first slide stay above the slides. Saving can move a note just below the property drawer. A hidden object stays before the next heading. Notes whose heading has been removed move to the end of the file.
