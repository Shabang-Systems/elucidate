# Geometric handles

A free handle holds a slide-local point. To attach it to an object, supply all of `:object :u :v`. The normalized attachment is measured in the unrotated box. For example, (0, 0) is the top-left corner and (0.5, 0.5) is the center.

```lisp
(:widget "handle" :from "96607d5f-9e69-4cc3-ab2a-75547c789c24"
 :x 1320 :y 310 :object "143cf608-af06-4296-8ee5-6a9784d93231"
 :u 0.5 :v 0.5 :locks ())
```

One handle moves the object by translation. Two distinct handles determine translation, rotation and uniform scale. With more handles, the solver fits the transform across them. The object's original Bézier knots and tangents stay intact. To join handles, use a [measurement](Measures.md) with locked distance zero.
