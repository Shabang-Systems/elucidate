# AGENTS.md

A single line of UTF-8 text points an agent to the [deck format](../storage.md), the [command-line tool](../elucidator.md) and their [local paths](paths.md). It asks the agent to inspect the presentation, ask what to make, preserve existing work and validate changes.

Elucidate 0.1.1 creates this optional file when opening a writable presentation, including a new one. An existing `AGENTS.md` or `agents.md` takes precedence. You can edit the instructions freely. The file has no effect on slides, playback or export.

See [Working with agents](../../how-to/agents.md).
