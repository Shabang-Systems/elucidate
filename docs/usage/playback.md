# Playback reference

## Animate controls

### Keyframe

A **keyframe** saves how the slide looks at one moment. Each numbered circle shows one keyframe. **0** is the initial state. Click a number to show it. Click **+** to insert a keyframe after the current pose. With nothing selected, **Shift+Right** also inserts a keyframe. **Right** moves to the next pose or adds one if you’re already at the end. With artwork selected, arrows nudge it instead.

Blank keyframes stay in the deck. To remove one, click its number and press Delete. Select **0** and press Delete to make keyframe 1 the opening pose. Its incoming transition disappears. Later keyframes keep their order. A slide with no later keyframe keeps its opening pose.

![Timeline with keyframe 1 selected](../assets/controls/timeline.png){ width="214" }

### Interval

An **interval** is the short line between two numbered circles.

![Name, On click and Delay in the interval controls](../assets/controls/interval.png){ width="238" }

Click the interval before a keyframe to edit its **Name**. Press **Enter** to save it or **Escape** to restore the previous name. Hover over the keyframe number to see the name.

The short timeline segment leading to a keyframe controls **On click**, **Automatic** and **Delay** in seconds. A small dot above a number marks a click. Drag across an interval to scrub. Double-click to insert a sampled pose on an ordinary slide timeline. Splitting a motion path keeps both sections editable. Repeated passes become individual segments. Each forward repeat jumps back to its starting point. A round trip follows the curve back. If the final pass ends partway through, the object stops there. The first section retains the trigger and the second starts automatically. Elucidate samples the original easing into each section’s pace, so a curved path can show **Linear** while its speed still varies.

An object or group can spin as it moves. If you split a path during a constant-speed spin, the direction and number of turns stay the same. Group members keep turning around their shared center. A spin that starts later or finishes early keeps its timing. When you split a **Smooth** spin or fade during acceleration or deceleration, each section keeps its part of the speed curve. The object continues through the new keyframe at the same speed.

On a slide connection, **Delay** waits before starting the build. **Offset** delays the transition within that build. For a non-cut transition, **Cycles** and **Auto-reverse** control repetition and return within the duration.

### Play and pause

Space previews the next interval. Automatic intervals follow until a click is required. Play on the last pose restarts from the first interval. Pause preserves the current fraction. The toolbar button labeled **Practice** opens a preview in the editor window.

### Show shadows

The overlapping dots toggle earlier positions. The previous pose is more prominent than the one before it. Shadows are editor aids. The audience sees only the playback result.

### Visibility

Choose [Visibility](tools/visibility.md) and click artwork to show or hide it. You can also select artwork and toggle **Visible**. **Delete** in Animate hides artwork at the current pose. A faint outline remains until the object is shown again.

Hover over a child to see its containing groups and frames. Click a name in the breadcrumb to select that level, or to toggle it with Visibility active. A hidden frame masks its children while retaining their visibility settings. Showing a group restores the members hidden together on the most recent hide step. Individual hides made on that same step are included.


### Appear and Disappear

A list item moves with its marker, including when the text wraps. A paragraph wipe starts at the measured edge of the marker. When you change **Bullet alignment** or **Bullet gap** between linked lists, **Move** carries the marker to its new position.

Click the object’s animation anchor or motion arrow to set **Appear** and **Disappear**. When a textbox appears from nothing, the first visible frame already has the final words, font, color, position and effects. Only opacity changes. This also applies when the first bullet appears in a fully hidden list. A change to visibility alone defaults to **Cut**. Choose an easing with a duration to see the effect unfold. Available presets include the following families.

| Family | Choices |
| --- | --- |
| Basic | Instant, Fade, Typewriter, Draw, Scale, Dissolve |
| Directional | Wipe, Crawl, Peek or Fly from a side. Fly also offers corners |
| Size and rotation | Faded Zoom, Zoom at 67%, 133% or 400%, Zoom from the slide center or bottom, Stretch, Swivel, Spiral |
| Patterns | Blinds, Random bars, Strips, Checkerboard, Wedge, Wheel with 1, 2, 3, 4 or 8 spokes |
| Opening and closing | Inward or outward Plus, Box, Circle, Diamond and horizontal or vertical Split |

### Motion path

The line from an earlier position to the destination opens the movement settings. **Bend** edits its geometry. Turn on shadows and select the destination if a movement is difficult to find. Spatial shape and timing are separate.

### Connect

