# Note body

Text following a [slide reference](Slide.md) continues until the next top-level heading or the end of [notes.org](index.md). Blank lines, indentation, Unicode and nested headings are preserved. One final newline terminates the section. Add a second newline to keep a trailing line break in the note.

| Text in the file | Text in the note |
| --- | --- |
| `** Reminder` | `** Reminder` |
| `,* A literal heading` | `* A literal heading` |
| `,,* A comma too` | `,* A comma too` |

Prefix a literal top-level heading with one comma. If a line already begins with commas followed by an asterisk and a space, add one more comma. Elucidate handles this quoting automatically when writing notes.

An empty body clears the note. The scene stores the decoded text in the slide’s optional `notes` string. A `setNotes` edit with an empty string clears it.
