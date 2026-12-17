# Slide reference

A top-level heading in [notes.org](index.md) contains a single Org ID link to a [slide](../slides.org/Slide.md). Copy the hyphenated UUID from the slide’s `:ID:` property in `slides.org`.

```org
* [[id:a85991d3-b427-4868-815c-5b9586d93a0a]]
Start the timer.
```

Use one section per slide with notes. Omit slides without notes. The same slide ID may appear only once. Unknown IDs, repeated headings for one slide, and links to objects or keyframes cause a load error.

The editor writes sections in slide order. The link determines ownership even if the order changes. When removing a slide by hand from a closed deck, remove its notes section too.
