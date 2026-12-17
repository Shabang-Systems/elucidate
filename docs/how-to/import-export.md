# Import, present and export a deck

## Bring in an existing presentation

1. Open an empty Elucidate deck for a separate presentation, or open the deck you want to add to.
2. In **Design**, choose **File → Import…** and select a PDF or PPTX file. Elucidate adds the slides and fits the first imported slide into view.
3. Check a page with small text, one with images and one with animation. For a PPTX, switch to Animate and scrub a transition. Use <kbd>F5</kbd> to test the actual sequence of clicks.

**PDF.** File import creates a slide for each page. Double-click a group to reach its members. An embedded font subset may lack characters you add later. If a replacement character appears, choose a font that includes it. To put a PDF on the canvas as artwork instead, choose **PDF** from the multimedia tool family.

**PPTX.** Elucidate reads the file locally. PowerPoint is unnecessary. Importing into an empty deck also preserves the source package so compatible edits can reuse its existing shapes and timing. Keep the original file when comparing complex effects or fonts.

**Images and HTML.** Drop an image onto the canvas, or use the multimedia tool. Choose **HTML + CSS** to edit a responsive object with a live preview. Double-click it to return to its source.

## Choose a delivery format

| Deliverable | File menu | What to check |
| --- | --- | --- |
| Interactive presentation | **Export → HTML…** | Open the exported file offline. Test a click, an automatic build and a slide connection. |
| Handout | **Export → PDF…** | Check page count, text and cropping. Each page shows one still state. |
| Editable presentation | **Export → PPTX…** | Reopen it and test a shape, a text edit and a build. Some effects or layouts require a rendered slide image. |

In the PDF or PPTX save dialog, choose **Export each keyframe** to put each build on its own page or slide. For a slide with states 0, 1 and 2, that produces three pages. Leave it off for one page per slide. PDF then shows the final state. PPTX can retain supported native builds.

A standalone page number can remain a live PPTX field when its route number matches the physical page. If a branch or expanded build gives the page a different number, generated slides keep the displayed number as editable text.

## Use the HTML player on two displays

Open the HTML file. Choose what the presenter sees, then click **Present**.

<span class="tray"><span class="tool">Current</span> <span class="tool active">Current and next</span> <span class="tool">Next</span></span>

Move the presenter window with the timer to your own display. Leave the audience view on the projector. If a second window did not open, allow pop-ups for the local file and try again.

Press <kbd>→</kbd> to advance and <kbd>←</kbd> to go back. Press <kbd>B</kbd> to black out the audience display and again to restore it. Press <kbd>Esc</kbd> to exit. See [Playback](../usage/playback.md) for more controls.
