PathKit from Skia, pathkit-wasm 1.0.0, BSD license in LICENSE.
Archive integrity sha512-oREIcGpwnBBto6PfB3C20aIw9jBPLcSNVF1AlL5tGlXsoL2zqWVuD0mi8WMJQHHNemm6aR1hHH2lz+TO551Fgw==

Copy bin/pathkit.wasm unchanged. In bin/pathkit.js replace the final CommonJS
and AMD export block with an ES module default export of PathKitInit.
Remove the Node filesystem and process handler branch before if(ea||q).
