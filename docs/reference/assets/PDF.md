# PDF assets

A PDF import can yield many ordinary objects on one page. The source keeps its original bytes and receives a `.pdf` extension even if the browser provides no file type. All extracted objects for the same document refer to the original PDF by relative path in their Org drawers.

```org
** Text
:PROPERTIES:
:PDF: [[file:assets/chart.pdf]]
:END:
Revenue
```

The matching layout entry uses `:pdf-page` (one-based, default 1) and `:pdf-index` (zero-based). Preserve both across edits and reordering. Keep the source for intact-page rendering and embedded font references in the form `pdf:assets/chart.pdf#FaceName`. A subsetted face may lack a glyph. Importing or dropping a PDF creates an independent set of editable objects. Changing a label leaves the source PDF unchanged. Restoring the original text allows the page to use its original appearance again if all other properties still match. Complex transparencies or clipping can then render differently.

For PDF/X files with a supported embedded CMYK output profile, Elucidate uses that profile to convert device CMYK and grayscale artwork to screen colors. Grayscale uses the black ink channel. The original profile stays in the source PDF. Editable objects store their screen colors. Spot inks, overprint and blends can look different from a print proof.

## Animating imported artwork

You can animate one object on a PDF page. For example, a label can fade in while the chart behind it stays visible. Practice and the HTML player show the effect. Once all objects match the original page again, Elucidate can reuse the page image.

When a label has outlines, fading words or letters preserves the PDF’s spacing and horizontal scale. A gradient stays aligned across the label as each letter appears. If the font draws several letters as one shape, they appear together on the first letter’s cue.

PDF export shows the end of each included build. If a wipe stops halfway, the exported page shows the visible half. Elucidate can use an image for the partially revealed artwork and keep nearby shapes as vectors. A stretched vector scales its stroke and arrowheads with the shape.

## Text and fonts

Font changes in a PDF graphics state apply to the enclosed text. Restoring the previous graphics state restores its font and size, even after you edit other objects on the page.

When you edit a single line, Elucidate can reuse the original outlines and spacing for Latin, Greek, Cyrillic, Han, hiragana and katakana characters, common punctuation, currency signs and mathematical symbols. Each character must have its own available glyph. For example, changing **Café Ω12** to **Café Ω21** preserves the gap before the digits. Replacing **i** with **W** in **“i”** shifts the closing quote by the difference in letter widths and preserves any extra gap before the quote. Replacing a space with a letter removes the space’s gap. Insertions and deletions shift the remaining text together. Multiline text and characters outside the available glyphs use browser text layout.

Text with PDF glyph outlines can keep a linear or radial gradient across the whole label. The gradient follows the label when you move or rotate it. A longer replacement can stretch the gradient to cover new letters. Choosing a different text colour replaces the gradient with solid ink. While typing or when the PDF lacks outlines for an edit, the text uses a single colour.

A PDF font with vertical writing places characters down a column. Consecutive text objects can continue in the same column. Each remains separately editable. Replacing a character with one available in the same vertical font keeps its own horizontal offset and vertical advance. While typing, the editor uses upright browser text, so spacing can differ from the finished column.

## Annotations and transparency

Visible annotation artwork, including highlights, shapes and free text, imports above the page content. You can move or edit it independently. Hidden annotations stay out of the scene. Only the visible artwork is editable. Comment threads, links and form actions do not become interactive slide controls.

When you place artwork over a PDF annotation and export to PDF, the new artwork stays on top. Elucidate draws the annotation’s saved appearance into the page before drawing your additions. If the annotation has no saved appearance, export can render the whole page as an image. Exporting every build keeps earlier pages free of artwork introduced later.

Unpainted areas show the slide background and any objects behind the PDF. White shapes are opaque unless their paint specifies transparency. A blend such as Multiply interacts with the artwork behind the page. Inside an isolated group, the blend uses the group’s own backdrop. To give a transparent page a paper background, place a white rectangle behind the page group.

## Fills and strokes

Text with a supported embedded font can retain a selectable text layer with separate fill and stroke colors, widths and opacities. A PDF can split differently styled words into separate text objects. A stroke-only text object imports with a transparent fill.

When a PDF uses letters to clip a filled shape, the importer uses available glyph outlines to cut the shape into an editable path. The openings inside letters such as O remain open. If the PDF also paints the text, editing that text leaves the cutout unchanged.

A list with selectable body text can use a separate marker font. If the marker uses a local system font, PDF export traces the visible glyph into a vector path. On reimport, select that path to edit the marker independently. Changing the text no longer renumbers outlined markers.

PDF export draws the shaft and decorative tips of an arrow separately. When you import it again, enter the page group to select a tip or edit the curve. A custom tip size can shorten the shaft. Its endpoint then lies inside the tip and the shaft remains an editable curve. When a PDF shape uses different opacities for its fill and stroke, each color carries its own alpha.

