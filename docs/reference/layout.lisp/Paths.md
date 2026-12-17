# Path nodes

A node has normalized `:x` and `:y` in 0–1. Optional `:handle` and `:incoming` each have X and Y offsets relative to the node, in box fractions. Omitting the incoming vector reflects the outgoing one. `:straight t` makes the preceding segment straight. `:move t` begins a subpath.

```lisp
(:nodes ((:x 0 :y 1 :handle (:x 0.3 :y -1))
         (:x 1 :y 1 :incoming (:x -0.3 :y -1))) :closed nil)
```

A Line has exactly two nodes and no tangents. Sketch and Line are open. A Path needs two nodes when open and at least three when closed.
