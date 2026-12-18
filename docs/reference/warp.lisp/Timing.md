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
| `:auto-reverse` | Boolean. Returns to the initial value. |
| `:cycles` | Positive integer cycle count |
| `:spin` | Boolean. Preserves the signed turn, including full revolutions. For a group, give each member its destination center and angle around the same pivot. The center follows the arc on the rotation clock. Translation and scaling follow the main clock. |
| `:blinks` | Blink count from 0 to 1000 |
| `:hue` | Hue shift in degrees from −360 to 360 |
| `:rgb` | Boolean RGB interpolation flag |
| `:temporary-opacity` | Transient opacity in 0–1 |
| `:flash` | Flash direction, `in` or `out` |

The explicit track overrides transition defaults. With neither set, a change affecting only visibility, opacity or paragraphs defaults to a cut unless the destination participates in a morph. Movement defaults to ease. The interval ends at the largest active offset plus that track's duration. A cut has zero duration. Shorter tracks hold their endpoints.
