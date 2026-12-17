# Editing an Elucidate package

Choose **New**, **Open**, **Import** or a recent deck on the welcome screen. Each `.elucidation` folder has its own window and undo history. **File → Open** accepts multiple deck folders. To edit the outline, open the deck’s `slides.org` in Emacs. In Finder, use **Show Package Contents** when the folder appears as a package.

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

Text stays in Org. The layout typography can override emphasis for ranges, for example `:runs ((:start 0 :end 4 :bold t))`. Offsets count UTF-16 units and exclude the end. A missing mark inherits the box style.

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

Group objects with Cmd/Ctrl+G or the right-click menu. Double-click to edit inside a group. Escape returns one level and Shift+Cmd/Ctrl+G ungroups. Each member stores its shared group UUIDs in the Org `:GROUPS:` property, separated by spaces from outermost to innermost. Grouping keeps the original positions, stacking order and flex hierarchy.

Copy a subtree with its ID drawers to duplicate it. The first occurrence keeps each ID. Later occurrences get fresh IDs and inherit the original layout and style. A copied slide appears to the right of the existing slides. References in copied text still point to the named originals.

## Adjust the layout

Version 2 uses one Common Lisp property list. The app reads it as data without evaluating code. The `:entries` association list maps case-sensitive ID strings to property lists. Slide positions use canvas coordinates. Child coordinates are relative to the slide. Slides currently have fixed dimensions of 1920 × 1080.

Create an object in Org first. Saving adds its entry automatically. If a circle has ID `5c2b310e-bb38-453a-916b-3d9305d47de5`, its entry can look like this.

```lisp
("5c2b310e-bb38-453a-916b-3d9305d47de5" (:x 240 :y 120 :width 320 :height 320
        :style (:fill "#B9314F" :stroke "#0D1821" :stroke-width 0)))
```

Object entries can include `:rotation` in degrees and `:opacity` from 0 to 1. Their defaults are 0° and full opacity. Position and size are relative to the parent slide for free objects.

A Frame's `:layout` specifies direction, alignment, wrapping, gaps, padding, clipping and corner radius. Each child has `:sizing` with width and height modes (`"fill"`, `"fixed"` or `"hug"`), basis dimensions, weight and margin. Insets run top, right, bottom, left. Fill shares the available space by weight. The app computes child positions and dimensions from these settings when it reads the outline.

Colors use `#RRGGBB` or `#00000000` for transparent. A slide has its own `:background` and optional `:opacity` from 0 to 1. Slide opacity affects the background, leaving objects and editor guides unchanged. For text, `:style` contains the glyph color in `:fill` and the optional box color in `:background`. Text boxes default to transparent. New canvas text boxes use `:auto-size t` to follow the measured text as you type. A manual resize removes this flag and fixes both dimensions. A parent frame controls sizing while the box is in its layout.

Org determines which entries exist. Unused entries are pruned, and a missing entry gets defaults. Reordering entries has no visual effect.

## Sequence animations in Org

The slide itself is keyframe zero. Its ordinary children are present from the start. Each `** Keyframe` heading adds a destination in reading order. A keyframe can introduce text, shapes, or whole Frame subtrees. Those objects keep the same IDs and layout entries throughout the sequence.

```org
* Rotation
** Text
Rotation in two dimensions
** Keyframe: Introduce vector :click:
*** Line
:PROPERTIES:
:ID: 15af51dc-7096-4235-8c59-8d82dd26d549
:END:
** Keyframe: Rotate :auto:
:PROPERTIES:
:ID: 45da0055-e571-423a-bbe0-0d9976acd82f
:DELAY: 0.25
:END:
** Keyframe: Reveal angle :click:
*** Text
90°
```

The default trigger is `:click:`. Use `:auto:` to advance automatically. The optional `:DELAY:` drawer property is measured in seconds before the transition begins. A paragraph under a keyframe becomes a text object just like a paragraph under a slide. Keep presenter notes outside the outline.

Group timelines use the same heading syntax with an `:OWNER:` drawer property containing the group's UUID. The group members still carry their `:GROUPS:` paths. An object whose spatial parent or stacking order prevents placing it directly under its keyframe can specify `:APPEAR:` with the destination UUID in its own drawer. A child of an introduced Frame inherits its parent's visibility.

