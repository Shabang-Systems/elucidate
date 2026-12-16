# Editing an Elucidate package

The desktop app currently opens `~/Desktop/test.elucidation` every time. In Finder, choose **Show Package Contents**. In Emacs, open `~/Desktop/test.elucidation/slides.org` directly.

## Start with an outline

Append this to the end of the Org file and save.

```org
* Introduction
** Text
:PROPERTIES:
:ID: 93453219-346c-4a8b-b262-150dbb134087
:END:
The garden in winter
** Circle
* Conclusion
A second look at [[id:93453219-346c-4a8b-b262-150dbb134087]]
```

Follow the `layout` link on a slide or object heading with `C-c C-o` to jump to its UUID in `layout.lisp`. The `:ID:` drawer controls identity. The editor rebuilds links when IDs change. The canvas has no layout entry.

Path knots use relative offsets for control points. An omitted `:incoming` reflects the outgoing `:handle`. A knot with `:straight t` connects to its predecessor with a straight segment.

An Org list becomes one text box. Use `- ` or `1. ` for items, indent nested items, and escape literal markers with a comma (`,- example`). Each box has one list style. The editor writes two spaces per unordered level or three per numbered level. Text typography stores the glyph in `:bullet` and optional horizontal spacing in `:bullet-gap` (pixels). Open path styles store independent `:start-cap` and `:end-cap` values in drawing order.

Each top-level heading names a slide. Each paragraph immediately below the heading becomes a separate box. Use `** Text` subheadings as shown above for multiline boxes. In a text box, prefix a literal heading with a comma, as in `,* Introduction`.

Elucidate assigns missing IDs and creates layout entries. Reload the buffer after IDs appear. In Emacs, Auto Revert mode can do this for you. Repeatedly saving a completely ID-free outline during a session reuses slide and object positions by order. Keep IDs when reordering items or changing slide membership. Both the app and Org importer generate UUID v4 IDs. Existing hyphenated UUIDs keep their spelling and case. Omit the ID drawer for automatic assignment or supply a hyphenated UUID. The heading for unframed objects has its own UUID and an `:ELUCIDATE: canvas` property.

Use `[[id:93453219-346c-4a8b-b262-150dbb134087]]` to display a field's text or a slide's name. Use `[[id:93453219-346c-4a8b-b262-150dbb134087][short label]]` for a fixed label. Expansion stops after one level. Click a text box in Elucidate to edit the source.

Object headings are `Frame`, `Text`, `Circle`, `Rectangle`, `Line`, `Path` and `Sketch`. Only Text has a body. A Frame can contain objects, including other Frames. Indent each level with one additional star.

```org
* Overview
** Frame
*** Text
First column
*** Frame
**** Rectangle
**** Circle
```

Objects outside Frames keep absolute positions on the canvas or positions relative to their slide. Inside a Frame, heading order controls flex layout. Move a whole subtree to reparent it. Delete a subtree to remove its layout entries.

Copy a subtree with its ID drawers to duplicate it. The first occurrence keeps each ID. Later occurrences get fresh IDs and inherit the original layout and style. A copied slide appears to the right of the existing slides. References in copied text still point to the named originals.

## Adjust the layout

Version 2 uses one Common Lisp property list. The app reads it as data without evaluating code. The `:entries` association list maps case-sensitive ID strings to property lists. Slide positions use canvas coordinates. Child coordinates are relative to the slide. Slides currently have fixed dimensions of 1920 × 1080.

Create an object in Org first. Saving adds its entry automatically. If a circle has ID `5c2b310e-bb38-453a-916b-3d9305d47de5`, its entry can look like this.

```lisp
("5c2b310e-bb38-453a-916b-3d9305d47de5" (:x 240 :y 120 :width 320 :height 320
        :style (:fill "#B9314F" :stroke "#0D1821" :stroke-width 0)))
```

A Frame's `:layout` specifies direction, alignment, wrapping, gaps, padding, clipping and corner radius. Each child has `:sizing` with width and height modes (`"fill"`, `"fixed"` or `"hug"`), basis dimensions, weight and margin. Insets run top, right, bottom, left. Fill shares the available space by weight. The app computes child positions and dimensions from these settings when it reads the outline.

Colors use `#RRGGBB` or `#00000000` for transparent. A slide has its own `:background`. For text, `:style` contains the glyph color in `:fill` and the optional box color in `:background`. Text boxes default to transparent. New canvas text boxes use `:auto-size t` to follow the measured text as you type. A manual resize removes this flag and fixes both dimensions. A parent frame controls sizing while the box is in its layout.

Org determines which entries exist. Unused entries are pruned, and a missing entry gets defaults. Reordering entries has no visual effect.

## Saving and recovery

The app saves committed edits, including undo and redo. Text saves after a 350 ms pause or when editing ends. Empty boxes disappear on blur. The watcher checks both files every 250 ms. External changes become undo steps. History lasts until the app closes.

Each file is replaced individually. An interrupted write can leave the pair out of sync. Fix missing references or malformed data in your editor to resume. A change to text and a simultaneous change to paint can merge. If competing saves change the same file during a commit, copy the external changes somewhere safe, restore the previous disk version to let the pending edit save, then reapply the changes. Keep the app open while resolving that conflict.

The supported syntax is the subset above. The app may reformat files when it adds IDs or writes changes. Keep important notes outside generated layout comments.
