# Animate a signal

Make a blue dot cross a slide when you advance, then take the audience to a second slide. You’ll leave with an editable deck and an HTML player. Start in the Elucidate desktop app.

## 1. Draw the first scene

Choose **New** on the home screen. Pick a location and name the deck **Signal**. Elucidate saves your edits there as you work.

<div class="tray" aria-label="Design tools, excerpt">
  <span class="tool active">Design</span><span class="tool">Animate</span>
  <span class="tool"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="2" width="16" height="16" rx="2"/><path d="M6 10h8M10 6v8"/></svg> Slide</span>
  <span class="tool">○ Circle</span><span class="tool">T Text</span>
</div>

1. Press <kbd>S</kbd>. Move the slide preview fully into view and click to place it. Click **Slide** above its upper-left corner, type **Send** and press <kbd>Enter</kbd>. This name helps you find the slide in the editor.
2. Press <kbd>T</kbd> and click **inside** the slide near the upper left. Type **Signal sent** and press <kbd>Esc</kbd> to finish typing. This heading is what the audience reads.
3. Press <kbd>C</kbd> and click in the lower left, leaving room on the right for the dot to move. Click the circle if it has no selection outline. Set **Fill** to `3E7CB1` in the upper-right tray.

**Check the result.** You should see one white slide, one heading and one circle. If the circle is on the surrounding canvas, press <kbd>V</kbd> and drag it inside the slide.

## 2. Make the second pose

Hold the pointer over **Send** and press <kbd>Shift</kbd>+<kbd>Tab</kbd>. The editor fits this slide in the window. The active controls change from blue to crimson.

<span class="tray animate"><span class="tool">Design</span><span class="tool active">✧ Animate</span></span>

1. Click **0** on the timeline. This is the scene you drew.
2. Press <kbd>→</kbd> once. While **1** is current, hold <kbd>Shift</kbd> and drag the circle horizontally to the right. Release the pointer, then release Shift. This move commits the new keyframe.
3. Turn on **Show shadows** using the two overlapping dots at the end of the timeline. A pale dot marks the earlier position. There is still only one circle.

**Try it here.** Switch between 0 and 1 in this illustration. The manual animates the change so you can see where the circle ends up. In the app, use Play to watch the motion.

<div class="practice">
  <div class="sheet" aria-hidden="true">Signal sent<span class="signal"></span></div>
  <div class="tray animate" role="radiogroup" aria-label="Preview the two signal positions">
    <label><input type="radio" id="pose0" name="preview" checked aria-label="Keyframe zero, signal on the left"><span>0</span></label>
    <span class="interval" aria-hidden="true"></span>
    <label><input type="radio" id="pose1" name="preview" aria-label="Keyframe one, signal on the right"><span>1</span></label>
  </div>
</div>

If **1** disappears, you left the empty keyframe before editing it. Press Right again and move the circle before navigating away.

## 3. Give the movement a speed

Choose **1**. Click the line between the pale and solid circles **on the slide**. Set **Easing** to **Ease** and **Duration** to **0.8** seconds. Click outside to close the controls.

Click the short line **on the timeline** between 0 and 1. Choose **On click** and set **Delay** to **0**. This gives you time to talk before the dot moves.

Click **0** and press <kbd>Space</kbd>. Watch the circle accelerate and settle. Drag along the short timeline line to inspect the motion partway through. Click **1** to return to the final pose.

## 4. Give the signal a destination

1. Press <kbd>Shift</kbd>+<kbd>Tab</kbd> to return to Design. Zoom out with <kbd>⌘</kbd>+<kbd>−</kbd> on Mac or <kbd>Ctrl</kbd>+<kbd>−</kbd> on Windows until another slide fits.
2. Press <kbd>S</kbd> and place a second slide to the right. Name it **Receive**. Press <kbd>T</kbd>, click near its center and type **Signal received**. Press <kbd>Esc</kbd>.
3. Hover over the right edge of **Send**. Drag from the small connection point to the left edge of **Receive**. Check that the arrow points right.
4. Click the arrow. In the panel beneath it, choose **On click**, **Delay 0** and **Cut** for easing. Click outside the panel.

The triangle by **Send** marks the start. The square by **Receive** marks the end. If they point to other slides, hover near the names and select the correct markers.

## 5. Rehearse and share

Press <kbd>F5</kbd> or click **Present**. Even if the editor showed the circle on the right, the audience starts with it on the left.

| When | Audience sees |
| --- | --- |
| Start | Signal sent, dot on the left |
| First advance | Dot crosses the slide in 0.8 seconds |
| Second advance | Signal received |

Use <kbd>→</kbd> to advance and <kbd>Esc</kbd> to exit. If the second slide appears too early, check its connector’s **On click** setting.

Choose **File → Export → HTML…** and save **Signal.html**. Open it in a browser. Choose **Current and next**, start the player and repeat the two advances. Allow the presenter window if your browser asks. Keep **Signal.elucidation** for editing.

Next, [turn one object into another](../how-to/animation.md) or [edit a deck by hand](programming.md).
