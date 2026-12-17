# Slide heading

`* Title` starts a slide in `slides.org`. The name is free text. The first slide is the default start. A new slide has an initial pose at index zero even without a Keyframe heading.

```org
* Light
:PROPERTIES:
:ID: a85991d3-b427-4868-815c-5b9586d93a0a
:END:
** Circle
** Keyframe: Caption :click:
*** Text
Blue
```

## Properties

- **Drawer** accepts `:ID:`. Omit it to let Elucidate assign a UUID. A slide cannot belong to a group, use `:APPEAR:` or carry a PDF drawer link.
- **Body** accepts paragraphs and lists, which become text boxes.
- **Children** can be [objects](../storage.md#org-headings) and [Keyframes](Keyframe.md).
- **Layout** accepts `:x :y :width :height :background :gradient :opacity`. Coordinates are world units. Default size is 1920 × 1080. Each dimension ranges from 1 to 100000.
- **Animation** changes `:background :gradient :opacity`. Slide position belongs to the design canvas. Use [slide routes](../animation.md#slide-routes) for playback order.

```lisp
("a85991d3-b427-4868-815c-5b9586d93a0a"
 (:x 0 :y 0 :width 1920 :height 1080 :background "#F1FFFA" :opacity 1))
```
