# Appear and disappear effects

Choose a visibility destination with `:show`. Set `:appear` for an entrance or `:disappear` for an exit. Supply [timing](Timing.md) for a visible animation.

```lisp
(:show t :appear "flyLeft" :timing (:duration 0.5 :ease "ease-out"))
```

Effect strings are case-sensitive. The editor exposes these values.

| Family | Values |
| --- | --- |
| typewriter | `typewriter` |
| fade | `fade` |
| draw | `draw` |
| scale | `scale` |
| wipe | `wipe` `wipeRight` `wipeTop` `wipeBottom` |
| dissolve | `dissolve` |
| plus | `plusIn` `plusOut` |
| random | `randomBarsHorizontal` `randomBarsVertical` |
| wedge | `wedge` |
| strips | `stripsUpRight` `stripsUpLeft` `stripsDownLeft` `stripsDownRight` |
| wheel | `wheel1` `wheel2` `wheel3` `wheel4` `wheel8` |
| blinds | `blindsHorizontal` `blindsVertical` |
| zoom | `zoomFade` `zoomLarge` `zoomSmaller` `zoomLarger` `zoomCenter` `zoomBottom` |
| crawl | `crawlTop` `crawlRight` `crawlBottom` `crawlLeft` |
| peek | `peekTop` `peekRight` `peekBottom` `peekLeft` |
| stretch | `stretchTop` `stretchRight` `stretchBottom` `stretchLeft` `stretchHorizontal` `stretchVertical` |
| swivel | `swivelHorizontal` `swivelVertical` |
| spiral | `spiral` |
| fly | `flyTop` `flyRight` `flyBottom` `flyLeft` `flyTopLeft` `flyTopRight` `flyBottomLeft` `flyBottomRight` |
| checker | `checkerAcross` `checkerDown` |
| split | `splitVerticalIn` `splitVerticalOut` `splitHorizontalIn` `splitHorizontalOut` |
| box | `boxIn` `boxOut` |
| circle | `circleIn` `circleOut` |
| diamond | `diamondIn` `diamondOut` |
| instant | `instant` |
