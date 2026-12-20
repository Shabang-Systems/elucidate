# Motion path

Motion displaces an object from straight travel between the source and destination. The path stays attached as endpoints move. For a single quadratic bend, use `:motion (:x 0 :y -160)`. A piecewise cubic uses `:nodes`.

```lisp
(:motion (:nodes (
  (:at 0 :x 0 :y 0 :handle (:x 0 :y -120) :incoming (:x 0 :y 0))
  (:at 1 :x 0 :y 0 :handle (:x 0 :y 0) :incoming (:x 0 :y -120)))))
```

- `:at` runs from 0 to 1 over at least two nodes. Each timed segment must end later than it starts.
- `:move t` starts a new segment without traversing the gap. The landing node must have the same positive `:at` as its predecessor. For example, two nodes at 0.5 with `:move t` on the second make the object jump halfway through linear playback. At exactly 0.5 the object occupies the landing position.
- `:x :y` are displacements in logical units at this time fraction.
- `:handle :incoming` are required X/Y vectors relative to the node, in displacement space.
- `:independent` optionally separates the two tangents.
- `:pace` optionally supplies at least two nondecreasing distance samples beginning at 0 and ending at 1.

For a paced path, **Bend** recalculates waypoint times and distance samples when you release a waypoint or tangent. Distance is measured as a fraction of the slide width on X and slide height on Y. The total duration and easing stay the same. On an unpaced path, existing waypoints keep their times.

For a partial repeat or an automatic reversal, **Bend** shows the full pass. For example, with `:cycles 1.5` the object stops halfway through the second pass, but you can still edit the curve all the way to its destination.

Splitting a repeated motion at a keyframe expands its passes into editable waypoints. Forward restarts use `:move t`. Return passes exchange incoming and outgoing tangents. The last waypoint preserves the stopping point of a partial pass.

A [drawing knot](../types/Knot.md) instead describes geometry in fractions of an object's box. A motion waypoint never edits that geometry.

When group members share a path and their endpoints describe a shared rotation and resize, the group turns around its moving center. The path bends the center's trajectory. A separate `:rotation-timing` controls how fast the group turns. Giving members different paths lets them travel independently.

Width and height can change by different factors. Each member must share the same width factor and the same height factor. Elucidate checks whether resizing the group before turning it lands every member at its recorded position. If that fails, it checks the reverse order. If neither order fits, members follow their individual paths.
