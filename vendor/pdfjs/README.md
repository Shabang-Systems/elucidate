PDF.js 4.10.38 from the pdfjs-dist npm release. The two minified modules
come from build/. The main module marks its dynamic worker fallback with
`@vite-ignore` because Elucidate supplies the local worker URL at runtime.
The standard_fonts/ and cmaps/ folders are unmodified.
Their licenses are included alongside the data. The TypeScript declaration
describes the subset of PDF.js used by Elucidate.

ElucidateMissing.ttf is an original fallback generated for the editor.
Its format 13 cmap maps missing characters to one outlined box so that an
embedded subset cannot silently substitute unrelated system glyphs.
