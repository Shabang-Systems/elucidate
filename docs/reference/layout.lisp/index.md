# layout.lisp

The base geometry file is one [property list](../storage.md#lisp-data-syntax). A minimal version 2 file is valid with an empty association list. Elucidate supplies defaults for objects declared by the [outline](../slides.org/index.md).

```lisp
(:version 2 :viewport (:x 0 :y 0 :zoom 0.5) :entries ())
```

| Property | Type |
| --- | --- |
| `:version` | Integer 2 |
| [`:viewport`](Viewport.md) | X, Y and zoom |
| [`:entries`](Entries.md) | Pairs of unique heading UUID and layer |

## Layer fields

[Geometry](Entries.md) · [Frame layout and sizing](Frames.md) · [Paint](Paint.md) · [Typography](Typography.md) · [Paths](Paths.md) · [Circular arcs](../slides.org/Circle.md) · [Media](../assets/index.md)
