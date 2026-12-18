# PowerPoint assets

Import into an empty deck can preserve the source under `assets/<first-slide-uuid>.pptx` with a neighboring JSON index. The index records source identities for writing compatible changes back. Treat it as importer-owned data. Playback uses the converted [scene](../api.md#scene) and [animation](../warp.lisp/index.md).

When a requested typeface is unavailable, Elucidate uses the bundled Carlito family. Import and PPTX export wait for the regular, bold, italic and bold italic faces before measuring text. A substitute font can still change line breaks.

Keep the pair together. An unchanged export can reuse the package, including notes and hidden content. Compatible edits can update [presenter notes](../notes.org/index.md), source runs, transforms, colors or effect timings. You can also change the direction, split orientation or wheel spoke count of an existing slide transition. On the final slide, **End after** sets the automatic advance. Clearing it restores manual advance.

Structural changes, unsupported formatting or separate builds can require flattened export. Check the result before distributing.
