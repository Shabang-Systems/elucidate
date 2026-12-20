# Animate a change

![Animate and Select active](../assets/controls/animate.png){ width="472" }

## Move once, then reveal a label

1. In Design, draw a circle and a text label. Hover over the slide and press <kbd>Shift</kbd>+<kbd>Tab</kbd>. The timeline starts at **0** on a new slide. On a slide you have animated before, click **0** to return to its initial state.
2. Press <kbd>I</kbd> for [Visibility](../usage/tools/visibility.md), click the label to hide it and press <kbd>V</kbd> for Select. The faint outline lets you find the label while editing.
3. Click empty space to clear any selection. Press <kbd>→</kbd> at the end of the timeline to add a keyframe. Drag the circle to its destination. Turn on **Show shadows** to compare with the previous pose.
4. Click the movement line on the canvas. Set **Duration** to 0.6 seconds and **Easing** to **Ease**. The duration belongs to this movement.
5. Press <kbd>→</kbd> again, press <kbd>I</kbd> and click the outline to show the label. Press <kbd>V</kbd>. Click the short line between **1** and **2** on the timeline. Choose **Automatic** and a delay of 0 for a reveal after the move, or **On click** to wait for the presenter.
6. Return to **0** and press <kbd>Space</kbd> to preview. Drag along a timeline interval to inspect intermediate positions. Double-click an interval to split it at the position you clicked.

To soften an instant reveal, click the object’s transition line on the canvas and choose **Fade** under **Appear**. A cut with no visible duration starts at 0.6 seconds with **Linear** easing. Use **Disappear** for an exit. Group members with identical changes follow the same choice. Choose **Wipe from left** to reveal the group in one sweep. Click a member directly to edit it.

To adjust a whole object partway through a linear fade, double-click the interval where you want the change. Edit **Opacity** on the new keyframe. The second part continues automatically. For a fade out, the object stays visible until the end and keeps its original opacity for the next reveal.

Edits carry forward until another keyframe changes the same property. A blank keyframe keeps the previous pose until the next advance. To stagger two changes, put the second on a later keyframe. To change how long each takes, edit its own link.

## Spread out one word

1. In Animate, advance to a new keyframe and double-click a text box.
2. Select one word. Set **Letter spacing** to 6 and press Enter. Press Escape to leave text editing.
3. Scrub the interval. The selected letters spread apart while the following words shift to make room. Leave enough space at the end of the line to avoid wrapping.
4. To bring the letters back together, add another keyframe and set the selected word’s spacing back to its starting value.

## Turn one object into another

Create the source on the earlier keyframe. Advance, switch to Design with Shift+Tab and draw the destination. Switch back to Animate, enable **Show shadows** and choose **Connect** (<kbd>C</kbd>). Drag from the previous object’s shadow to the current object. Release when the destination snaps into focus.

Click the link symbol midway along the line to edit the transition. For text, try **Move** with **Word** and **Content** to keep repeated words recognizable. **Morph** interpolates shapes. **Crossfade** dissolves between appearances. To break a link, select it and press Delete.

To apply an underline one word at a time, start with a label containing several words. On the next keyframe in Animate, select those words and underline them. Click the text transition link and set **Format** to **Word**. Choose **Linear** for equal spacing. With three words, **Duration** of 1 second and **Interval** of 25%, the words change at 0, 0.25 and 0.5 seconds. Check **Reverse order** to begin at the end. Choose **Together** to remove the stagger.

To call attention to an existing object, advance past frame 0, choose **Emphasis** (<kbd>E</kbd>) and click the object. Click its marker to configure the effect. It plays at the start of that keyframe without adding a timeline step.

## Connect two slides

In Design, hover over the first slide’s edge. Drag from its left or right connection point to the next slide. Click the resulting arrow to edit timing and easing in place. The sparkle button opens the two endpoint poses for object-level transitions. **Disconnect slides** removes the route.

![Arrow between slides with timing, easing and disconnect controls](../assets/controls/connector.png){ width="240" }

The triangle marks the start and the square marks the end. By default, the first slide starts the presentation and the longest route determines the end. Click a marker to pin that endpoint, then click it again to release it. A slide’s page number counts the shortest route from the start, with the start numbered 1. Slides without a route from the start have a blank number.

## Find hidden objects

Turning off an object leaves a faint outline on that keyframe and later ones until you show it again. A hidden paragraph keeps its outline too. A morph that consumes its source removes the outline. The audience never sees these editing guides.

If part of a group is missing, press <kbd>I</kbd> and click its outline. If a containing frame is hidden, show that frame first. Use the breadcrumb to target a specific level.

## Time an individual change

Click a movement or visibility link. **Offset** delays its start in seconds. **Cycles** divides the same duration into repeats. **Auto-reverse** returns to the starting value within each repeat. For a rotating object, turn on **Separate rotation timing** and select **Rotation** to adjust its clock. On an exit, **Flash** briefly shows the object during the transition.

To name a keyframe, click the timeline interval leading to it and enter a name. Hover over the keyframe to read it. To dim one paragraph, select its text box and drag the percentage beside that paragraph in Animate.

In Animate, adjust X and Y under **Content scale** to stretch the artwork horizontally or vertically inside its current box. Set both values to 100% to restore the original proportions.

For a rotation from 0° to 360°, open the movement link and enable **Preserve full turns**. Otherwise the shortest path between those angles is zero. Separate rotation timing already preserves turns.

## Finish a presentation

Click a slide connector to choose **Through black** for Fade or Cut, **Stagger fades** for unmatched objects in Morph, or a saved **Variant** for Random. Choose a variant to see its own controls, such as direction and orientation for Split. For Wheel, enter a spoke count from 1 to 64.

To exit playback automatically, select the final slide by its border in Design and enable **End after**. Enter the seconds to wait after the last build.
