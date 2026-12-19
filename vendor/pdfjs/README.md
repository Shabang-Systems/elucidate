PDF.js 4.10.38 from the pdfjs-dist npm release. The two minified modules
come from build/. The main module marks its dynamic worker fallback with
`@vite-ignore` because Elucidate supplies the local worker URL at runtime.
The worker uses the same Type 3 name fallback for an unnamed font with
a descriptor as it does for one without a descriptor. In translateFont,
after falling back to BaseFont, use Name.get(type) for a still unnamed
Type 3 font. This leaves its embedded character programs intact.
The standard_fonts/ and cmaps/ folders are unmodified.
Their licenses are included alongside the data. The TypeScript declaration
describes the subset of PDF.js used by Elucidate.

ElucidateMissing.ttf is an original fallback generated for the editor.
Its format 13 cmap maps missing characters to one outlined box so that an
embedded subset cannot silently substitute unrelated system glyphs.

The display module also exports its existing CanvasGraphics class. The PDF
importer replays isolated soft mask groups with the page's own resources.

In CanvasGraphics.genericComposeSMask, replace the two SVG filter assignments
after backdrop composition with maskPixels from soft-mask.mjs. It applies
the same RGB weights and transfer table to a scratch canvas before the
destination-in operation. WebKit can ignore SVG URL filters on canvas.

The PDF worker loads qcms from pdfjs-dist 5.4.624 for PDF/X documents with a
four-channel output profile. qcms/wasm.mjs contains the base64 bytes of
wasm/qcms_bg.wasm, with both upstream notices included for offline packaging.
The local adapter in qcms/print.mjs owns a WebAssembly instance per profile.
XRef.printSpaces caches the document's DeviceCMYK and black-only DeviceGray
conversions. Both the color space parser and direct fill and stroke operators
use these spaces. Unsupported profiles fall back to the stock conversions.

Vite bundles the worker and its imports together. The main module's fallback
reads the worker's registered global handler if the bundle omits named exports.
