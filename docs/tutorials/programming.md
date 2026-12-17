# Edit a deck by hand

Open a blank deck in Elucidate and save it as **Signal.elucidation**. We’ll give it a blue dot, move the dot on a click, and add a caption when it arrives. Keep a text editor beside the canvas. You can do the whole lesson with those two windows.

On a Mac, find the deck in Finder and choose **Show Package Contents**. On other platforms, open the deck as a directory. Open `slides.org` first.

## Write what the audience will see

The lines starting with `# ` at the top of [slides.org](../reference/slides.org/index.md) are notes for the author. Leave them there. In this new deck, replace anything below the notes with these two lines.

```org
* Send
Signal sent
```

Save. Look just above the slide. **Send** is its name. Look inside the slide. **Signal sent** is a text box.

The star starts a heading in Org, the outline format Elucidate reads. One star makes a slide. The plain paragraph beneath it belongs to that slide. Try changing **sent** to **ready**. Only the words on the slide should change.

Reload the file in your editor if it reports a change on disk. You may now see a block like this under the heading.

```org
:PROPERTIES:
:ID: 10000000-0000-4000-8000-000000000001
:END:
```

Org calls this a property drawer. Elucidate wrote a unique identifier into yours. Yours will be different. Keep it. If you rename **Send** to **Dispatch**, the slide keeps its identity and everything pointing to it still works.

## Give the dot an address

At the very end of the file, leave a blank line and add the following heading. Use this exact ID so the rest of the examples work as written.

```org
** Circle
:PROPERTIES:
:ID: 20000000-0000-4000-8000-000000000002
:END:
```

Save. There should now be a [circle](../reference/slides.org/Circle.md) on the same slide. Two stars put it one level below the slide. The heading tells Elucidate which object to draw. Where did its size come from?

Open [layout.lisp](../reference/layout.lisp/index.md) and search for the ID ending in `0002`. If the entry is missing, move the dot a little in Design, release it, and reload the file. Moving it gives the editor a position to record.

## Read a pair of parentheses

Start with one property, `:x 180`. The colon marks a key. The number next to it is the value. Put several of these pairs in parentheses and you have a property list.

```lisp
(:x 180 :y 440 :width 200 :height 200)
```

Read this as “the left edge is 180 units from the left of the slide, and the top edge is 440 units down.” The box is 200 units across and 200 high. Its center is at (280, 540), halfway down a 1080-unit slide.

Which object gets that box? Put the ID and the property list inside another pair of parentheses. In `:entries`, replace the **whole pair for the circle** with the one below. Keep the surrounding entries and the parentheses that enclose them.

```lisp
("20000000-0000-4000-8000-000000000002"
  (:x 180 :y 440 :width 200 :height 200
   :style (:fill "#3E7CB1" :stroke "#0D1821" :stroke-width 0)))
```

Save. The dot should be blue and near the left edge. The color is in quotes because it’s a string. The stroke width is a number. The value of `:style` is itself a property list. The reader treats the whole file as data. It never runs Lisp code.

Find `:viewport` near the top. Pan in Design, release, and reload. The camera coordinates change. The dot’s `:x` stays at 180. Now move the slide itself. Its layout entry changes, and the dot still sits 180 units inside it. Those are three different places you can change X.

## Decide when the dot moves

Return to the end of `slides.org`. Add a sibling of Circle.

```org
** Keyframe: Across :click:
:PROPERTIES:
:ID: 30000000-0000-4000-8000-000000000003
:END:
```

The slide already describes the first pose, numbered **0**. This [keyframe](../reference/slides.org/Keyframe.md) names pose **1**. The tag means the presenter advances to it with a click. Save the outline. Leave the timeline alone until you’ve given this keyframe an edit, since the editor discards empty steps when you leave them.

Open [warp.lisp](../reference/warp.lisp/index.md). Create it next to the outline if necessary. For this first transition, the following is the **entire file**.

```lisp
(:version 1
 :transitions (
   ("30000000-0000-4000-8000-000000000003"
     (:changes (
       ("20000000-0000-4000-8000-000000000002"
         (:x 1540 :timing (:duration 1.2 :ease "linear"))))))))
```

Read from the outside in.

1. **When?** The first ID ends in `0003`. It belongs to Across, the destination.
2. **What?** Inside `:changes`, the ID ending in `0002` belongs to Circle.
3. **Which property?** Only X changes. The dot keeps its color, size and Y.
4. **How?** The dot moves at constant speed for 1.2 seconds.

