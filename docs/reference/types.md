# Data types

Names in these tables use the [Lisp file syntax](storage.md#lisp-data-syntax). The links lead to individual value definitions. For complete file structures, see [Deck format](storage.md).

[Animation](types/Animation.md) · Sequences give ordered destinations for each owner. Transitions are keyed by destination, initial owner or slide-link UUID.

[Box](types/Box.md) · Top-left point plus width and height before rotation. The slide supplies the origin for free children. Flex positions are solved in slide space.

[Bullet](types/Bullet.md) · One marker style applies to all paragraphs in a box. The none value disables markers. List indentation still belongs to the text.

[Camera](types/Camera.md) · Screen position equals world position times zoom plus X and Y. Valid zoom ranges from 0.025 to 8.

[Cap](types/Cap.md) · Open path endpoint style. Start and end follow drawing order. The default is flat.

[Cap Size](types/CapSize.md) · Cap width and length can vary independently. Each accepts small, medium or large using its abbreviated value.

[Circular Arc](types/CircularArc.md) · Start is 0–360 degrees. Signed sweep has magnitude 1–360 degrees. Ratio is the inner radius as a percentage from 0 to 99.

[Connection](types/Connection.md) · Target equals source times factor plus offset. The default factor is one. A missing target property uses the source path.

[Drawing Tool](types/DrawingTool.md) · The drawing tool determines which path topologies are valid. Only pen paths may close.

[Gradient](types/Gradient.md) · The main fill or background supplies the base color. Stop offsets are ordered from zero to one. Angles use degrees.

[Image Crop](types/ImageCrop.md) · Insets use fractions of the source image. Opposite edges must sum to less than one. Negative values add space.

[Image Tile](types/ImageTile.md) · The box describes one cropped repeat in local slide units. Width and height are positive. Each flip reverses alternate columns or rows. Disable tiling to keep the settings without repeating the image.

[Insets](types/Insets.md) · Four distances in logical units, ordered top, right, bottom, left. A zero tuple leaves the box unchanged.

[Keyframe](types/Keyframe.md) · One destination in timeline order. Delay is in seconds from 0 to 86400. Automatic starts without a click.

[Knot](types/Knot.md) · Anchor coordinates are normalized box fractions. Handles are offsets from the anchor. Missing incoming handles reflect the outgoing handle.

[Layout](types/Layout.md) · Flex layout defaults to a row with start justification and stretch alignment. Gaps, padding and radius use logical units.

[Math Artwork](types/MathArtwork.md) · Optional equation preview. The rectangle uses fractions of the equation box. A changed expression or fill invalidates the stamp.

[Mode](types/Mode.md) · Fill distributes available space by weight. Fixed uses the basis dimension. Hug follows intrinsic content where available.

[Morph](types/Morph.md) · Match the preceding pose of the source to the incoming pose of the destination. Copy keeps the source visible. Anchors pair source and target indices.

[Object Style](types/ObjectStyle.md) · Paint uses hexadecimal RGB or RGBA strings. Stroke width ranges from 0 to 100. Text requires typography and supports a separate box background.

[Path Content](types/PathContent.md) · An open path needs two or more knots. Closed paths require three or more. A line has exactly two knots without handles.

[Pin](types/Pin.md) · Position of a property control relative to the object. Start identifies the first keyframe or the owner for frame zero.

[Point](types/Point.md) · X increases rightward and Y downward. Use finite logical units. A slide child stores a local point.

[Pose](types/Pose.md) · Rotation uses degrees, opacity and paragraph visibility use fractions. A missing show flag defaults to visible.

[Sizing](types/Sizing.md) · Child dimensions are independent per axis. Bases use logical units. A default fill child has weight 1.

[Slide Effect](types/SlideEffect.md) · The kind selects the transition. Additional direction, orientation, variant and spoke fields apply only to relevant effects.

[Text Run](types/TextRun.md) · Start is inclusive and end exclusive, in UTF-16 code units. Keep runs sorted and disjoint. Missing values inherit the base typography.

[Text Steps](types/TextSteps.md) · Reveal text or switch formatting by word or character. Offsets are UTF-16 boundaries. Interval sets the fraction of progress between starts. Fade range selects a section of a whole text box’s fade.

[Timing](types/Timing.md) · Duration and offset use seconds. Ease selects the interpolation rule. The curve is the pair of cubic control points in normalized time and value coordinates.

[Typography](types/Typography.md) · Size uses logical units. Line height is a percentage. Letter spacing and bullet gap use logical units. Unspecified bullet gap defaults to half the font size.

[Waypoint](types/Waypoint.md) · At is a fraction from zero to one. X and Y are offsets from straight travel. Pace samples encode normalized progress.

[Blends](types/blends.md) · Blend modes composite an object against the artwork behind it. The ordinary mode is normal.

[Effects](types/effects.md) · Surface treatments use the style blur and depth controls. The default has no effect.

[Slide Effects](types/slideEffects.md) · Supported whole-slide transition names. Directional variants use SlideEffect.

[Stroke Joins](types/strokeJoins.md) · Stroke joins control the outer corners of paths and rectangles. The miter limit determines when a point becomes a bevel.
