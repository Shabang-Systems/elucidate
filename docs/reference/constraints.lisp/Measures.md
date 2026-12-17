# Measurements

`:a` and `:b` identify two [handles](Handles.md). X and Y give their initial midpoint. `:distance` uses slide units. `:angle` is measured from A toward B in degrees, with positive Y downward. A vector pointing upward has angle −90°.

```lisp
(:widget "measure" :from "96607d5f-9e69-4cc3-ab2a-75547c789c24"
 :a "66d88a09-e365-4a2e-a083-b97efe4bdcc1"
 :b "b5e1ef19-e84e-409f-aeb1-bf485a686ee4"
 :x 1320 :y 233.5 :distance 153 :angle -90
 :locks ((:property "distance" :from "96607d5f-9e69-4cc3-ab2a-75547c789c24")))
```

[Lock](Locks.md) distance to keep length constant or angle to keep orientation constant. [Connect](../warp.lisp/Connections.md) two distances with factor −1 and an offset equal to their total to model a fixed rope.