[Connect](tools/connect.md) · <kbd>C</kbd> · Link objects or measurements.

### Easing and duration

![The motion path panel shows Duration in seconds](../assets/controls/motion-timing.png){ width="254" }

A link’s **Duration** sets its running time in seconds. **Cut** is instantaneous. **Linear** advances uniformly. **Ease**, **Ease in** and **Ease out** change speed. **Smooth** controls acceleration and deceleration, **Bézier** exposes the timing curve and **Spring** provides spring motion. **Glide** accelerates early and settles gradually. **Quadratic** accelerates and decelerates symmetrically. The longest participating track determines when the next automatic interval can begin.

Additional controls depend on what changes in the link.

| Control | Meaning |
| --- | --- |
| Transition · Rotation | Switch between independently timed tracks when the object has both |
| Color space | RGB or Oklab for a changing fill, background or stroke. Choose RGB to blend between inline text colors. |
| Format | Apply a text entrance, exit or inline formatting change together, by word or by character. **Interval** sets the gap between starts as a percentage of one pass. **Reverse order** starts with the last unit. |
| Fade from, Fade to | Choose which part of a word or character fade plays on this link. Both percentages measure progress through the entire fade. |
| Offset | Start time within the interval when it contains offset tracks |
| Cycles | Total passes within the track’s duration, including the first. Enter **1.5** to play once and stop halfway through the next pass. A linear fade from hidden to fully visible then stays at 50% opacity through the next move. A wipe stops with half the object revealed. |
| Auto-reverse | Return to the initial value in each complete cycle. A reversing entrance ends hidden and a reversing exit ends visible. |
| Smooth start · Smooth end | Percentages of the full curve spent accelerating and slowing down. Their sum cannot exceed 100%. |
| Curve from · Curve to | Portion of the Smooth curve to use over the link’s duration. The default is 0% to 100%. |

For example, set **Smooth start** and **Smooth end** to 50% each. Set **Curve from** to 50% and leave **Curve to** at 100%. The object starts moving at full speed and slows to a stop. It still travels all the way to its destination.

### Text transition

To reveal a line one word at a time, turn on its visibility in the destination keyframe. Open the text link, set **Appear** to **Fade**, then choose **Format → Word**. With a two-second linear link and **Interval** at 25%, the three words in “Go by train” start at 0, 0.5 and 1 second. The line keeps its layout. Choose **Together** to return to a single fade.

Inserting a keyframe during a **Linear** or **Smooth** word or character fade splits the fade across two links. The first link’s **Fade to** matches the second link’s **Fade from**. At 40%, the next link resumes with the same words partly visible. For a paragraph fade, the other paragraphs keep their visibility. If only part of a line fades, double-clicking the timeline preserves each letter’s color and opacity at that instant. You can adjust **Fade from** and **Fade to** on either link. A line break adds no delay between letters. Changing visibility at a keyframe clears its partial fade.

With **Auto-reverse**, the last letter to appear vanishes first. If **Cycles** ends partway through a text fade, each letter keeps its own opacity through the next move.

For a change to part of a text box, **Format** counts the affected words or characters. Unchanged words between two edited spans take no time. Changing from **Together** to **Character** on a two-letter reveal gives you two starts, even in a long sentence. **Word** is unavailable when only one word changes.

**Move** matches units such as words or characters. Unmatched words fade in or out in place. When one endpoint of a Move link is empty or hidden, the visible object fades in place for the full interval. If you use Show or Hide alongside a motion path, spin, growth or color effect on the same object, the fade follows the animation. **Content** matches by value, **Position** by order.

**Morph** changes outlines. **Crossfade** blends two objects in place. Where both objects are opaque, the slide stays covered throughout the fade. The same holds when **Move** blends pictures, letters or text box backgrounds.

**Typewriter** reveals text progressively. The **Unit** menu offers Textbox, Paragraph, Line, Word, Character, Glyph and Custom when the selected method supports it. Choose **Manual** to supply anchor pairs in reading or drawing order. In the panel, the first unit is 1. For example, **2 → 3** matches the second source word to the third destination word in Word mode. Changing the method, unit or match setting resets the pairs. **Keep source** retains the source when the linked objects are distinct.

### Emphasis

[Emphasis](tools/emphasis.md) · <kbd>E</kbd> · Highlight an object during a keyframe.

### Handle

[Handle](tools/handle.md) · <kbd>A</kbd> · Attach a control point.

### Measure