A filled path can have an open border. Elucidate keeps the interior and the open stroke as separate editable objects so the missing edge stays open. If a PDF closes only the last contour, earlier strokes keep their original endpoints. A single curved segment can enclose a fill against a straight closing edge.

An even-odd fill can leave a hole where a single line crosses itself. For example, a five-pointed star can have a hollow center. Edit the points of its fill separately from the continuous line around the star.

A line or curve drawn immediately after a closed shape starts at the first point of that shape. The closed outline stays intact. When a PDF paints several translucent strokes together, their crossings keep the same opacity. Edit the contours together as a compound path. Mixed open and closed contours or square caps can require an editable filled outline.

PDF hairlines use a width of one layout unit on import, even when the source stretches a drawing. Once imported, they scale like other strokes.

Open solid lines with uniform width keep their flat, round or square ends. Changing either end updates the preview and the exported PDF, even when the rest of the page stays unchanged. A dashed stroke imports as an editable filled path containing the individual dashes. Its pattern starts at the PDF phase on each subpath, before clipping. When a shape has a fill and a dashed border, you can edit the fill and border separately.

A PDF can stretch or shear a stroke so its thickness depends on direction. Elucidate imports these strokes and strokes wider than 100 slide units as editable outlines. Select the outline to change its fill or adjust its Bézier points. If the original shape also had a fill, you can edit that separately.

Repeating patterns such as hatching import as tiled images when the grid aligns with the page axes. You can edit the tile size and offset. Adjacent shapes keep the same pattern origin. For a slanted grid, each shape gets a single image of the pattern. The original contour clips the image in both cases. Marks inside a tile are pixels and cannot be selected individually.

Linear and radial shading patterns become editable gradients on shapes when the inner circle fits inside the outer circle and the axes of the resulting ellipse align with the page. The focus can be off center. Mesh shading and circles that cross or sit apart use an image clipped to the painted area. Each shape keeps its portion of the original color ramp. A gradient stroke becomes a filled outline, so you can change its colors independently of the interior. The pattern’s own bounds and the surrounding clip both limit the painted area.

A transparency group's opacity, blend mode and soft mask apply once to the combined artwork. Overlapping objects share the same mask. When you move the group, its mask follows. If you move individual objects, the mask follows the placement shared by the most members. A tie favors the first placement to reach that count. The source PDF supplies the group boundaries. If you move an unrelated object between group members in the stacking order, the objects on either side blend separately.

## Exporting an edited page

When you move text on an imported PDF page, PDF export can keep the original glyphs, spacing and surrounding artwork. Moving a word that has its own text object leaves the following words and lines in place, even when they share a running text position.

On a page that keeps its original dimensions, you can combine horizontal text moves with picture crops. You can also move, resize or rotate pictures without masks or clips. If the PDF repeats artwork using a reusable form, each copy can have its own edits. These edits preserve the original picture data, so **cropping cannot redact sensitive information**.

Inline pictures can use raw, ASCIIHex, ASCII85, run-length, Flate or JPEG encoding. Moving a baseline or progressive JPEG preserves its compressed pixels and any embedded thumbnail. A stencil paints through a mask and stays in place when you move the next picture. Moving text set in vertical writing mode or editing pages with unsupported inline encodings can require the regular artwork renderer, which may leave text unselectable in the exported PDF.

A uniform solid stroke keeps its centerline anchors, join and miter limit when imported as a path. Select the path to change **Join**. A stroke expanded into a filled outline has its corners built into the outline instead.

A solid one-pixel image mask imports as a filled rectangle. You can move or recolor each copy independently. A skewed mask becomes an editable path. Small one-bit stencils of up to 65,536 pixels use a vector mask when the PDF requests sharp edges. The mask stays attached to the editable shape when you move, rotate or recolor it. Larger stencils and those that request interpolation use a bitmap mask.

A rectangular clip aligned with the picture becomes a crop. Curved or angled edges and cutouts stay sharp when you enlarge the picture. Repeated uses of the same decoded picture share one image asset. Each placement keeps its own crop, clipping outlines and position. To change only one copy, point its image link at a different file. Replacing the shared file changes every copy. The source PDF supplies these outlines.

To replace an extracted picture, change its image link in `slides.org` and keep the `:PDF:` link to the source page. The replacement keeps its box, crop and clipping outlines. When you reopen the deck, Elucidate checks the picture against the original before reusing the PDF page for display or export. If the page preview cannot render, the editor draws the individual objects.

In a knockout group, a later shape clears earlier paint where they overlap. Setting the later shape to 0% opacity still clears that area. Hide the shape to reveal the earlier paint. A nested group counts as one shape. Elucidate draws pages containing knockout groups from their editable objects even before your first edit.