The editor stores the last viewed keyframe UUID for each timeline in the optional `playheads.json` file. Removing this file resets the view to frame zero. Navigation does not change undo history. A new keyframe stays provisional until its first edit, including a timing change or the introduction of an object.

## Edit transitions in warp.lisp

The first keyframe creates `warp.lisp`. Follow a keyframe's `warp` link in Emacs with `C-c C-o` to find its incoming transition. A newly written Org keyframe starts with a cut. Moving a heading carries its incoming transition with it. The optional transition keyed by a slide or group UUID sets its initial state.

Here is an example entry for the Rotate heading above, inside the version 1 `:transitions` association list.

```lisp
("45da0055-e571-423a-bbe0-0d9976acd82f"
  (:changes (("15af51dc-7096-4235-8c59-8d82dd26d549"
              (:rotation 90 :timing (:duration 0.6 :ease "linear"))))))
```

A motion path stores ordered `:motion (:nodes (...))` entries. Each node has an eased time fraction `:at`, displacement `:x` and `:y` from straight travel, and relative `:incoming` and `:handle` vectors in that same displacement space. Times increase from 0 to 1. Inserting a waypoint subdivides the cubic at its original time.

All links start together after the keyframe trigger and delay. Each destination can override duration and easing in `:timing`. Transition-level duration and easing supply defaults when present. Each change stores absolute destination values. Omitted fields inherit their prior values until a later change overrides them. Use `t` and `nil` for booleans. Inside a change, `null` clears an optional field, `empty-map` is an empty property map, and `()` is an empty list.

A transition's optional `:morphs` list pairs source and destination object UUIDs. For example, use `:mode "move" :unit "word" :matching "content"` with `:from` and `:to` to match words between two text boxes. The optional `:connect` list activates property relationships. `:disconnect` lists relationship UUIDs to release. The top-level `:handles` list stores exposed properties, their positions and their starting keyframes.

Deleting `warp.lisp` removes animation changes, morphs and bindings. The outline still introduces objects in order, with cuts between keyframes. The editor regenerates those default entries when loading the outline.

## Saving and recovery

The app saves committed edits, including undo and redo. Text saves after a 350 ms pause or when editing ends. Empty boxes disappear on blur. The watcher checks the package files every 250 ms. External changes become undo steps. History lasts until the app closes.

Each file is replaced individually. An interrupted write can leave the files out of sync. Fix missing references or malformed data in your editor to resume. A change to text and a simultaneous change to paint can merge. If competing saves change the same file during a commit, copy the external changes somewhere safe, restore the previous disk version to let the pending edit save, then reapply the changes. Keep the app open while resolving that conflict.

The supported syntax is the subset above. The app may reformat files when it adds IDs or writes changes. Keep important notes outside generated layout comments.

## Geometric relationships in constraints.lisp

The first materialized handle or measurement creates this file. Candidate crossings exist only in the editor. Each entry in the version 1 `:constraints` association list pairs a UUID with a definition. Its `:from` identifies the slide, group or keyframe where it begins.

- A `:widget "handle"` has slide-local `:x` and `:y`. Attached handles also store an `:object` UUID and normalized `:u` and `:v` in its unrotated box. These coordinates are independent of Bézier knot indices.
- A `:widget "measure"` refers to handle UUIDs `:a` and `:b`. It records initial midpoint coordinates, `:distance` in slide units and `:angle` in degrees. A locked distance of zero joins two handles.
- Each entry in `:locks` names a `:property` and its inclusive `:from`. Optional `:until` is exclusive. An empty list leaves all fields free.

Later edits use the same UUID under `:changes` in `warp.lisp`. For example, a change of `(:angle 90)` on a locked measurement turns it to 90 degrees. Solved positions are recomputed during playback. They do not add edits to dependent objects.

## Media

Keep original files in the package’s `assets/` directory. An image heading contains an Org link. HTML uses a source block. Math uses an unnumbered LaTeX equation that Org can preview. The Math editor shows only the expression inside the environment.

