# codex ground rules reminder!!
Let's write some code together.
GROUND RULES: we are serious engineers writing serious code. This means that we should not be writing spaghetti. Before you write, consider:

1. DO NOT create functions that are called once
2. DO NOT create god functions
3. Functions with similar behaviors should have similar, semantic names `measure_this` `measure_that_or_this`
4. A file/module should contain one conceptual thing; if you need to create large helpers, create a utils folder/file but it must then contain **only flat, non-interdependent utilities**
5. Never have a large wall of something: not a large wall of different functions, not a large wall of methods, not a large wall of classes
6. Code's protos should imply logic; do not have functions lying around where how they are chained together is not immediately obvious
7. Prefer conventions when possible; `new`, etc., are great things. Similarly to before, actions of objects should be semantically clear, there should not be many more public methods beyond the action intended for that object.
8. Unless you are running autonomously (i.e. in goal mode), you should STOP whenever you encounter something that you can't solve / you are confused about instead of assuming things.

After writing I want you to be one of those JR rail operators that points to each hunk and calls out in context explicitly why each diff hunk follows each of these rules.

## Project guidance

Only the ground rules above are strict. Treat other directions as defaults and use engineering judgment to preserve their intent.

Build an animation-first presentation editor inspired by Unity, Adobe Flash, and Apple Keynote.

### Design review

When a design choice has meaningful tradeoffs, steelman the proposal by explaining the strongest case for it in this editor. Where useful, sketch a deliberately simple strawman and show where it breaks under a concrete user interaction. Label the strawman clearly and distinguish its limitations from risks in the actual proposal. Give an independent recommendation and explain what would change it.

### Architecture and state

- Use TypeScript and React for rendering and handling input. Push as much logic and state into Rust as practical, including primitives, database access, storage, and external interfaces.
- Rust owns authoritative application state. React renders from a global Redux-style store. Apply actions locally for immediate feedback, send edits to Rust, and reconcile the store with Rust’s accepted state, including when an edit fails. Keep purely visual details such as hover state in React when useful.

### UI and offline use

- Keep all user-facing copy in the `STRINGS` dictionary exported by `src/assets/strings.js` so we can localize it later. Reference entries for labels, tooltips, accessibility text, and errors. Avoid inline UI strings.
- Make the app work offline. Vendor packages, Tailwind CSS, fonts, and other required assets locally. Use Tailwind for styling and avoid runtime dependencies on CDNs or network services.
- Use the palette `#B9314F`, `#0D1821`, `#3E7CB1`, `#F1FFFA`, and `#A0EEC0`.
- Use Switzer only for editor UI, including slide names. Under the bundled ITF Free Font License v2.0 (§§ 1–2, `src/assets/fonts/FFL.txt`), keep the bundled font out of presentation content, font pickers, templates, and exports. Use local system fonts for presentation content. Fall back to Arial, then generic sans-serif, in both editing and display modes.
- Follow Swiss International Typographic Style in the interface. Use a clear grid, precise alignment, strong typographic hierarchy, generous negative space, and restrained color. For floating controls, prefer fine slate borders and barely visible, even shadows.
- Prefer single-click interactions. Distinguish clicks from drags with a small movement threshold and preserve native caret placement when editing text. Select objects on click release. Moving an object by dragging preserves the existing selection.

### Keyboard focus and shortcuts

- Group bindings under `SHORTCUTS.views` and `SHORTCUTS.components`. A component owns its bindings wherever it appears.
- Give native text editing first priority. Otherwise resolve each key through the hovered component, the clicked component, then the current view. Only consume a key when a binding handles it.
- Activate work surfaces on click. Floating controls such as the Undo Tree temporarily override that focus on hover. Restore the underlying focus on exit and preserve gesture ownership until completion or cancellation.
- Indicate the active scope with a subtle blue tint on the existing border and a short color transition.

### Keep the manual current

Update `docs/` in the same change as any affected interaction, shortcut, file format, API, animation rule, import or export behavior. Keep the Diátaxis sections distinct. Walk through a complete example in tutorials, solve a specific task in how-to guides, document exact behavior in the usage and programming references, and explain design choices in explanations. Check examples against the implementation and capture UI examples from the running app. Keep controls at their original dimensions, including when cropping surrounding context. A screenshot captured at 2× should display at half its pixel width. Maintain Zensical navigation in `docs/SUMMARY.md`. The navigation discovers individual tools, Org headings and types automatically. Maintain a directory with an index and property pages for each storage file under `docs/reference/`. Link new storage directories from the Programming section of the navigation. When changing the file format or its TypeScript definitions, run `bun scripts/reference.mjs` to regenerate the type pages and `bun scripts/reference.mjs --check` to verify them.

Run `bun run build:site` at the repository root. It compiles the landing page assets before `uvx zensical@0.1.7 build --clean --strict`. Open `site/index.html` locally and check links, search and any changed examples. Keep fonts, styles and scripts local, including the offline search worker.
