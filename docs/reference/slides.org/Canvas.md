# Canvas heading

A top-level heading with `:ELUCIDATE: canvas` holds objects outside any slide. The drawer marks the canvas. A slide named Canvas without this drawer remains an ordinary slide.

```org
* Canvas
:PROPERTIES:
:ELUCIDATE: canvas
:END:
** Rectangle
** Text
Scratch work
```

## Properties

- **Count** is zero or one per deck.
- **Drawer** accepts `:ID:` and `:ELUCIDATE: canvas`.
- **Body and children** use the same object headings as a [Slide](Slide.md).
- **Geometry** uses world units for free children. The canvas itself has no layout entry.
- **Playback** follows slide routes. Canvas artwork has no slide parent and stays outside the slide presentation.