[Measure](tools/measure.md) · <kbd>M</kbd> · Constrain distance and angle.

## Slide connections

### Start and end

The triangle selects the first slide and the square selects the end. With no pins, start follows outline order. End follows the longest route from the start, or the last slide if there are no links. Pins are independent. An end slide plays all its keyframes before stopping.

### Connector

![Slide transition controls](../assets/controls/connector.png){ width="238" }

In Design, hover over a slide to see its incoming and outgoing arrows. Both stay visible across empty canvas until you hover over another slide. Move along an arrow and click it for its trigger, delay, transition, easing, duration and **Disconnect slides**. Use **View → Slide Connections** to show all arrows. The sparkles button opens an A/B timeline for matching artwork across slides. A is the outgoing state and B the incoming one. Additional keyframes belong on the individual slides.

Choose **Transition → Push** and a direction to move both slides together. **Left** moves the outgoing slide left and brings the next slide in from the right. Choose **Easing → Linear** for constant speed. **Cut** switches slides instantly unless **Through black** is enabled.

**Flash** briefly brightens the outgoing slide and restores the incoming slide’s colors. **Newsflash** spins the next slide into view. To avoid a bright flash, choose **Fade** instead.

Changing a timed transition keeps its duration. If its easing is still at the default, the next effect uses its own default. A custom curve stays in place. Switching from Cut to a timed effect starts at 0.6 seconds. Switching to Morph enables staggered fades for unmatched objects. The previous object matches remain available.

With **Morph**, visible images that use the same asset on both slides move and resize together. Explicit links take priority. Repeated copies pair in stacking order.

### Page order

With no connectors, playback follows the outline from the start. Once a connector exists, the player follows explicit links. A Start slide without an outgoing connection is a one-slide show if there are connections elsewhere. Playback never follows links out of End. Practice, the presenter and exports include only reachable slides. The page field shows **1** at the start and one more than the shortest number of links to any reachable slide. Two branches can share a page number. A slide without a route from the start has a blank field.

### Branch

At a slide with several exits, **Tab** cycles the next destination in outline order. Advance confirms it. Automatic playback waits for a choice when several routes are available. Previous follows the path you actually took.

## Presenter

### Audience

Press **Cmd+Enter** on macOS, **Ctrl+Enter** on Windows or **F5** to open **Practice**. Press the same shortcut again to save any pending presenter notes and return to the editor.

In Design, Practice starts on the slide with the largest visible area. If the slide under the pointer has at least 90% as much area in view, it takes priority. With no slide in view, Practice opens at Start. In Animate, it opens the active slide.

Practice, HTML playback and recordings show translucent slide backgrounds over white. Artwork outside the slide is clipped. During whole-slide effects such as Fade and Push, the outgoing slide fits inside the new slide without stretching. In fullscreen playback and recordings, any extra space around the slide stays black.

The list on the left starts at Start and groups slides by distance from it. Ties follow outline order. Click a thumbnail to jump to its first pose and pause automatic playback. **Previous** takes you back to the cue you left. Use the top-left button to hide or reopen the list.

The dot beside the slide name is red during a delay or transition and green when playback settles. Full screen hides it.

Practice preloads upcoming images. The HTML player prepares the whole show before the launch screen appears, including images used only during transitions or on alternate routes. Large shows can take longer to open and use more memory.

If you open Practice on the last slide, press Left to see the preceding slide’s final build. Practice uses the shortest route from Start to the opening slide, breaking ties in deck order. If the opening slide is outside the route, Practice opens at Start.

Use the controls below the slide to restart, step through cues, choose an exit, export or enter full screen. Advance with a click, Space or Right. Advancing while a transition runs finishes it, including on the last build. Route selection becomes available once the transition finishes. Previous returns to the preceding cue and pauses automatic advance for review. **B** toggles blackout. **Home** restarts the deck. Escape leaves full screen. Press Escape in Practice to return to editing.

### Presenter notes

Type in the **Presenter notes** box below the controls to save [notes for this slide](../reference/notes.org/index.md). Automatic advance pauses while you type. Escape leaves the notes field. Full screen hides the notes.

### Presenter window

![HTML player with Presenter view turned off](../assets/controls/launch.png){ width="320" }

The HTML launch screen shows the title and the path of the open HTML file. Hover over a shortened path to see it in full. The slide grid scrolls. Each thumbnail shows the first build. **Presenter view** defaults to **Off**, so **Present** opens only the audience view. Choose a layout to open a second window. When the show contains notes, select **Presenter notes** to display the current slide’s notes in the presenter window or recording preview. The setting starts off. Notes stay out of the audience view and MP4. The exported HTML still contains the notes.

