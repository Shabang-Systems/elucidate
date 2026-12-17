# template.lisp

Per-document library. Both fields are required when the file exists. An absent file supplies an empty library.

```lisp
(:swatches () :templates ())
```

- [`:swatches`](Swatches.md) is an ordered list of colors.
- [`:templates`](Templates.md) is a list of compatible object and slide presets.

The library uses [Lisp data syntax](../storage.md#lisp-data-syntax) with no version field.
