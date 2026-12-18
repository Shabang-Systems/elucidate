# notes.org

Optional UTF-8 Org file containing presenter notes. Each [slide reference](Slide.md) starts a new section. Its [body](Body.md) holds one note shared by every keyframe of that slide.

```org
#+TITLE: Speaker notes
* [[id:a85991d3-b427-4868-815c-5b9586d93a0a]]
Pause before revealing the caption.
** Question
Which signal changed first?
```

The first save with notes creates this file beside [slides.org](../slides.org/index.md). A missing file means no notes. The title line above is optional. After clearing the last note, Elucidate keeps the title line. Avoid a zero-byte file, which the editor treats as an incomplete save.

Notes follow the slide UUID across renames and moves. The visible slide artwork and timeline are stored separately. A copied slide carries its note. A slide template leaves the destination’s notes intact.

## Import and export

PPTX import reads the speaker notes body as plain text. It excludes page numbers, dates and footers. When you edit a note, its paragraphs are exported as plain text. Exporting each build separately repeats the slide’s note for every build.

Select **Presenter notes** on the HTML launch screen to show notes below the preview. Notes are embedded in the file, even though the audience window hides them. PDF export omits notes.
