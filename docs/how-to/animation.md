# Animate a slide

Use **Design** to draw. Use **Animate** to change what happens over time. Each numbered moment at the bottom right is a **keyframe**.

![Animate toolbar with Select active](../assets/controls/animate.png){ width="472" }

## Move a circle, then reveal a label

Start with [a circle and some text](../tutorials/editor.md) on one slide. Leave space between them.

1. Point at the slide.
2. Press <kbd>Shift</kbd>+<kbd>Tab</kbd> for **Animate**.
3. Choose **0**, the start of the slide.
4. Press <kbd>I</kbd> for **Visibility**.
5. Click the text to hide it.

![The eye is Visibility](../assets/controls/visibility.png){ width="472" }

A faint outline shows where the text was. Only you see it.

![Text hidden with Visibility](../assets/controls/hidden-label.png){ width="252" }

1. Press <kbd>V</kbd> for **Select**.
2. Click **+** to add keyframe **1**.
3. Drag the circle to its destination.
4. Click **+** again to add keyframe **2**.
5. Press <kbd>I</kbd> for **Visibility**.
6. Click the text outline to reveal it.
7. Press <kbd>V</kbd> for **Select**.

## Start the reveal automatically

![Timeline with the short line between keyframes and the plus button](../assets/controls/timeline.png){ width="214" }

1. Click the short line between **1** and **2**.
2. Choose **Automatic**.
3. Leave **Delay** at zero.
4. Click outside the panel.
5. Choose **0** and press <kbd>Space</kbd>.

![The timing panel opens with On click selected](../assets/controls/interval.png){ width="238" }

The circle moves, then the text appears. Choose **On click** instead to wait for another click.

## Change how fast something moves

The dashed line **on the slide** controls one object. The short line **between keyframes** controls when the whole step begins.

![Movement from an earlier position to the current circle](../assets/controls/motion.png){ width="800" }

1. Choose the keyframe where the movement ends.
2. Click the dashed line on the slide.
3. Set **Duration** in seconds.
4. Choose **Ease** for a gradual start and stop.
5. Click outside the panel.
6. Drag along the line between keyframes to preview.

![Duration and other motion settings](../assets/controls/motion-timing.png){ width="254" }

If the dashed line is missing, turn on **Show shadows**, the overlapping dots beside **+**.

## Fade text in

![Chain above the text](../assets/controls/label-link.png){ width="252" }

1. Choose the keyframe where the text appears.
2. Press <kbd>V</kbd> for **Select**.
3. Click the chain above the text.
4. Change **Appear** from **Instant** to **Fade**.

![Appear menu in the text transition panel](../assets/controls/appear.png){ width="254" }

For a fade out, choose **Fade** under **Disappear**. See [entrances and exits](../usage/playback.md#appear-and-disappear) for more effects.

## Restore hidden objects

1. Press <kbd>I</kbd> for **Visibility**.
2. Click the faint outline to restore the object.

If a whole frame is hidden, restore the frame first. Point at a nested object to see its containing groups. Choose the group’s name to change the whole group.

## Turn one object into another

Start with the first object on a slide in **Animate**.

1. Click **+** to add a keyframe.
2. Press <kbd>Shift</kbd>+<kbd>Tab</kbd> to return to **Design**.
3. Draw the second object.
4. Press <kbd>Shift</kbd>+<kbd>Tab</kbd> to return to **Animate**.
5. Turn on **Show shadows**.
6. Press <kbd>C</kbd> for **Connect**.
7. Drag from the first object’s shadow to the second.
8. Click the chain halfway along the line.

![Connect is the chain icon](../assets/controls/connect.png){ width="472" }

**Morph** changes the shape. **Crossfade** fades one object into the other. For text, choose **Move**, **Word** and **Content** to move matching words.

## Emphasize an object

An **emphasis** is a temporary effect on an existing object.

![Emphasis is the asterisk](../assets/controls/emphasis.png){ width="472" }

1. Choose a keyframe after **0**.
2. Press <kbd>E</kbd> for **Emphasis**.
3. Click the object.
4. Click its marker to choose an effect.

The effect starts with that keyframe.

## Change the transition between slides

A **transition** is the effect you see when slides change. Start with [two connected slides](editing.md#connect-two-slides) in **Design**.

1. Hover over either slide to reveal the connector.
2. Click the arrow between the slides.

![The connector opens with Transition set to Cut](../assets/controls/connector.png){ width="238" }

1. Change **Transition** from **Cut** to **Push**.
2. Set **Direction** to **Left**.
3. Set **Duration** in seconds.
4. Click outside the panel.

![Push moves both slides left over 0.6 seconds](../assets/controls/slide-push.png){ width="238" }

1. Press <kbd>F5</kbd> for **Practice**.
2. Select the first slide in the sidebar.
3. Press <kbd>→</kbd> until the next slide appears.

The next slide pushes the first one to the left.

### Match objects across slides

In **Design**, start with an object on each connected slide.

1. Click the arrow between the slides.
2. Choose **Morph** under **Transition**.
3. Click the sparkles button beside **Disconnect slides**.

![The two slides appear as A and B](../assets/controls/slide-endpoints.png){ width="181" }

**A** shows the first slide’s ending. **B** shows the next slide’s beginning. On **B**, a shadow marks each object from **A**. If the shadows are missing, click the overlapping dots.

![Connect is the chain icon](../assets/controls/slide-connect.png){ width="298" }

1. Press <kbd>C</kbd> for **Connect**.
2. Drag from an object’s shadow to its replacement.
3. Click the chain between them to customize the effect.

See [Playback](../usage/playback.md#connector) for more transition settings.
