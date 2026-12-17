# template.lisp

Per-document library. The file requires `:swatches` and `:templates`. The `:defaults` section is optional. An absent file supplies an empty library.

```lisp
(:swatches () :templates ())
```

- [`:swatches`](Swatches.md) is an ordered list of colors.
- [`:templates`](Templates.md) is a list of compatible object and slide presets.
- [`:defaults`](Defaults.md) chooses a saved template for each kind of new object or slide.

The library uses [Lisp data syntax](../storage.md#lisp-data-syntax) with no version field.
