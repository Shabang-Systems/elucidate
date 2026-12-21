# Default templates

The optional `:defaults` property in [template.lisp](index.md) maps each kind to one saved [template name](Templates.md). For example, if the deck already has a slide template named “Title” and a text template named “Caption”, add this property alongside `:templates` and `:swatches` inside the outer parentheses.

```lisp
:defaults (:slide "Title" :text "Caption")
```

| Key | Used when creating |
| --- | --- |
| `:slide` | A slide, including its children and their animation |
| `:frame` | A layout frame and its children |
| `:text` | A text box with the saved styling and new wording |
| `:rectangle`, `:circle` | A shape of the corresponding kind |
| `:line`, `:pen`, `:sketch` | A path drawn with that tool |
| `:image`, `:html`, `:svg`, `:math` | A new object with its own image or source |

Names are case sensitive and must exist for that kind in this deck. Remove a key and its name to clear one default. Omit the section to clear all defaults. Deleting a starred template in the editor clears its entry automatically.

Each new instance is independent. Changing the default leaves existing objects, duplicates, pasted content and imported slides intact.
