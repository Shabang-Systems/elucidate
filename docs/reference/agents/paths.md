# Local paths

Elucidate uses the location of the running app. With Elucidate installed in Applications on macOS, paths start at `/Applications/Elucidate.app/Contents/`.

| Relative path | Contents |
| --- | --- |
| `Resources/docs/reference/storage.md` | Deck format and links to each storage file |
| `Resources/docs/reference/elucidator.md` | Command syntax and examples |
| `MacOS/elucidator` | Executable for checking and rendering a presentation |

Other platforms use the app’s resource directory for `docs/`. The tool sits beside the editor executable and uses the `.exe` extension on Windows.

Paths can change when sharing a presentation or moving the app. To regenerate the default instructions, move the old `AGENTS.md` outside the presentation and reopen it in Elucidate. Retain any custom instructions you need.
