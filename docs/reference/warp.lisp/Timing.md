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
| `:ramp-range` | Portion of the Smooth curve to use. Two fractions with 0 ≤ start < end ≤ 1. Defaults to `(0 1)`. |
| `:auto-reverse` | Boolean. Each complete cycle returns to the initial value. On a frame with `:show t`, the entrance reveals children according to their own visibility at that keyframe, then returns the frame to its starting state. |
| `:cycles` | Positive cycle count. A fraction stops partway through the final cycle. For example, `:cycles 1.75` with linear easing and auto-reverse stops halfway back on the second pass. Later moves start there. For a whole-object fade, the visible fraction multiplies the object’s opacity. A halfway fade of an 80% opaque object leaves it visible at 40%. Other whole-object effects keep their sampled appearance until a later visibility change. For example, a wipe with half its travel remaining moves with the object. The mask is calculated from the effect and clock each time the deck opens. |
| `:spin` | Boolean. Preserves the signed turn, including full revolutions. For a group, give each member its destination center and angle around the same pivot. The center follows the arc on the rotation clock. Translation and scaling follow the main clock. |
| `:blinks` | Blink count from 0 to 1000 |
| `:hue` | Signed hue rotation from −360° to 360°. Positive angles turn clockwise. Negative angles turn counterclockwise. |
| `:text-steps` | [Formatting steps](#formatting-steps) for text visibility, paragraph visibility or typography runs |
| `:rgb` | Boolean RGB interpolation flag |
| `:temporary-opacity` | Transient opacity in 0–1 |
| `:absolute-opacity` | With `t`, use the temporary value directly. Omit to multiply it by the starting opacity. |
| `:flash` | Flash direction, `in` or `out` |

The explicit track overrides transition defaults. With neither set, a change affecting only visibility, opacity or paragraphs defaults to a cut unless the destination participates in a morph. Movement defaults to ease. The interval ends at the largest active offset plus that track's duration. A cut has zero duration. Shorter tracks hold their endpoints.

## Smooth curve range

`:ramp` controls the speed of a full pass. `:ramp-range` selects an interval of that pass and fits it to the link’s full duration and distance. The first number is the start time on the curve and the second is the end time. Both are fractions of the full pass.

```lisp
(:timing (:ease "smooth" :ramp (0.5 0.5) :ramp-range (0.5 1) :duration 0.6))
```

This link uses only the slowing half of a symmetric curve. It reaches the destination in 0.6 seconds. Given the original curve’s progress function `F`, range `(a b)` and elapsed fraction `t`, progress is `(F(a + (b − a)t) − F(a)) / (F(b) − F(a))`. An automatic return traces the same section backwards. Other easing types ignore the range.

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

## Successive text styles

Use one keyframe per change of style. For example, make a word bold on click, then italic 0.2 seconds later. Set the first link to **Cut**. On a second keyframe, keep bold and add italic to the same [text run](../types/TextRun.md). Set that link to **Cut** and the incoming interval to **Automatic** with a delay of 0.2 seconds.

Changes that happen together belong on the same keyframe. Automatic delays begin when the preceding build ends.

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
| `:fade-range` | Optional pair of increasing numbers from 0 to 1. Selects part of a word or character fade for a text box, selected paragraphs or a span of letters. Defaults to `(0 1)`. |

For a reveal, use the same clock with `:show t` and `:appear "fade"`. An exit uses `:show nil` and `:disappear "fade"`. When changing individual paragraphs, supply `:paragraphs` and use offsets relative to the full text, including preceding rows and newlines. Newlines count toward offsets but take no time in a character fade. Unchanged rows stay in place. A bullet moves with its first unit.

To split a one-second linear fade at 0.4 seconds, use `:fade-range (0 0.4)` on the first link and `:fade-range (0.4 1)` on the next. Set their durations to 0.4 and 0.6 seconds. Keep the same offsets, interval and order on both links. Repeat the destination `:show` value or the destination `:paragraphs` list on both. A formatting change between them preserves the partly visible letters. The range measures progress after easing. For an exit, 0 starts fully visible and 1 finishes hidden.

For a four-letter entrance, this example plays twice and stops halfway through the third pass. The letters hold at 100%, 75%, 25% and 0% of their original opacity.

```lisp
(:show t :appear "fade"
 :timing (:ease "linear" :duration 2.5 :cycles 2.5
          :text-steps (:unit "character" :offsets (0 1 2 3 4) :interval 0.2)))
```

For a partial line, keep the text in place and change the fill of a span in `:style :typography :runs` between transparent and visible ink. Omit `:show` and `:paragraphs`. Set `:appear` for letters becoming visible or `:disappear` for letters becoming transparent. For example, a span changing from `#3E7CB100` to `#3E7CB1` with `:appear "flyRight"` enters from the right. Adjacent letters travel together across color changes. Use `:text-steps` to separate their start times.

When a color includes an alpha byte, both RGB and Oklab blend the opacity and weight each color by its opacity. Fading from transparent red to solid blue produces translucent blue at the midpoint.

With `:rgb t`, inline fill and stroke colors blend over the time left after the last unit starts. Each unit gets the same duration. For example, with three words, a two-second linear link and `:interval 0.25`, the words start at 0, 0.5 and 1 second. Each takes one second to reach its target color. At maximum spacing the colors switch instantly. The intermediate splits do not change the stored run list.

For an inline fade with `:rgb t`, store each letter’s fill and stroke opacity at each keyframe. The player uses `:fade-range` to find the part of each letter’s fade that falls between those keyframes.

For example, let B and C each fade in over 0.4 seconds. Start C 0.2 seconds after B. The full fade lasts 0.6 seconds. At a cut 0.2 seconds in, B has half its final opacity and C is still transparent. The next link starts at one third of the full fade.

Use the complete destination run list, including unchanged formatting. The player uses the stored boundaries, so update them when rewriting the text. Omit `:text-steps` for a simultaneous switch.