Save. Point at the slide and press <kbd>Shift</kbd> + <kbd>Tab</kbd>. Select **0** in the lower right. The small mark above **1** means Across waits for a click.

![Timeline with pose zero selected and the Play triangle on the left](../assets/controls/signal-timeline.png){ width="212" }

Press the triangle at the left of the timeline. At 0.6 seconds the left edge should be at 860, halfway between 180 and 1540. Try changing just `1540` to `860`. The dot now finishes halfway across in the same time. Restore `1540` before continuing.

## Let a caption arrive on its own

Append these lines to the outline.

```org
** Keyframe: Received :auto:
:PROPERTIES:
:DELAY: 0.25
:END:
*** Text
Received
```

Save and play from **0**. After the movement finishes, there’s a quarter-second pause. Then the caption appears. If it overlaps the heading, move it below the dot in Design at pose **2**.

Notice the third star. The caption belongs to Received, so it first exists at that step. The circle still exists because it belongs to the slide. Nothing in Received overrides its X, so it stays on the right. You can check all three statements by stepping backward.

## See what the editor remembers

Stop at **1**, return to Design, and look in [playheads.json](../reference/playheads.json/index.md). JSON uses braces around an object and a colon between a quoted key and its value. You’ll find a pair like this, with your own slide ID on the left.

```json
{
  "10000000-0000-4000-8000-000000000001": "30000000-0000-4000-8000-000000000003"
}
```

The right side is Across. Reopen the deck and check which square above the slide is filled. This record remembers where you were working. Return to **0** to see the original pose again.

## Save the blue for later

In Design, select the circle. Open Fill and use the add button in the swatches area. Open [template.lisp](../reference/template.lisp/index.md). If this was your first swatch and you haven’t made any templates, the data should look like this.

```lisp
(:swatches ("#3E7CB1") :templates ())
```

The empty parentheses mean the template list has zero entries. With the circle selected, press <kbd>Tab</kbd>, type **Signal dot**, and create a template. Reload the file and find that name. Read the adjacent `:kind` and `:root`. The first says which kind of selection can use it. The second identifies the saved object inside the template. Find the root ID again under `:objects` to see the saved style.

## Keep the dot on a horizontal track

Return to Animate at **0**. Use Handle to place a handle at the center of the dot. Select it and lock Y. Open [constraints.lisp](../reference/constraints.lisp/index.md) and find the circle ID. Look for these properties inside the handle’s definition.

```lisp
:widget "handle"
:object "20000000-0000-4000-8000-000000000002"
:u 0.5 :v 0.5
```

The two fractions mean halfway across and halfway down the box. The handle has its own ID. Its `:from` tells you where it starts to exist. Inside `:locks`, find the entry for `"y"`. Its own `:from` says when the lock begins. An optional `:until` ends a lock.

Try moving the handle diagonally. Watch which coordinate changes. Unlock Y and try the same drag. For a mechanism with two attachments and a fixed distance, continue with [simulations](../how-to/simulations.md).

## Follow a picture back to its bytes

Return to Design and drop a PNG onto the slide. Search the outline for [Image](../reference/slides.org/Image.md). Its body contains a relative link like this one.

```org
[[file:assets/feaeaf90-ccef-4cda-99f1-94a064645b00.png]]
```

Follow your link into [assets/](../reference/assets/index.md). The PNG holds the pixels. The heading’s ID leads to its displayed size in the layout. Resize the picture and compare the two again. The original PNG keeps its resolution. Copy the whole package when moving the deck to another computer.

## Make the same edit from a program

Suppose a program needs to shorten the journey. Give it the same task you did by hand. Find Across in the outline, read its ID, then look inside that transition for the circle’s ID. Set the destination X to 860. Leave the initial X at 180.

A program can check its work by reading the saved data back. With the original linear timing, the left edge should pass 520 at 0.6 seconds and reach 860 at 1.2 seconds. Run it again. There should still be one Circle and one Across. If the second run added another circle, the program created a new identity when it meant to update the first one.

For multi-file edits, work in a closed copy. Use the [file reference](../reference/storage.md) to check the fields you plan to change. Preserve unrelated entries, write any assets before referring to them, and reopen the copy to check the result.
