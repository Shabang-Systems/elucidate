# HTML + CSS

![HTML + CSS highlighted in the tool menu](../../assets/controls/html.png){ width="166" }

Design · <kbd>E</kbd>

## Place a responsive HTML object

Source and preview share a dialog. **Import** loads a local file and **OK** applies the source as a responsive object. Double-click to reopen it. Use self-contained markup and styles. Scripts and external resources are blocked.

## Behavior

Use the split source and preview panes to test the object at its own dimensions. Relative units adapt when you resize the box. To transform one HTML object into another, use [Connect](connect.md) in Animate.

## Recording and PDF export

The HTML object has its own viewport. Styles on `html` and `body` carry through to MP4 recordings and PDF pages. For example, this centers a square in the object and gives it a dark background. Change `left` from `-25%` to `25%` on the next keyframe to move the square across the middle.

```html
<style>
  html { --paper: #203040 }
  body { background: var(--paper); display: grid; place-items: center }
  body > main:first-child {
    width: 100px;
    height: 100px;
    background: #00ff00;
    position: relative;
    left: -25%;
  }
</style>
<main></main>
```

[All editor tools](../editor.md#design-tools) · [Playback](../playback.md) · [Shortcuts](../shortcuts.md)
