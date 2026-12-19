Offline export dependencies

- @pdf-lib/fontkit 1.1.1 from the npm tarball, dist/fontkit.umd.min.js with the UMD wrapper replaced by an ES default export. Includes pako.
- pdf-lib 1.17.1 from the npm tarball, dist/pdf-lib.esm.min.js, omitting the source map comment. The appended export exposes the bundled pako Inflate constructor (en) for locating the end of inline PDF images.
- mp4-muxer 5.2.2 from the npm tarball, build/mp4-muxer.mjs and its declarations. The offline HTML player uses it for local H.264 recordings.
- PptxGenJS 4.0.1 from the npm tarball, dist/pptxgen.bundle.js. JSZip is scoped to the module. The browser global wrapper and duplicate compatibility polyfill are omitted. The constructor is the default export.

Each module loads only when exporting its format. The declarations describe the calls used in this project.
Node-only filesystem and HTTPS imports are disabled in the browser build.
