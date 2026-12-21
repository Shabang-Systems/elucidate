# elucidator

Elucidate 0.1.1 includes a command-line tool for checking presentations and previewing builds. It reads saved files without changing them. You can use it with the editor closed.

Run these commands in Terminal from your [presentation folder](../how-to/agents.md#start-codex-in-the-presentation-folder). The examples assume Elucidate is in Applications on macOS. If you installed it elsewhere, use the path in [AGENTS.md](agents/index.md).

## Validate

```sh
/Applications/Elucidate.app/Contents/MacOS/elucidator validate .
```

Checks the Org and Lisp files and reads referenced images, PDFs and bundled fonts. Success prints `OK`. A format error can include the file, line, column, source and an underline. Validation cannot tell you whether objects overlap or a system font is installed.

## Status

List the slides and their builds.

```sh
/Applications/Elucidate.app/Contents/MacOS/elucidator status .
```

Inspect the last build on slide 1.

```sh
/Applications/Elucidate.app/Contents/MacOS/elucidator status . 1 last
```

The first command prints JSON with `slides` and `links`. Each slide includes its number, ID, name, width, height, last build number and ordered `builds`. The list starts with build 1. Each entry carries its ID, name, automatic advance flag and delay in seconds.

The second command prints the settled state of one build. The JSON includes `id`, `build`, `slide` and `objects`. Each object includes its ID and evaluated properties in [slide coordinates](layout.lisp/Entries.md). Selecting a slide alone returns build 0.

## Render one build

Save the starting pose of slide 1.

```sh
/Applications/Elucidate.app/Contents/MacOS/elucidator render . 1 0 -o ../start.png
```

Redirect the final pose to a file.

```sh
/Applications/Elucidate.app/Contents/MacOS/elucidator render . 1 last > ../end.png
```

The PNG preserves the slide proportions. Its longer side is 1920 pixels. Omitting the slide selects slide 1. Omitting the build selects build 0. Without `-o`, PNG bytes go to standard output. Shell redirection can overwrite a file.

## Render an animation

```sh
/Applications/Elucidate.app/Contents/MacOS/elucidator render . 1 0..last -o ../preview
```

Open `../preview/index.html` to play or scrub the animation offline. Keep the numbered PNGs beside it. Frame `000000.png` shows the first selected build at rest. Subsequent frames include delays and motion between builds. Clicks advance immediately. Each transition ends on the exact destination pose. The sequence stops before any slide connection.

Rendering uses the system webview in a graphical desktop session. A failed sequence may leave partial PNGs. The player is written last.

## Exit status

Success returns 0. Errors go to standard error and return a nonzero status. Commands read the saved presentation independently of the editor’s selection and playhead.

## Arguments

After `/Applications/Elucidate.app/Contents/MacOS/elucidator`, use one of these forms. Brackets mark optional arguments.

```text
validate [DECK]
status [DECK [SLIDE [BUILD]]]
render [DECK [SLIDE [BUILD]]] [-o FILE.png]
render DECK SLIDE FROM..TO -o DIRECTORY [--fps RATE]
```

| Argument | Values |
| --- | --- |
| `DECK` | Path to a [presentation folder](storage.md). Defaults to the current directory, written as `.`. |
| `SLIDE` | Number starting at 1 in [outline order](slides.org/index.md), slide UUID or exact title. Numbers take priority. For duplicate titles, use the number or UUID. |
| `BUILD` | `0` for the starting pose, then `1` for the first [keyframe](slides.org/Keyframe.md), and so on. Accepts a keyframe UUID, the slide UUID for zero, or `last`. |
| `FROM..TO` | Two builds on one slide, in forward order, including both endpoints. |
| `-o`, `--output` | New file for a still or new directory for a sequence. Existing destinations are preserved. |
| `--fps` | Integer from 1 to 60 for a sequence. Defaults to 60 frames per second. |

Quote paths and titles containing spaces. Use `--` before positional arguments starting with a dash. Use `-h` or `--help` for syntax, `-V` or `--version` for the version.
