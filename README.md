# Elucidate

An offline presentation editor for arranging slides on a canvas, animating objects and presenting connected slides.

![Elucidate’s editor with a blue star selected beside “Stunning visualizations” and an illustrated pulley](design/elucidate.png)

[Edit the slide above](examples/Stunning%20visualizations.elucidation) or explore [Motion Studies](examples/Motion%20Studies.elucidation), a four-slide example.

- [Your first presentation](https://elucidate.shabang.io/tutorials/editor.html) moves a circle and connects two slides.
- [Edit a deck programmatically](https://elucidate.shabang.io/tutorials/programming.html) introduces Org, layout and transitions.
- [Browse the manual](https://elucidate.shabang.io/manual.html) or jump to the [deck format](https://elucidate.shabang.io/reference/storage.html).

## Run the desktop app

With Bun, Rust and the platform’s Tauri build prerequisites installed, run these commands from the repository root.

```sh
bun install --frozen-lockfile
bun run tauri dev
```

Choose **New** to create a presentation or **Open…** to continue editing. Use **View → Tutorial** to try the editor without creating a file.

## Build the desktop app

Install [uv](https://docs.astral.sh/uv/) for the offline manual. Run `bun run tauri build` from the repository root. Find the app and installer in `src-tauri/target/release/bundle/`.

The desktop build generates the manual before packaging it. For **Help** in development, build the manual before starting the app.

See [Release Elucidate for macOS](.github/RELEASING.md) for signing and notarization.

## Build the website and manual

Vite builds the interactive examples into `docs/assets/landing/`. Zensical includes them alongside the manual. With [uv](https://docs.astral.sh/uv/) installed, run the following commands from the repository root.

```sh
bun scripts/reference.mjs --check
bun run build:site
```

Open `site/index.html` for the landing page or `site/manual.html` for the manual. Share the entire `site/` directory to preserve navigation, styles and full-text search. The first build needs the build tools installed or cached. The generated manual runs offline. Its local search shim is [iframe-worker 1.0.4](docs/assets/vendor/iframe-worker/LICENSE.txt).

For live editing, run `bun run dev:site`. The macOS buttons target the versioned Apple silicon DMG on GitHub Releases. Edit [the navigation](docs/SUMMARY.md) to add sections. Directory links include their Markdown pages automatically. Maintain one folder per storage file, with an index and property pages. Regenerate the data type reference with `bun scripts/reference.mjs` whenever the scene model changes.

## License

Copyright © 2027 Shabang Systems, LLC. Elucidate’s original code is licensed under [GNU AGPL version 3 only](LICENSE).

Third-party libraries, fonts and artwork retain their own licenses. Switzer is embedded for the editor interface under the [ITF Free Font License](src/assets/fonts/FFL.txt). Obtain the font directly from Fontshare for independent use.
