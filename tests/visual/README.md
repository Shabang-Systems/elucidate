# Compare imported builds with a reference movie

Use a local PPTX, a recording of the same show and a schedule of frames to compare. The browser imports the deck with the production decoder and renders the player stage directly. The movie supplies the reference pixels and dimensions. The importer never reads its frames.

Run from the repository root with Node, Playwright Core, a matching Chromium or WebKit browser, FFmpeg, FFprobe and Python with NumPy and Pillow. Set `PLAYWRIGHT_MODULE` to the absolute path of Playwright Core's `index.mjs` if it lives outside this checkout. Set `BROWSER_PATH` for a custom browser executable.

## Check text blending

Run `node tests/visual/blending.mjs webkit` or `node tests/visual/blending.mjs chromium`. This check needs no deck or movie. It samples five frames of a text color change over two backgrounds and checks the rendered pixels.

## Choose samples

Start with an empty JSON array to list the route. Use a fresh output directory each time.

```sh
printf '[]\n' > empty.json
node tests/visual/capture.mjs webkit talk.pptx reference.mov empty.json route
cat route/coverage.json
```

Each row of the schedule contains four numbers, in order.

| Value | Meaning |
| --- | --- |
| Frame | Zero-based frame in the decoded movie, unique across the schedule |
| Slide | One-based position in the imported deck |
| Build | Zero for the incoming slide transition, then one for the first build and so on |
| Progress | Fraction of the animation elapsed, from 0 to 1. Use 1 for a settled pose or cut |

For example, if the first build on slide 2 starts at frame 90 and finishes at 120 in a constant-rate movie, save these samples as `samples.json`.

```json
[[89, 2, 0, 1], [90, 2, 1, 0], [105, 2, 1, 0.5], [120, 2, 1, 1]]
```

For variable-rate recordings, compute progress from decoded timestamps. Check the first motion and the final hold visually. Account for pauses and automatic delays before assigning frame numbers. To list timestamps in display order, run

```sh
ffprobe -v error -select_streams v:0 -show_entries frame=best_effort_timestamp_time -of csv=p=0 reference.mov
```

## Inspect differences

```sh
node tests/visual/capture.mjs webkit talk.pptx reference.mov samples.json captures
python3 tests/visual/compare.py reference.mov captures > errors.csv
```

Inspect the numbered PNGs at the movie's original dimensions. The CSV reports the mean absolute RGB channel difference on a 0–255 scale, the number of pixels that differ in any channel and the largest channel difference. Compression, colour conversion and font substitution can contribute to all three. An average can hide missing objects, so inspect the affected region and neighboring frames.

Add `--motion` to the comparison command to check small reveals and cuts. For each pair of consecutive samples, the CSV counts pixels where any colour channel changed by more than 60 out of 255 in the movie, the capture and both. The first row has no previous sample. A large reference change with little capture activity can flag a missed effect.

For gradual fades, check `reference_change` and `capture_change`. Each reports the mean absolute change in RGB levels after averaging each 6 × 6 pixel tile. The `motion_error` column compares the signed changes in corresponding tiles before taking the mean absolute difference. A fade from 100 to 110 in the movie and 100 to 90 in the capture gives 10 in both change columns and 20 in the error column. A stationary label with a different font contributes zero while it stays still. Compression noise can produce small nonzero readings.

For small objects, inspect `peak_motion_error`, the largest mean RGB motion error in a single tile. The zero-based pixel coordinates `peak_x` and `peak_y` locate its top-left corner. Ties use the first tile in reading order. Coordinates stay empty when the samples agree on all changes.

Compare consecutive settled poses to isolate click effects, or sample every frame to inspect motion.

Check `coverage.json` for missing settled poses and timed cues with no intermediate samples. The test follows a single linear route and rejects branches and cycles. It checks the requested poses independently of wall-clock playback. Verify click handling, timing and dropped frames separately in the exported player.

## Measure live playback

Run the exported HTML offline in one browser at a time. The optional cue limit defaults to 500 and includes the opening slide. The test finishes any automatic sequence in progress, takes the first branch and rejects cycles.

```sh
node tests/visual/live.mjs webkit talk.html 16
node tests/visual/live.mjs chromium talk.html 16
```

The test opens the presenter window, keeps the audience at 1920 × 1080 and advances 150 ms after each manual stop. Each output row reports the 95th percentile and longest gaps in milliseconds between DOM updates to the current stage within a cue. Compare slide and build numbers across windows. Intentional holds can produce long gaps. These timestamps measure browser updates, so they cannot prove that a display showed every frame or detect tearing.

## Check a save and reopen

Add `--reopen` to run the same schedule twice. This requires Cargo and the desktop build dependencies.

```sh
node tests/visual/capture.mjs webkit talk.pptx reference.mov samples.json reopened --reopen
python3 tests/visual/compare.py reference.mov reopened > reopened.csv
```

The capture waits for the same assets as an export. While images load, the test keeps the stage out of view so Chromium paints the finished SVG in one pass. Incremental paints can change antialiasing along nearby paths. This check measures settled frames. Use the live player check for loading and playback timing.

The first pass renders the imported scene in memory. The Rust fixture copies the referenced assets into a temporary deck, applies the same import and reads the saved Org and Lisp files. The second pass reloads the browser page and retrieves the saved media through the desktop asset reader. This clears cached images, fonts and PDF pages between passes. The check compares the route and timing, then compares PNG bytes at the same slide, build and progress for every sample. A difference fails the run and leaves both `before-90.png` and `90.png` for a changed frame 90.

For a PDF, use one sample per page with build 0 and progress 1. Use a reference movie with matching page order and dimensions for visual comparisons. This tests the saved scene and assets on the same machine. It does not simulate different installed system fonts or detect differences from the original presentation that already existed at import.
