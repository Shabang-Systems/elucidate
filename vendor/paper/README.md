Paper.js 0.17.0, MIT. The source is `dist/paper-core.min.js` from the npm
release. The archive has SHA-512 integrity
`sha512-AWHQVUNScPN/swbCg0wwb2bTerMieraol76Fpn1s+7Zw7R6mMyI0QltMkj/XOS3Jv+9785q0p4eLsYggn63ZQw==`.

For geometry only, replace the wrapper’s Node self lookup with the supplied
scope, pass `{navigator:{userAgent:""}}` instead of the browser global and
replace Node, AMD and CommonJS registration with a default ES module export.
This prevents document events and canvas access in the offline player.
