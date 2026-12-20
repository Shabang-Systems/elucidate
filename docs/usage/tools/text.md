# Text

![Text selected in the toolbar](../../assets/controls/text.png){ width="532" }

Design · <kbd>T</kbd>

## Missing fonts

When you open a deck, Elucidate lists any missing font families. Choose a replacement for each family you want to change. **Keep original** leaves a family untouched. **Skip** or Escape closes the dialog without changes.

**Replace** saves your choices across slides, keyframes and templates. Bold and italic styles stay in place. Different fonts can change line breaks. Undo restores all the original fonts together.

## Font weights and widths

Choose **IBM Plex Sans** under **Typography** if installed. Pick **Semibold** under **Style** or set **Weight** to 600. For narrower letters, try **Font width** at 85%.

Weight ranges from 1 to 1000. Font width ranges from 50% to 200%. A font with a variable width axis can change continuously within its supported range. Other families use the closest available face. Select words first to change just those words.

## Insert editable text

Click to place and type. A free text box grows or shrinks as you type, change typography or apply a text template. Resizing it by hand fixes the box dimensions. Turn **Auto-size text** back on to fit the text again. Inside a frame, the frame layout controls the box. Click existing text to place the caret. Dragging inside an active editor selects characters. Escape ends editing. An empty box is removed on blur.

In Design, formatting selected words applies across keyframes that keep the same wording. For example, if a word becomes bold on click, italicizing it in Design keeps it italic throughout and still adds bold on click. A keyframe with replacement text keeps its own formatting. Use Animate to change the style from one keyframe forward.

In a list, Enter starts another item. Shift+Enter adds a line aligned with the current item’s text, including in nested lists. Both lines share one visibility control in Animate.

| Field | Scope |
| --- | --- |
| Family, style, size and line height | Text box typography, with font previews |
| Horizontal and vertical alignment | Text placement within the box |
| Case | Original, small caps, uppercase or lowercase |
| Bullet style | None, Disc, Ring, Square, Dash, Diamond or Numbered |
| Bullet font | Choose a marker font or **Match text** to follow the text box’s font and face. |
| Bullet alignment | Left or right within the marker column. **Auto** aligns symbols right and numbers left. When a level reaches 10, all numbers align by their periods. |
| Bullet gap | Horizontal space between the marker column and text. |
| Fill · Stroke · Box | Letter interiors · outlines · text box background |

Select a word to change its font, style or size. Hover over a font to preview it on the selection. Press Escape to dismiss the preview or click the font to apply it. With no text highlighted, choosing a font changes the whole box. Line height always applies to the box.

Selected words also accept bold, italic, underline and strikethrough. You can combine underline and strikethrough. The lines follow the word’s color and fade with the paragraph. Bullets and numbers follow the color of the first character after indentation. They keep their marker font and stay undecorated.

Select a word and adjust **Letter spacing** to tighten or spread out just those letters. A value of zero restores the font’s spacing. Select the box and change **Letter spacing** to replace all individual spacing values.

**AV** toggles kerning, the spacing adjustments a font makes for specific pairs of letters. Select the entire box to change kerning throughout. Letter spacing stays the same. Select a word and choose **Case** to change its appearance without rewriting its letters. At the caret, case and formatting shortcuts affect subsequent typing. Press Escape to leave text editing and apply a case to the entire box.

Select letters and change **Fill**, **Stroke** or **Stroke width** to style just those letters. Choosing a stroke color on an unoutlined selection starts at 1 px. Set the width to zero to remove the outline. With no text selected, changing a paint field applies that field across the box. **Box** always changes the background. The Resize tool scales inline sizes and outlines along with the box.

## Behavior

The box initially grows as you type. Manually resizing it fixes the box dimensions. A long line can wrap outside the visible selection bounds. See [text shortcuts](../shortcuts.md#text) for inline styling and list nesting.

[All editor tools](../editor.md#design-tools) · [Playback](../playback.md) · [Shortcuts](../shortcuts.md)
