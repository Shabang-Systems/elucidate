# Typography and runs

```lisp
(:fill "#0D1821" :stroke "#0D1821" :stroke-width 0
 :typography (:font "Arial" :face "regular" :size 48 :line-height 125
              :align "left" :vertical "middle" :casing "normal"
              :runs ((:start 0 :end 4 :bold t :fill "#B9314F"))))
```

The seven typography fields before `:runs` are required. Font is a nonblank family name up to 1024 UTF-8 bytes without control characters. Face accepts `regular bold italic boldItalic`. Size is 1–1024. Line height is a percentage, 50–500. Alignment accepts `left center right`, vertical accepts `top middle bottom`, and casing accepts `normal small-caps uppercase lowercase`.

When a font finishes loading, the text box remeasures the current text. Centered and bottom-aligned text follows the loaded font’s line height without changing the saved box bounds.

Carlito aligns color emoji with the surrounding letters. A joined emoji stays together during a line animation. These adjustments leave the text and run offsets unchanged.

A [PowerPoint font](../assets/PowerPoint.md#embedded-fonts) uses four comma-separated paths in face order, followed by `#` and the display name. Keep empty slots. Each path starts with `assets/` and ends in `.fntdata`. The filename before the extension can contain ASCII letters, digits, hyphens and underscores, as in `assets/Body_1.fntdata`. Match the spelling and case of the file on disk. This example provides regular and bold italic faces and leaves bold and italic empty.

```lisp
:font "font:assets/00000000-0000-4000-8000-000000000001.fntdata,,,assets/00000000-0000-4000-8000-000000000002.fntdata#Example"
```

A family such as `:font "fallback:Sora"` requests Sora and uses the bundled Carlito face if Sora is unavailable. This works on a whole box or a run. The font picker shows **Sora (Carlito)** while the substitute is active. Choosing Carlito explicitly replaces the request. Carlito underlines run continuously beneath letters such as **g** and **p**. They scale with the local font size and follow the text color and opacity during animation. Native PPTX export writes the requested family without the prefix.

[Replacing missing fonts](../../usage/tools/text.md#missing-fonts) updates explicit family names on boxes, runs and list markers. It also updates the corresponding entries in `warp.lisp` and `template.lisp`. Inherited fonts stay implicit. A loaded embedded font keeps its own reference even when its display name matches a missing system font.

Optional fields include finite `:letter-spacing`, booleans `:underline :strikethrough :kerning :transpose`, `:mirror` as two booleans, `:bullet` (`none number disc ring square dash diamond`) and `:bullet-gap` (0–1024). The gap is horizontal. A marker uses the fill of the first character after any leading tabs. Inline font and size overrides apply only to the body. Kerning is on by default. Set `:kerning nil` to turn off pair adjustments while retaining the specified letter spacing.

| Optional field | Meaning |
| --- | --- |
| `:font-weight` | 1–1000. Overrides the weight from the face. Regular defaults to 400, Bold to 700. Semibold uses 600. |
| `:font-width` | 50–200 percent. Defaults to 100. Variable fonts use their supported width range. |
| `:bullet-font` | Font family for the marker in regular face. Omit it or supply an empty string to follow the text font and face. |
| `:bullet-align` | `"start"` aligns markers left and `"end"` aligns them right. The default `"auto"` aligns symbols right and numbers left until any level reaches 10, then aligns all numbers right. |

A list marker keeps the base font size and follows the first baseline of its item. Larger words can change wrapping and move subsequent markers down. During a line animation, words on the same baseline move together even when their sizes differ.

A run covers `[start, end)` in UTF-16 code units. Runs must have positive length and be sorted without overlap. Optional `:font :font-weight :font-width :fill :stroke :stroke-width :size :letter-spacing :casing :bold :italic :underline :strikethrough :kerning` override only those attributes. A run with `:letter-spacing -1.5` tightens the letters by 1.5 slide units. Zero overrides the box spacing and an omitted value inherits it. Stroke accepts the same hex colors as fill. Width is 0–100. For example, `(:start 0 :end 4 :stroke "#3E7CB1" :stroke-width 2)` outlines the first four units. Set `:stroke-width 0` to suppress an inherited outline. A run with `:casing "normal"` keeps the original letters inside an uppercase box. Count offsets in the original text, even when an uppercase letter expands into two letters. An emoji outside the basic multilingual plane counts as two code units.

The editor writes bold, italic, underline and strikethrough as [Org emphasis](../slides.org/Text.md#inline-emphasis) when the selection survives a round trip. Overlapping font, size, casing and color overrides stay in `:runs`. Offsets exclude the delimiters.
