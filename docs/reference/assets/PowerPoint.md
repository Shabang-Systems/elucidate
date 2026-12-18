# PowerPoint assets

Import into an empty deck can preserve the source under `assets/<first-slide-uuid>.pptx` with a neighboring JSON index. The index records source identities for writing compatible changes back. Treat it as importer-owned data. Playback uses the converted [scene](../api.md#scene) and [animation](../warp.lisp/index.md).

When a requested typeface is unavailable, Elucidate uses the bundled Carlito family. Import and PPTX export wait for the regular, bold, italic and bold italic faces before measuring text. For left-aligned, automatically wrapped text, a substitute can fit an extra word at the right edge. If rounding the available width down to the nearest whole point changes a break without changing the block height, the imported box can narrow by less than one point. The text stays editable and reflows when resized. A substitute font can still change line breaks.

Keep the pair together. An unchanged export can reuse the package, including notes and hidden content. Compatible edits can update [presenter notes](../notes.org/index.md), source runs, transforms, colors or effect timings. Changing the transition type, direction, split orientation or wheel spoke count can preserve the original slide objects and builds. PowerPoint uses its own easing and object matching for native transitions. Use HTML to keep custom curves and explicit Morph pairs. On the final slide, **End after** sets the automatic advance. Clearing it restores manual advance.

When rebuilding a slide, unclipped frames export at their current layout positions. Each frame background is an editable rectangle with its own corner radius. PowerPoint groups preserve the nesting of contiguous members. An independently animated child can split the group. A visibility build on the entire frame targets the group and keeps individually hidden children out of the presentation. Conflicting frame and child targets can export the final pose without builds. Clipped frames can require a rendered slide.

Structural changes, unsupported formatting or separate builds can require flattened export. Check the result before distributing.