An imported Office Math object can have an optional `:artwork` entry in `layout.lisp`. Its `:src` points to a local compatibility image in `assets/`. Its position and dimensions are fractions of the equation box and may extend past the edges. The unsigned 32-bit `:stamp` is FNV-1a over UTF-16 code units of the source, a zero separator and the fill string. Editing the formula or fill bypasses a stale preview. Removing the image leaves the Org formula editable.

```org
** Image
[[file:assets/plot.png]]
** HTML
#+begin_src html
<style>h1 {color: #B9314F}</style>
<h1 id="title">The garden</h1>
#+end_src
** Math
\begin{equation*}
\dv{x}{t} = {\color{red} v}
\end{equation*}
```

Importing a PDF creates a group for each page with multiple objects. Each label, path, rectangle or image has its own heading and UUID. The drawer contains a shared `:GROUPS:` path and a `:PDF:` link such as `[[file:assets/chart.pdf]]`. Edit a label’s text directly under its heading. Keep its UUID and PDF link. In `layout.lisp`, that UUID selects the geometry and appearance. `:pdf-page` counts pages from one and `:pdf-index` counts objects on that page from zero. Preserve these numbers when reordering objects. Keyframe edits live in `warp.lisp`.

The editor uses the original PDF to render intact pages and recover embedded fonts. Individual edits use the editable objects, so complex clipping, shading and transparency can change. Editing never rewrites the original PDF. Choosing an embedded font for another text box stores a reference like `pdf:assets/chart.pdf#FaceName` in its typography. Keep that PDF even if you delete its group. A box represents a character missing from a subset.

## Slide connections

In `warp.lisp`, `:start` pins the starting slide UUID and `:ends` lists pinned terminal slide UUIDs. An absent start or empty list of ends lets the player derive that marker independently from the outline and connections. The optional `:slide-links` association list maps a link UUID to `:from` and `:to` slide UUIDs, `:automatic`, `:delay`, and the same transition fields as an ordinary keyframe. Each connection runs from the last pose of its source to the first pose of its destination. Neither pose changes the saved playheads.

## Templates and swatches

Select an object or slide in Design or Animate and press **Tab**. You can also press **Tab** while editing text. Closing Templates returns focus to the textbox. Type to filter compatible templates, hover to preview, and press **Enter** to apply one or save a new name. A text template keeps the target’s words. Slide templates include their objects and text. Applying one gives copied children fresh UUIDs.

The library belongs to the deck. An empty `template.lisp` library has the form `(:swatches () :templates ())`. Use **+** in the color picker to save a swatch and right-click a swatch to delete it.

## Import and round trips

**File → Import** appends all pages as a single undoable edit. PDF pages retain their source links. PDF export copies intact pages directly and renders changed pages.

PowerPoint import writes slide and object headings in `slides.org`, appearance in `layout.lisp`, and timing and object links in `warp.lisp`. A click advances one keyframe. Simultaneous appearances share that keyframe. Blink timing stores a total duration in seconds and a repeat count. Morph links join the outgoing and incoming objects.

When importing a PPTX into an empty deck, keep `assets/<first-slide-uuid>.pptx` and the adjacent JSON index. Exporting without separate builds reuses the original package when unchanged. Compatible text replacements update the corresponding XML runs. Moving, rotating or resizing a shape updates its local DrawingML transform. A label and shape that share one PowerPoint transform must still move together. Solid shape fills, outlines, font changes and inline text emphasis can also be written back. Edited type sizes become explicit in PowerPoint so AutoFit does not shrink them again. For newly imported decks, the JSON index also identifies the source slide and effect nodes. Compatible timing edits preserve native playback, including automatic advance, slide effect duration, keyframe delay and synchronized blink duration and repetition. PowerPoint stores automatic advance on the outgoing slide and transition duration on the incoming slide. Changing the animation structure, unsupported styles or paragraph count can require a flattened export. The source package may include notes and hidden content. Exporting a preserved package retains those parts.

PowerPoint rendering depends on the available fonts and the supported DrawingML shapes and effects. The importer uses Carlito when a requested font is unavailable. Inspect math, formatting, and transitions before presenting.
