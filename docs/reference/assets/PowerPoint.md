# PowerPoint assets

Import into an empty deck can preserve the source under `assets/<first-slide-uuid>.pptx` with a neighboring JSON index. The index records source identities for writing compatible changes back. Treat it as importer-owned data. Playback uses the converted [scene](../api.md#scene) and [animation](../warp.lisp/index.md).

## Hidden slides

Import keeps every slide in outline order. In a new deck with at least one visible slide, the show starts on the first visible slide and connects visible slides directly. Morph uses those two slides as its endpoints. The last visible slide supplies the final automatic delay. When just one slide is visible, an End marker prevents playback from continuing into hidden slides.

For Morph, matching names beginning with `!!` force a pair. Otherwise, the importer uses shared object identities first, then unchanged positions, then the closest compatible copies by position and size. A changed equation fades out and its replacement fades in unless you force a pair.

Import into an existing deck keeps its pinned markers. If every source slide is hidden, there is no visible starting point and the editor falls back to outline order. Check the route in Practice before sharing.

## Slide transitions

Flash imports as an editable **Flash** transition. When a presentation supplies several versions of a transition, Elucidate uses the first effect it recognizes and keeps the duration of the primary version. For example, an unsupported effect with a Fade fallback plays as a fade.

## Custom shapes

A custom shape can use named measurements to place its points and size its arcs. Import evaluates those measurements at the original shape size. You can edit the resulting Bézier anchors and tangents. Resizing scales the path without recalculating the original formulas.

Labels use the text area defined by the shape. For example, a triangle centers its label in the lower half. The shape’s adjustments and flips move that area, while the letters stay readable. An explicit text box takes precedence. After import you can edit or move the label separately from its shape.

## Shadows, glows and blur

An outer shadow becomes an editable **Shadow** with a color, blur and horizontal and vertical offsets. Import keeps the scale, skew, alignment point and **Rotate with object** setting. Edit them in **Blend and effects**. Glow color includes the original transparency.

One object can have one effect. When the source combines effects, import prefers an outer shadow, then a glow, then a blur. Text uses the first run's effect for the box. A shape split into several paths can cast separate shadows.

## Picture placement

Import fits each edge of an ordinary, standalone bitmap to the nearest pixel on the 1920-pixel-wide slide. Rotated, grouped, cropped and tiled pictures keep their fractional coordinates. You can move and animate pictures by fractions of a pixel after import.

When a picture has unequal margins, its visible area can sit away from the center of the PowerPoint shape. Import rotates and flips the picture around that shape’s center. The selection box fits the visible picture. Resizing it scales the margins proportionally when exporting back to the original PowerPoint shape.

## Picture opacity

Opacity belongs to each picture placement. Successive adjustments of 50% and 80% give 40% opacity in the editor. Editing that value leaves other copies of the picture alone.

## SVG pictures

A rectangular SVG picture can become editable Bézier paths. Supported shapes include paths, rectangles with square or rounded corners, circles, ellipses, polygons and filled polylines. Multiple paths stay grouped. An animation aimed at the picture targets the group’s artwork. The same conversion applies to slide backgrounds.

The picture can have a different shape from its original drawing. With `preserveAspectRatio="xMidYMid meet"`, a wide drawing in a square picture keeps equal margins above and below it. With `xMaxYMin slice`, the right edge stays visible and the left side is cropped. Elucidate applies these settings before the slide’s crop and resize. A picture without a `viewBox` needs a fixed width and height.

Percentage positions and sizes use the original SVG viewBox. Horizontal values use its width and vertical values use its height. A circle’s radius, stroke widths, dash lengths and dash offsets use the diagonal divided by √2. Inside an object-relative clip, percentages refer to the object’s bounds.

If a shape crosses the picture edge or a crop cuts through it, the visible portion becomes an editable path. A clipped stroke becomes an outline, and a gradient keeps its original position. You can move the remaining anchors, but expanding the imported shape won’t reveal the discarded artwork.

Shapes inside one `clipPath` combine into a single visible region, including where they overlap. Nested clips keep only the parts visible through every clip. A clip can use local copies of shapes, fixed coordinates or coordinates relative to the original bounds of a shape or group (`objectBoundingBox`).

A label stays editable when its entire text box fits inside the clip. If a boundary cuts through the box, or the clipping shape itself is text, Elucidate keeps the SVG as one image.

An SVG can use the even-odd fill rule to cut holes in a shape, including a path that crosses itself. The fill remains editable. A stroke on the same path keeps its original route as a separate object.

When an SVG repeats a shape or group with `<use href="#mark">` or `xlink:href`, each visible copy becomes independently editable. Copies retain their position, transforms and inherited colors. Definitions alone do not draw anything. External, circular or missing references and large expansions use the picture fallback.

Solid lines and curves with a uniform width and round joins can retain their stroke controls. Flat and round ends remain editable on open paths. A filled open curve has separate fill and stroke paths so the closing edge stays invisible. Square ends, sharp joins and uneven scaling can produce editable outlines instead. Select the outline to change its fill or reshape its anchors.

Dashed and dotted strokes become editable outlines. The gaps and starting offset are part of the geometry. You can edit the anchors and fill, but changing the spacing requires reshaping the outlines. Dash lengths and offsets can use SVG user units, pixels or percentages. Groups pass these settings to their children. A child can reset the pattern with `stroke-dasharray="none"`.

SVG group opacity applies to separate paths and labels. For example, a label inside an empty border stays editable. A 50% label inside a 60% group has 30% opacity.

The importer checks for space between strokes, inside holes and between rows of text. When it cannot separate the painted areas, it keeps the picture together. Applying opacity twice would darken the overlap.

Solid fills and strokes accept hexadecimal, named, RGB and HSL colors. A shape using `currentColor` takes its own `color` or inherits it from its parent. Repeated symbols can therefore use different colors.

Embedded SVG stylesheets can set the colors, strokes and typography of editable objects. Selectors can match tags, classes, IDs, children and descendants. For example, `.labels > text` styles text directly inside a group with class `labels`. Media queries, interactive selectors and external stylesheets use the picture fallback.

Stylesheet rules override presentation attributes. Inline styles win unless a matching rule uses `!important`. Fill and stroke opacity are preserved separately in the color values. For example, `style="stroke:#123; stroke-opacity:50%"` gives the line a half-transparent stroke.

Linear and radial SVG fills with the inner circle inside the outer circle become editable gradients. You can adjust the colors, transparency and stops in the fill controls. Coordinates can be relative to the shape or use numbers and percentages in SVG user space. Repeating gradients, focal points outside the outer circle, gradient strokes and gradients on rotated or skewed shapes use the picture fallback.

SVG labels become editable text boxes alongside the paths. The box follows the baseline, rotation and reflection of the label. Start, middle and end anchors become left, center and right alignment. The importer reads the first font family, size, regular or bold weight, italic, underline, strikethrough, letter spacing and solid fill. Labels and individual spans use the matching embedded deck font when available, even if a system font has the same name. Font sizes accept user units, pixels, points, ems and percentages. Font substitution can change the width.

A nested `<tspan>` can change the color, family, size or formatting of individual words within one box. A span with its own `x` position starts a separate box. For example, two rows sharing an `x` position can use `dy="1.2em"` on the second row to place its baseline 1.2 times its font size below the first.

Solid text outlines become editable strokes. Nested spans can change the stroke color, opacity or width, or turn the outline off. The imported width includes the picture’s scale.

Stretched labels stay editable. In **Animate**, select the label at keyframe **0**. **Content scale** shows its horizontal stretch. For example, a label at 175% keeps those proportions when its group grows.

Skewed lettering, dashed or gradient text outlines, custom stroke joins, outlines wider than 100 slide units, per-character positioning and labels extending outside the picture use the picture fallback. For SVGs with partially clipped letters or other unsupported features, Elucidate uses the embedded preview when available. A standalone SVG that needs this fallback becomes a PNG. You can still move, crop and animate the picture as a whole.

## Charts

Elucidate uses the values saved with each chart. If a series name, category range or data range has no cached points, it can read a row or column from an embedded XLSX or XLSM workbook. Blank cells keep their positions, including in builds that target individual categories. Import uses saved formula results. It never runs macros, recalculates formulas or opens linked spreadsheets.

### Bars and columns

Two-dimensional bars and columns become grouped rectangles with editable axis labels, gridlines, data labels and legend entries. Import preserves category order, series order, clustering, overlap, gaps, stacking and percentage stacking. Positive and negative stacks start at zero and grow in opposite directions. A reversed axis reverses the displayed order. Explicit value limits clip the bars. When the source leaves the scale automatic, the available space determines the tick interval.

### Lines and areas

Two-dimensional line charts import as editable paths with separate markers and labels. Smooth lines use Bézier handles. A gap in the data can break the path, connect the neighboring points or drop to zero, according to the chart’s blank-cell setting. Stacked area charts close each band along the preceding series. Percentage stacks use each category’s total.

A continuous line normally stays one path. If the show builds by category, the importer splits the path at the data points. Each category then controls its marker, label and the segment ending at that point. Select a segment to edit its knots independently.

### 3D areas, bars and columns

The importer projects the chart into editable paths using the saved rotation, perspective and depth settings. A series or category build targets the corresponding faces together. Editing a face changes that path alone. There is no live 3D camera after import.

Depth, lighting, overlap and label placement are approximate. Shaped columns such as cylinders use flat faces.

### Scatter and bubble charts

Scatter plots pair X and Y values by point index. Connecting lines follow the original point order, even when the path doubles back. Markers and straight or smooth paths are editable separately.

Bubble charts use editable circles. Size can represent area or diameter. Zero sizes disappear, and negative sizes appear only when the chart enables them. Shaded bubbles use a radial gradient. Shading, automatic axis limits and absolute bubble sizes are approximations.

### Radar charts

Each series starts at the top spoke. The order runs clockwise unless the category axis is reversed. Lines, markers, filled polygons, gridlines and labels become editable objects. A category build splits a filled series into sectors. The sector ending on the first spoke belongs to the first category.

Category dates stored as month/day/year with slashes use the chart’s 1900 or 1904 calendar. Other date formats can appear as serial numbers. Automatic grid spacing and label placement are approximate.

### Pie and doughnut charts

Import reads the values and category names saved inside a two-dimensional pie or doughnut chart. It groups the slices with the title, legend and data labels. Select an individual slice to edit its start angle, sweep and inner radius. Slices narrower than one degree use Bézier paths. Doughnuts with multiple series have a separate ring for each series.

### Editing and playback

Builds that identify a series or category target the matching marks and their labels. Editing a label changes its text only. There is no live spreadsheet connection and changing a value in a label does not resize a bar or slice.

Automatic spacing, legend placement, curve smoothing, marker shapes and number formatting can differ. Charts with no saved values in either the chart or its embedded workbook can be missing. Named ranges, formulas that compute a range and unsupported chart types can also leave a chart incomplete.

## SmartArt

When the presentation includes a saved drawing of a diagram, import uses its shapes, pictures and text as an editable group. Each label can have its own position and rotation. A build aimed at the whole diagram applies to the group’s members. A build that identifies a saved shape or its associated data point can target just those layers.

If the saved drawing is empty or absent, Elucidate uses the diagram’s connections to order the items and reconstructs an editable group. It recognizes chevrons, cycles, picture strips, accent processes and organization charts. Other layouts use a row or hierarchy. Check spacing, label alignment and connectors in Practice. These reconstructed layouts are approximate.

Picture strips wrap according to the diagram frame at import. A wide frame can fit multiple pictures per row. A short final row is centered. Each caption remains editable separately from its picture. A build targeting the picture leaves the caption alone. A build targeting the whole entry includes both.

After import, edit the individual shapes and labels like any other group. Changing a label does not rearrange the diagram.

## Theme colors

Import resolves theme colors for each slide. A slide can override its layout’s color map or return to the master’s map. A shape or slide background with its own fill keeps it. Otherwise a reference to a solid or gradient theme fill supplies the colors, including adjustments to lightness, saturation, tint, shade and opacity.

Elucidate reads sRGB, linear RGB (scRGB), hue–saturation–lightness (HSL) and named preset colors. It applies color changes in their saved order. For example, inverting a color before applying a tint gives a different result from tinting it first. These rules also apply to gradient stops and the destination colors of animation effects.

The resulting colors and gradient stops are editable in Elucidate. Changing a fill affects that object alone. Other objects that used the same PowerPoint theme color keep their imported values.

## Motion paths

An empty motion path holds the object at its previous position for the duration of the effect. A second Move command in a path starts a new segment at a different position. The object jumps across the gap without spending any of the build’s time on it. Use [Bend](../../usage/tools/bend.md) to adjust the segments.

Straight moves specified by endpoints become editable paths with two anchors. A move without an explicit starting point begins where the preceding build left the object. A relative move adds to that position. A target offset is measured from the original position. Horizontal percentages use slide width and vertical percentages use slide height.

For example, moving right by 25% twice crosses half the slide. Setting a target offset of 25% on the second click keeps the object in place for the duration of that build.

## Group rotation

A group turns around a shared pivot. Each member keeps its angle relative to the group. If a group starts at 30° and spins by 90°, its angle is now 120°. A subsequent build that sets the angle to 120° holds that pose. Setting it back to 30° turns the group back by 90°.

If a group doubles in size as it turns 90° and only the turn reverses, it returns to its original angle at double size. The next click starts from that pose.

## Grow and shrink

A relative scale multiplies the current size. A target scale uses the original size. For example, a shape 100 units wide that grows to 150 units and then scales to a target of 80% ends up 80 units wide. A relative change of 80% would leave it 120 units wide.

## Letter spacing

When a requested font is unavailable, the editor can use Carlito to display the label. PowerPoint rounds individual character widths. When a label uses Carlito throughout and shares one tracking value, Elucidate measures each run at its own size, weight and slant. For all-caps text, it measures the displayed capitals and keeps the original spelling for editing. It distributes the difference across the label as editable letter spacing. A long title can therefore have a small nonzero spacing value even when the original tracking was zero.

This adjustment covers Latin text and common punctuation. Page numbers contribute the width of their displayed digits. Different requested fonts can share the adjustment when they all resolve to Carlito. Labels that mix rendered fonts or use separate spacing overrides keep their original tracking. When writing PowerPoint paragraphs, Elucidate subtracts the adjustment so it does not accumulate on reimport.

## Kerning

PowerPoint can apply kerning only above a minimum font size. Import checks each run against that threshold, including the size reduction from AutoFit. The result is a [Kerning](../../usage/tools/text.md) setting on the box or the selected letters. It stays on or off when you resize the text.

## Effect timing

A single emphasis can change a shape’s fill, outline and text color on one click. The fill and outline share the shape’s animation link. The text has its own link, so it can start later. For example, if both links last one second and the text starts 250 ms later, the build finishes after 1.25 seconds.

An image filter without an opacity switch keeps its interval and leaves the object unchanged. A transparency switch sets the object’s opacity directly. **Hold** and **Freeze** also set its resting opacity on the keyframe. **Remove** restores the previous value. For example, a 40% object briefly set to 10% returns to 40%. Edit the interval on the [emphasis marker](../../usage/tools/emphasis.md) and the resting value in Properties.

For a scale, rotation, motion path, color change, blink, temporary opacity change or visibility effect, the effect delay starts at the trigger. A delay on the action itself runs at the effect’s speed. For example, at 200% speed a 500 ms action delay takes 250 ms. A separate 100 ms trigger delay still takes 100 ms.

Elucidate shows the resulting duration on the link or emphasis marker. A 600 ms action at 150% speed inside an effect at 200% speed takes 200 ms. Changing that duration replaces the combined timing. Fly, Zoom, Peek, Spiral and Stretch can use several commands for position, size and masking. When those commands share the same timing, they count as one action. A separate instruction that shows or hides the object does not set the duration. A standalone Appear or Disappear keeps its delay and cuts instantly.

For example, a 250 ms fade that reverses and repeats twice takes one second, plus any delay. A one-second repeat limit on that fade gives the same two cycles. If both a count and a duration limit are present, the earlier limit wins. A partial cycle holds the sampled angle, scale, position or whole-object appearance for the next click. For example, a wipe stopped halfway stays clipped when the object rotates. Indefinite repeats and staggered text can differ from PowerPoint. Actions on the same click share the earliest start, with later starts stored as offsets. The animation link carries the easing, repeats and reversal. A complete reversed scale returns to its starting size before the next build.

A motion path can repeat coordinate pairs for consecutive lines or control point sets for consecutive curves. A segment with no travel adds no waypoint. A curve that returns to its starting point still draws a loop if its controls leave that point. If the whole path stays still, its build keeps the original timing.

When a move and an emphasis effect on one object start or finish at different times or use different easing, the [emphasis marker](../../usage/tools/emphasis.md) keeps its own timing. Both play on the same click. You can change the marker’s offset, duration or easing independently of the motion path.

## Paragraph visibility

When a text box has both whole-box and paragraph builds, whole-box entrances reveal every paragraph and exits hide every paragraph. A later build can reveal just one paragraph. For example, hide a list, reveal the second item, then reveal the whole list. The second item stays visible while its neighbors appear. Manual line breaks stay with their paragraph.

PowerPoint counts character positions from zero. The end position is the first character left unchanged. For example, positions 1 to 3 in **ABCD** affect **BC**. Equal positions select nothing. The same rule applies to fades, colors and formatting.

A range covering complete rows uses paragraph visibility. A range ending at a paragraph break leaves the next row alone.

If a range covers only part of a row, visibility builds for that label use [inline fill and stroke colors](../layout.lisp/Typography.md) with transparency. The letters keep their space and the background stays visible. An entrance restores each character’s color. A later whole-label exit also hides those characters. For a fly or wipe, the affected letters move or reveal together while neighboring words stay in place. Word and character delays split the movement into separate units.

## Animated text formatting

An instant color switch uses **Cut**. Shape fill and outline switches change the shape. Text color switches apply to the targeted characters, so a whole label can turn blue and one word can turn red later on the same click. Earlier formatting, such as bold, stays in place.

A font family, bold, italic, underline or strikethrough switch changes the targeted text on its build. Font changes use the slide theme and embedded fonts just like the original text. A switch can affect a full label, a paragraph or a character range. The other characters and the shape behind the label keep their styles.

When one effect sets several text styles, they share a click. Overlapping ranges combine their styles. Separate labels can have different delays. [Successive text styles](../warp.lisp/Timing.md#successive-text-styles) appear as separate keyframes. The first keeps the trigger. Later changes advance automatically. If a switch falls during a forward path, a repeat or a round trip, Elucidate splits the path at the switch and keeps both sections editable. A moving label changes style where the sections meet. For example, a bold switch 250 ms into a one-second path gives you 0.25 s of movement, then 0.75 s with the new weight. Both sections follow the original curve with sampled pacing.

A whole object can fade in or out while text changes style on that object or another label. For a linear fade, each switch creates an editable opacity value. For example, if a picture fades from hidden to 60% opacity over one second, a switch a quarter of the way through lands at 15%. The fade continues automatically to 60%. When a switch falls during acceleration or deceleration, each section keeps its part of the [Smooth curve](../warp.lisp/Timing.md#smooth-curve-range).

When a text style changes during a repeating fade, each pass becomes editable. A forward repeat resets visibility with an automatic cut. A reversing fade retraces the previous pass. A linear fade that stops halfway through a pass keeps half the object’s original opacity. A smooth fade stops at the opacity reached on its curve. These keyframes share one click. A repeat without a simultaneous formatting change stays on one link.

A timed hold can span several style switches. A round trip keeps its turnaround as an editable waypoint unless the switch falls exactly there, in which case the turnaround becomes the shared keyframe.

For example, a one-second curve repeated 2.5 times restarts at 1 and 2 seconds and stops halfway through its final pass at 2.5 seconds. A style change at 1.25 seconds keeps the first restart in the first section, and the second restart in the second section.

A single object can spin while following the path, or a second object can spin alongside it. A switch during the spin preserves the signed angle and both timings, including changes of speed. For example, if a one-second path ends during a 1.2-second spin, the last 0.2 seconds of rotation continue in place.

A single formatting change can share a link with a repeating spin. When several changes or a simultaneous motion path require intermediate poses, each turn becomes a separate editable link. A forward repeat resets the angle with a cut while the object continues along its path. A reversing spin turns back to its starting angle. If the last turn ends early, the object holds the angle it reached.

When a group turns, its members follow arcs around the same center. A text switch adds a keyframe at the point each member reaches. For example, a label can turn bold halfway through a spin without interrupting the turn. If the group moves along a curve, a repeated turn starts around the center the group has reached.

When a text box fades in or out by word or letter, a formatting change can land partway through the fade. The next keyframe continues from the same point. Letters already fading keep their progress and later letters still start on time. You can edit each section with [Fade from and Fade to](../../usage/playback.md).

For a single text box, each pass includes every delay between letters or words. For example, four letters fading for 0.4 seconds each, starting 0.2 seconds apart, finish in one second. Two passes take two seconds. A return pass starts with the last letter. A formatting switch during either pass keeps its original time.

When a filled shape fades by word or letter, its background fades first. The text starts on an automatic keyframe after the preceding effects finish. One click plays both. You can edit the two durations separately. A fade without a word or letter interval changes the background and text together.

A whole-object text build fades the full label, even when the effect names a paragraph or a range of characters. For a paragraph build, only the selected lines count toward the duration. If the middle line of a three-line text box fades in, the first and last lines stay in place. A formatting change at 0.25 seconds takes effect then, even if the middle line is still fading.

A fade can also affect just a few letters. If bold turns on halfway through, those letters keep fading. The surrounding letters retain their colors. The fill and stroke at each keyframe stay editable.

A fade shared by several layers can still delay a formatting change. When one effect targets a whole shape and another targets individual letters, PowerPoint can skip the shape’s formatting change or extend the fade to more letters. Elucidate applies each effect to its specified range.

Repeats that would expand to more than 4,096 segments stay on their original clock.

If the switch shares a click with a spin or temporary opacity change, it keeps its own start time and stays applied when the other effect reverses. You can edit the resulting formatting in Animate. A switch with a letter or word interval uses [formatting steps](../warp.lisp/Timing.md#formatting-steps). Elucidate includes the delay before the last switch in the link duration. It preserves reverse order. A word here is a continuous stretch of non-whitespace characters, so word breaks can differ in scripts without spaces.

An unsupported emphasis keeps its click in the sequence and leaves the object visible if it was already visible.

## Animated text color

A font color effect can target the whole label, a range of characters or one or more paragraphs. A manual line break stays inside its paragraph. Each word starts from its own color and keeps its other formatting. Later builds inherit the resulting colors unless the effect reverses.

## Mixed-script text

A single text box can use different fonts for Latin, East Asian and complex scripts. Select the characters to see or change their font. For example, in `A🙂東京あبِB`, the Japanese letters and the Arabic letter with its vowel mark can each have their own font. Editing either range leaves the surrounding text in place.

Import reads the `latin`, `ea` and `cs` font settings. When a theme leaves its East Asian face blank, the language of the run helps choose a regional font for Han characters. Japanese and Korean use the Japanese and Hangul theme entries. Traditional Chinese uses the traditional entry for `zh-Hant`, `zh-TW`, `zh-HK` and `zh-MO`. Other Han text defaults to the simplified entry.

The importer also recognizes Arabic, Hebrew, Thai, Devanagari, Bengali, Tamil, Telugu, Kannada, Gujarati, Malayalam, Gurmukhi and Khmer. Other scripts use the Latin setting. If a requested font is unavailable, the font picker retains its name. The substitute may have different metrics.

## Embedded fonts

When a presentation includes an installable TrueType or OpenType face, Elucidate keeps its original bytes in `assets/<uuid>.fntdata`. Choose a family marked **Deck** in the font picker to use it elsewhere in the deck. Copying formatted objects to another deck carries the referenced faces with them. HTML embeds those faces for offline playback. PDF export embeds a subset of each face used for [selectable text](../../how-to/import-export.md). A subset contains only the glyphs used in the export. Native PPTX export can include the original font parts.

Each part can contain a raw font or an uncompressed Embedded OpenType envelope up to 64 MiB. Compressed, protected, origin-bound and restricted faces are skipped. A subset can lack characters you type later. Keep the files alongside the [typography references](../layout.lisp/Typography.md) even if you remove the original presentation.

## Fitted text

A manual line break inside a bullet adds a row to the measured box. Both rows stay together for paragraph builds. A slide number inside a label uses its displayed digits for measurement. Text after the number keeps its own formatting when the number changes.

For text boxes using normal AutoFit, import applies the saved font scale to each run and subtracts the saved line spacing reduction from percentage spacing. For example, 25 pt text scaled to 92% becomes 23 pt. With 100% single spacing and a 20% reduction, the editor shows a line height of 96% because single spacing starts at 120% of the font size. Fixed point spacing keeps its explicit distance.

The resulting text remains editable. When a PowerPoint export replaces AutoFit with explicit sizes after a formatting edit, it writes the reduced spacing too.

## Font substitution

When a requested typeface is unavailable, Elucidate uses the bundled Carlito family. The [font reference](../layout.lisp/Typography.md) retains the requested name for editable text and individual runs, including on slides rebuilt for PPTX export. Open the deck on a computer with that font installed to use it. Older imports saved as Carlito lack this information. Import and PPTX export wait for the regular, bold, italic and bold italic faces before measuring text. For left-aligned, automatically wrapped text, a substitute can fit an extra word at the right edge. If rounding the available width down to the nearest whole point changes a break without changing the block height, the imported box can narrow by less than one point. The text stays editable and reflows when resized. PPTX export writes the displayed letter spacing, including Arial’s default of 1/80 of the font size. Explicit zero spacing stays zero. A substitute font can still change line breaks.

Text outlines remain editable on PPTX export, including hollow letters with a transparent fill. The outline follows the letters independently of the box border. Individual words can have their own outline color, opacity and width. A word without an outline inside an outlined label keeps its zero stroke width.

For a single-line Calibri or Carlito label, smaller text in the same font shares the main text’s baseline. For a top-aligned, single-spaced label, the first baseline can shift up by less than one pixel in slide coordinates to account for fractional font measurements. Mixed-size paragraphs keep their original line spacing. A single line in one size that includes emoji reserves extra space below the baseline. At 28 pt and 95% spacing, a top-aligned label with emoji has its baseline 24 pt below the top inset. Carlito aligns color emoji with the surrounding letters. Joined emoji stay together, and a text presentation selector keeps the ordinary baseline. The emoji design depends on the system font.

Wrapped text keeps the authored percentage spacing. At 28 pt and 95% spacing, the distance between lines is 28 × 1.2 × 0.95 = 31.92 pt. Elucidate shows **Line height** as 114%. PowerPoint can round individual baselines to whole points in print, so a printed copy may differ slightly from playback. Fixed point spacing stays unchanged.

## Editable equations

Angle brackets, floors, ceilings and double bars can grow with their contents. For example, `\left\langle x\middle\Vert y\right\rangle` keeps **x** and **y** as separate editable arguments when you export to PowerPoint. Use the same separator between each pair of arguments. For a one-sided expression, use `\left.` or `\right.` on the open side.

A four-sided equation border becomes `\boxed{x}`. The outline stays open around the expression as you edit it. Partial borders and strikes keep their direction. For example, `\enclose{bottom right horizontalstrike}{x}` draws the bottom and right edges and crosses out **x** horizontally. The four edges and four strike directions can be combined. A single rising diagonal uses `\cancel`, a falling one uses `\bcancel`, and both together use `\xcancel`.

Invisible terms keep their spacing. For example, `a\hphantom{w}b` leaves a gap the width of **w** between **a** and **b**. Use `\vphantom` for height only or `\phantom` for both dimensions. Visible terms can use `\smash` to ignore their height or `\rlap` to occupy zero width. These commands export as editable Office Math when the slide supports editable export.

Fraction bars, barless stacks, inline slashes and raised fractions stay distinct when you edit the LaTeX. A raised fraction uses a superscript and subscript around a slash, so spacing can differ. Left-hand indices stay before their base. Hidden root degrees and hidden operator limits stay out of the expression.

Office Math accents stay attached to the expression beneath them. For example, a vector arrow becomes `\vec{v}` and a double dot over a subscripted variable becomes `\ddot{{x}_{i}}`. Editing the variable keeps the accent. Hats, tildes, checks, breves, acute and grave accents, single through quadruple dots, and bars above or below an expression also convert to editable LaTeX.

Grouping braces become `\overbrace{…}` or `\underbrace{…}`. For example, you can change `\underbrace{\mathbb{R}}` to `\underbrace{\mathbb{Q}}` and keep the brace and double-struck lettering. Script, Fraktur, sans-serif and monospace letters also keep their math alphabet. Other grouping marks appear above or below the expression and may differ in width.

Some PowerPoint previews draw a prime (′) as a short apostrophe (’). Elucidate checks the editable formula and restores a single prime when it can identify each symbol separately and there is room to move the adjacent symbols. Adjacent symbols can share an edge if their strokes stay separated by a clear gap. If the strokes overlap or the correction would clip the formula, the preview keeps the original mark. Double-click the equation to inspect its LaTeX.

A label above an equation can use a different font from the formula. If that font is missing, Elucidate can substitute Carlito for a single unwrapped, left-aligned label separated from the formula by a clear gap. It preserves the equation artwork below the gap. Both lines remain editable as one math object.

A single line can also end with ordinary text after a parenthesized equation. When the text font is missing, Elucidate can redraw the trailing label if the picture has a matching pair of parentheses and a clear gap before the label. The formula keeps its original appearance. If the boundary is ambiguous, Elucidate keeps the complete picture. Editing the math source typesets the entire expression again.

## Original presentation and index

Keep the PPTX and JSON files together. An unchanged export can reuse the package, including notes and hidden content. Compatible edits can update [presenter notes](../notes.org/index.md), source runs, transforms, colors or effect timings. Changing the transition type, direction, split orientation or wheel spoke count can preserve the original slide objects and builds. PowerPoint applies one Morph unit to the entire transition. Set every linked text pair to the same unit (text box, word or character) to change it while keeping the original builds. PowerPoint uses its own easing and object matching for native transitions. Use HTML to keep custom curves and explicit Morph pairs. On the final slide, **End after** sets the automatic advance. Clearing it restores manual advance.

Reordering intact shapes or groups keeps their native IDs and timing targets. A label and its backing shape can share one ID. Keep them together in the stack. Deleting a whole shape can preserve the rest of the slide if no animation or connector references it. Splitting a group across other layers or removing a target can require rebuilding the deck. A preserved package can still include unused media after deleting a picture.

Letter spacing can vary within a single text box. Select a word and adjust **Letter spacing** to edit that range. PowerPoint stores the adjustment in hundredths of a point. Converting between slide units and points can round the value.

List text inherits formatting at each of the nine paragraph levels. Local settings take precedence over layout, master and presentation defaults. A first paragraph with explicit `buNone` suppresses inherited bullets. Each text box shares the first paragraph’s marker style, font, alignment and gap. Mixed marker styles and irregular indents can change on import. PowerPoint stores the marker placement as a hanging indent, so **Auto** can reopen as a fixed alignment.

Pictures with rectangular or rounded corners retain their crop, fill, outline and corner radius as editable properties. PPTX stores the radius in increments of one hundred-thousandth of the shorter side, up to half that side. A round trip can shift the curve slightly.

When rebuilding a slide, unclipped frames export at their current layout positions. Each frame background is an editable rectangle with its own corner radius. PowerPoint groups preserve the nesting of contiguous members. An independently animated child can split the group. A visibility build on the entire frame targets the group and keeps individually hidden children out of the presentation. When a frame and a child have separate visibility steps, the affected group splits into editable shapes. Each step targets the members whose visible state changes. Hiding and showing the frame again preserves a child’s own hidden state. A step with no visible change can still cause export of the final pose without builds. Clipped frames can require a rendered slide.

Objects introduced under a keyframe in [slides.org](../slides.org/index.md) appear on that build even without a separate visibility change in [warp.lisp](../warp.lisp/index.md). Explicit entrance timing takes precedence.

When an object fades while it moves along a path, grows or changes RGB color on the same clock, a rebuilt slide keeps both effects on one click. A simultaneous spin can have its own duration and offset.

For a Smooth build with a custom curve range, PowerPoint export keeps the duration and the fractions spent speeding up and slowing down. PowerPoint starts acceleration at rest and finishes deceleration at rest, so a cut partway through a ramp can change the speed at the join. HTML preserves the original curve range.

Structural changes, unsupported formatting or separate builds can require flattened export. For example, a build that ends partway through a wipe can export as a picture of that moment. Check the result before distributing.
