# Viewport

```lisp
(:x 40 :y 32 :zoom 0.5)
```

`:x` and `:y` are finite screen-space offsets from the canvas origin. `:zoom` is a scale in 0.025–8. All three properties are required. World point (100, 80) maps to (90, 72) in this example. To recover world coordinates, subtract the viewport offset before dividing by zoom.

For a new deck the default camera places one standard slide at 80 percent of the window width, with the zoom clamped to the supported range. The viewport has no effect on the rendered slide during presentation.
