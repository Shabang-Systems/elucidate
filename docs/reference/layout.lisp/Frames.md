# Frame layout and child sizing

```lisp
(:layout (:direction "row" :justify "spaceBetween" :align "stretch"
          :gap-x 24 :gap-y 16 :padding (32 48 32 48) :clip t :radius 8))
```

A frame defaults to `row`, `start`, `stretch`. Direction also accepts `column`. Justification accepts `start center end spaceBetween spaceAround spaceEvenly`. Alignment accepts `start center end stretch`. Booleans `:wrap` and `:clip` default to false. `:mirror` is a pair of horizontal and vertical booleans. Gaps, padding and radius default to zero. Insets always run top, right, bottom, left.

```lisp
(:sizing (:width "fill" :height "fixed" :basis-width 240 :basis-height 80
          :weight 1 :margin (0 12 0 12)))
```

Each axis uses `fill`, `fixed` or `hug`. Fill shares surplus space by weight. Fixed uses the basis. Hug uses intrinsic dimensions where available. Elucidate omits solved child coordinates. When moving an object out of a frame, supply its new free box.
