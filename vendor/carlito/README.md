# Carlito

The four complete Carlito 1.104 faces come from [Google Fonts](https://github.com/google/fonts/tree/main/ofl/carlito). The accompanying SIL Open Font License covers these files.

The editor and standalone player use WOFF2. For PDF export, load each face in FontTools with TTFont and recalcTimestamp=False, set flavor to None, and save a temporary TTF. Reopen it, set glyf.padding to 4 and flavor to woff, then save. Keep four-byte glyph alignment so the subsetter can locate every glyph in the embedded TrueType stream.