The presenter starts with the slide list closed. Use the top-left button to open it. Clicking a thumbnail immediately shows that slide’s first pose to the audience. **Previous** returns to the cue you left. Clicking the current slide’s thumbnail while already at its first pose adds no history entry. From a later build, the same click goes back to the first pose and **Previous** restores the build you left.

The dot beside the timer is red during a transition, including its delay, and green when playback settles. Only the presenter sees it. In an exported HTML player, choose **Current**, **Current and next** or **Next** before presenting. The next preview can be the next build of the same slide. Pause and reset affect the timer independently of playback. When you reopen the presenter window during a transition, the current preview joins the audience at the same frame. The timer keeps counting unless you paused it. Starting a new show resets the timer.

### Recorded HTML playback

Open the HTML file in a text editor to see the Elucidate wordmark and a short description at the top. The source comments explain what each bundled component does and include its license. The player controls use system fonts.

The HTML file includes pre-rendered vector frames for every slide, build and connection. When a picture moves past another layer, the player can keep the same picture on screen as their stacking order changes. When you jump between transitions that use the same HTML object, elements outside the new animation return to their original styles. During playback, the slide timeline controls the motion. CSS transitions stay in the source and are disabled during playback. Frames share repeated outlines and styles. When gzip makes the file smaller, Elucidate compresses the frames losslessly. The player unpacks them once when you open the file. Use a browser with built-in gzip decompression to play these files offline.

The player embeds document fonts used by visible text, including edited PDF labels. PDF letters drawn as outlines can play offline without a separate copy of the font. System fonts still depend on the playback device.

**Before sharing a player**, check your presenter notes and the pictures used in each build. The file includes notes even when the presenter hides them. A cropped picture can include pixels outside the crop. The player carries the frames and their navigation timings. It omits the editable object list and the original PDF and PowerPoint documents. Keep the `.elucidation` deck for further editing.

Motion is sampled at 60 frames per second. During live playback the player rounds the final pose to the nearest sample, just as it does for the preceding poses. Delayed cuts and recordings keep their exact deadlines.

Consecutive automatic animations share a boundary, so playback adds no extra pause between them. An instant cut gets a separate refresh so you can see the preceding pose. A delay holds the previous pose without adding repeated frames. For a delayed cut between slides, the outgoing slide keeps its final build and aspect ratio until the cut, even when the connector has no transition settings. You can resize either window during the delay and the slide will fit the new space. Clicks, automatic advances, branch choices and slide jumps remain interactive.

The player keeps images from all branches available throughout the show. Changing routes, jumping back and restarting use the same images. A browser under memory pressure can discard decoded pixels and need to decode them again.

The audience and current-slide preview use the same playback clock. After a slow refresh they resume at the next distinct pose. A slow display can extend a transition. The next-slide preview stays on its settled pose.

See [all presentation shortcuts](shortcuts.md#menus-and-presentation) and [export options](../how-to/import-export.md).

### Video recording

**Record** shows the live presenter view in the same window and logs cue times. It opens no audience window. With **Off**, recording shows just the current slide and its controls. If you selected **Next**, recording shows **Current and next** so you can still follow the live animation. When the show ends, the browser encodes a silent 1920 × 1080 H.264 MP4 at 60 frames per second. Slides retain their proportions with black margins where needed. Encoding runs locally and can take longer than playback. You can switch tabs during encoding. If the browser suspends the tab, bring it back to the foreground to resume.

Responsive HTML keeps the viewport of its object. For example, a 300 px wide panel still uses its narrow layout when a 960 px slide fills the 1920 px recording.

The video samples the stored animations at fixed intervals even when the display skips a refresh. A click on a video frame starts the cue on that frame. A click between frames starts it on the next one. During recording, each animation rounds up to a whole number of video frames so its last moving pose stays visible. This adds less than 17 ms per animation. Automatic cues follow the recorded timing even if the presenter screen stalls. Consecutive instant cuts hold for at least one video frame each. If the show ends immediately after a cut or a completed animation, the video includes the final pose for at least one frame. Stopping during an animation leaves it at the point where you stopped. Advancing early to finish a transition still cuts to its final state. The presenter timer runs independently. Pausing it does not pause the recording. See [Record a talk](../how-to/import-export.md#record-a-talk-as-an-mp4).
