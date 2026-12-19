# Link timing

Timing lives inside a [change](Changes.md). Every explicit `:timing` needs `:ease`. The optional `:rotation-timing` uses the same fields for rotation. The owning Keyframe supplies the trigger and delay.

```lisp
(:timing (:ease "bezier" :curve (0.42 0 0.58 1) :duration 0.8))
```

| Field | Domain and use |
| --- | --- |
| `:ease` | `cut linear ease ease-in ease-out smooth spring bezier glide quadratic` |
| `:curve` | Four cubic Bézier controls in X₁ Y₁ X₂ Y₂ order, normalized time and progress |
| `:duration` | Seconds from 0 to 86400. Inherits the transition duration. |
| `:offset` | Track start offset in seconds from 0 to 86400. Default 0. |
| `:ramp` | Acceleration and deceleration fractions, both nonnegative with sum at most 1 |
| `:auto-reverse` | Boolean. Each complete cycle returns to the initial value. On a frame with `:show t`, the entrance reveals children according to their own visibility at that keyframe, then returns the frame to its starting state. |
| `:cycles` | Positive cycle count. A fraction stops partway through the final cycle. For example, `:cycles 1.75` with linear easing and auto-reverse stops halfway back on the second pass. Later moves start there. For a whole-object fade, the visible fraction multiplies the object’s opacity. A halfway fade of an 80% opaque object leaves it visible at 40%. Other whole-object effects keep their sampled appearance until a later visibility change. For example, a wipe with half its travel remaining moves with the object. The mask is calculated from the effect and clock each time the deck opens. |
| `:spin` | Boolean. Preserves the signed turn, including full revolutions. For a group, give each member its destination center and angle around the same pivot. The center follows the arc on the rotation clock. Translation and scaling follow the main clock. |
| `:blinks` | Blink count from 0 to 1000 |
| `:hue` | Signed hue rotation from −360° to 360°. Positive angles turn clockwise. Negative angles turn counterclockwise. |
| `:run-holds` | [Timed styles](#timed-styles) for successive sets of text runs on one link |
| `:text-steps` | [Formatting steps](#formatting-steps) for text visibility, paragraph visibility or typography runs |
| `:rgb` | Boolean RGB interpolation flag |
| `:temporary-opacity` | Transient opacity in 0–1 |
| `:absolute-opacity` | With `t`, use the temporary value directly. Omit to multiply it by the starting opacity. |
| `:flash` | Flash direction, `in` or `out` |

The explicit track overrides transition defaults. With neither set, a change affecting only visibility, opacity or paragraphs defaults to a cut unless the destination participates in a morph. Movement defaults to ease. The interval ends at the largest active offset plus that track's duration. A cut has zero duration. Shorter tracks hold their endpoints.

## Glide

Glide starts and ends at rest. It covers about half the distance in the first third of the duration, then eases into the destination. For a forward pass, let `t` be the elapsed fraction of the duration from 0 to 1.

```text
travel    = t² × (9.88 + 1.983t − 0.14t²)
remaining = (1 − t)² × (1 + 4.232t + 1.986t²)
progress  = travel / (travel + remaining)
```

## Separate emphasis timing

Put one of `:hue`, `:temporary-opacity` or `:blinks` in `:timing` to share the object's timing. To give the marker its own interval, move the effect into `:emphasis-timing` with its own easing, duration and optional offset, curve, ramp, cycles or reversal. Both intervals use the same keyframe trigger. A blink hides the object for the first half of each blink cycle. At the end of the marker, the object resumes its normal visibility even if the blink reverses and movement continues. The longer interval determines when the next automatic keyframe can begin.

```lisp
(:x 500
 :timing (:ease "linear" :duration 1)
 :emphasis-timing (:ease "linear" :offset 0.2 :duration 0.4 :temporary-opacity 0.5))
```

The object moves to X = 500 over one second. At 0.2 seconds it switches to half its starting opacity. At 0.6 seconds it restores the original opacity. Repeats, reversals and spring overshoot leave this hold uninterrupted.

## Inline measurements

When the wording stays the same, the link eases each [text run’s](../layout.lisp/Typography.md) letter spacing, font size and stroke width. Each end of the interval inherits missing values from its own text box. A word can return to the box settings by removing its override in the destination run list. Overlapping ranges use their original UTF-16 offsets.

For example, if the box spacing is 2, a linear link to the following change gives the first four letters a spacing of 4 halfway through and 6 at the end.

```lisp
(:style (:typography (:runs ((:start 0 :end 4 :letter-spacing 6))))
 :timing (:ease "linear" :duration 1))
```

Timed holds, formatting steps and RGB effects use their own run timing. A change to the wording uses the text transition.

## Timed styles

To make **Go** bold, then italic too, then leave it underlined, use one change on the text box.

```lisp
(:style (:typography (:runs ((:start 0 :end 2 :underline t))))
 :timing (:ease "linear" :duration 0.8
          :run-holds ((:until 0.25 :runs ((:start 0 :end 2 :bold t)))
                      (:until 1 :runs ((:start 0 :end 2 :bold t :italic t))))))
```

Each hold supplies the complete list of [text runs](../types/TextRun.md) until the link reaches that fraction of eased progress. The first hold starts when the link starts. Here the second starts at 0.2 seconds. At 0.8 seconds the destination runs take over. Use strictly increasing fractions above zero ending at 1. Choose either `:run-holds` or `:text-steps` on a link.

A run can use a document font just for part of an animation. Keep the source font or PDF in `assets/` even if neither keyframe uses it. Copying the animation to another deck carries the file with it. HTML export embeds the font for offline playback.

In Animate, open the link and look for **Format → Timed styles**. Adjust **Switch** percentages for the intermediate changes. **Duration** sets the end of the last hold. Choosing **Together**, **Character** or **Word** replaces the custom timing.

## Formatting steps

A link can switch the formatting of successive characters or words without adding extra clicks. For example, to underline **Go now** one word at a time, use this change on a text object containing those six characters.

```lisp
(:style (:typography (:runs ((:start 0 :end 6 :underline t))))
 :timing (:ease "linear" :duration 0.8
          :text-steps (:unit "word" :offsets (0 3 6) :interval 0.5)))
```

**Go** changes as the link starts. **now** changes at 0.4 seconds. Set `:backwards t` to switch **now** first. With easing, the second switch happens when eased progress reaches 50%.

| [Text Steps](../types/TextSteps.md) | Meaning |
| --- | --- |
| `:unit` | `"character"` for grapheme clusters or `"word"` for whitespace-separated words |
| `:offsets` | Increasing nonnegative UTF-16 indices for the start of each unit and the exclusive end of the last one. Include at least two units and keep each grapheme intact. |
| `:interval` | Positive fraction of link progress between switches. For N units, the maximum is 1 / (N − 1). |
| `:backwards` | Optional Boolean. Defaults to `nil`. |

For a reveal, use the same clock with `:show t` and `:appear "fade"`. An exit uses `:show nil` and `:disappear "fade"`. When changing individual paragraphs, supply `:paragraphs` and use offsets relative to the full text, including preceding rows and newlines. Unchanged rows stay in place. A bullet moves with its first unit.

For a partial line, keep the text in place and change the fill of a span in `:style :typography :runs` between transparent and visible ink. Omit `:show` and `:paragraphs`. Set `:appear` for letters becoming visible or `:disappear` for letters becoming transparent. For example, a span changing from `#3E7CB100` to `#3E7CB1` with `:appear "flyRight"` enters from the right. Adjacent letters travel together across color changes. Use `:text-steps` to separate their start times.

When a color includes an alpha byte, both RGB and Oklab blend the opacity and weight each color by its opacity. Fading from transparent red to solid blue produces translucent blue at the midpoint.

With `:rgb t`, inline fill and stroke colors blend over the time left after the last unit starts. Each unit gets the same duration. For example, with three words, a two-second linear link and `:interval 0.25`, the words start at 0, 0.5 and 1 second. Each takes one second to reach its target color. At maximum spacing the colors switch instantly. The intermediate splits do not change the stored run list.

Use the complete destination run list, including unchanged formatting. The player uses the stored boundaries, so update them when rewriting the text. Omit `:text-steps` for a simultaneous switch.
