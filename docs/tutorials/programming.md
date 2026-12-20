# Edit a deck programmatically

A **deck** is a presentation you can edit. Inside each `.elucidation` file are plain text files. Change three of them to make a circle move when you click.

## Open the files

![New on the home screen](../assets/controls/welcome.png){ width="494" }

1. Click **New**.
2. Type a name and click **Save**.
3. Find the saved presentation on your computer.

| System | Open the presentation’s files |
| --- | --- |
| Mac | Right-click the presentation and choose **Show Package Contents**. |
| Windows | Open the presentation as a folder. |

Open `slides.org` in a plain text editor.

Keep Elucidate open beside your text editor. Each time you save, check the slide in Elucidate. If your editor reports a change on disk, reload the file before continuing.

## Write a slide

**Org** is a text format that uses stars for headings. One star starts a slide. A paragraph below it adds text to the slide.

1. Keep the comments starting with `# `.
2. Replace the rest of `slides.org` with these lines.
3. Save the file.

```org
* Race
On your marks
```

**Race** appears above the slide. Your audience sees **On your marks**.

## Add a circle

Two stars put an object inside the slide. An **ID** is a unique label that lets other files find the same object.

1. Add a blank line at the end of `slides.org`.
2. Paste these lines and save.

```org
** Circle
:PROPERTIES:
:ID: 20000000-0000-4000-8000-000000000002
:END:
```

Keep the ID ending in `0002`. Elucidate may add IDs to the other headings. Leave those in place.

## Position the circle

1. Open `layout.lisp` beside `slides.org`.
2. Find the circle’s ID under `:entries`.

If it’s missing, drag the circle slightly in Elucidate. Reload `layout.lisp`.

The **Lisp** files use parentheses to group related values. An entry pairs an ID with a list of properties. Each property starts with a colon and has a value, like `:x 180`.

1. Replace the circle’s entire entry with this one.
2. Save `layout.lisp`.

```lisp
("20000000-0000-4000-8000-000000000002"
  (:x 180 :y 440 :width 200 :height 200
   :style (:fill "#3E7CB1" :stroke "#0D1821" :stroke-width 0)))
```

You should see a blue circle near the left edge. Its box starts 180 units from the left and 440 from the top. It measures 200 units each way. The color is in quotes because it’s text.

## Add a click

A **keyframe** marks a moment in the animation. The drawing you made is keyframe **0**. Add keyframe **1** for the finish.

1. Return to `slides.org`.
2. Append these lines below the circle and save.

```org
** Keyframe: Finish :click:
:PROPERTIES:
:ID: 30000000-0000-4000-8000-000000000003
:END:
```

The tag `:click:` waits for you to advance. The circle stays still until you specify what changes.

## Tell the circle where to go

1. Open `warp.lisp`. Create it beside `slides.org` if missing.
2. Replace its contents with the following text.
3. Save the file.

```lisp
(:version 1
 :transitions (
   ("30000000-0000-4000-8000-000000000003"
     (:changes (
       ("20000000-0000-4000-8000-000000000002"
         (:x 1540 :timing (:duration 1.2 :ease "linear"))))))))
```

The first ID identifies **Finish**. The second identifies the circle. Only `:x` changes. The circle travels to 1540 at constant speed in 1.2 seconds.

## Play the result

![Keyframe 0 selected with the play triangle on the left](../assets/controls/signal-timeline.png){ width="212" }

1. Point at the slide in Elucidate.
2. Press <kbd>Shift</kbd>+<kbd>Tab</kbd> for **Animate**.
3. Choose **0**.
4. Click the play triangle.

The circle should cross the slide.

## Change the finish from a program

Try one small edit with Python 3. This example works on the single movement above.

1. Close the presentation in Elucidate.
2. Open a terminal in the folder containing `warp.lisp`.
3. Enter `python3` on Mac or `py` on Windows.
4. Paste these lines into Python.

```python
from pathlib import Path

path = Path("warp.lisp")
motion = path.read_text(encoding="utf-8")
start = 180
finish = 1540
halfway = (start + finish) // 2
updated = motion.replace(f":x {finish}", f":x {halfway}", 1)
path.write_text(updated, encoding="utf-8")
```

1. Reopen the presentation in Elucidate.
2. Play from **0** again.

The circle should stop halfway across at **860**. Its starting point and duration stay the same.

In a larger deck, use a Lisp parser to find the keyframe and object by ID. Several objects can share an X position.

## Find the other files

Elucidate adds files as you use features.

| File | What it stores |
| --- | --- |
| [notes.org](../reference/notes.org/index.md) | Speaking notes under each slide’s ID |
| [playheads.json](../reference/playheads.json/index.md) | The last keyframe you viewed on each slide |
| [template.lisp](../reference/template.lisp/index.md) | Saved designs, defaults and colors |
| [constraints.lisp](../reference/constraints.lisp/index.md) | Handles, measurements and locks |
| [assets/](../reference/assets/index.md) | Pictures, fonts and imported documents |

See the [deck format](../reference/storage.md) for every file and its properties.
