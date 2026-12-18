# Editing and playback

Three views of the same slide can differ intentionally. Design can show the pose you last edited. Animate can show a fractional preview. Present starts at the beginning of the designated start slide.

## A saved pose and a temporary preview

The editor remembers each timeline’s last viewed keyframe by identity. Selecting a number returns to an authored state. Dragging between numbers asks the renderer for an intermediate sample. That sample is useful for checking the spacing of a movement. Double-clicking the interval turns a sample into a new editable pose.

The pale earlier positions and dashed motion guides belong to the editor. Creating the same effect for the audience requires real objects or animated properties.

## From gesture to saved edit

During a drag, the front end previews the result so pointer motion can remain responsive. At commit, the desktop editor passes the operation and its editing context to Rust. Commands run in order. The accepted document then reconciles the preview, including after an error. A viewport acknowledgement cannot by itself replace the visible pose.

This separation matters when a text edit and a keyframe change happen close together. In Animate, the edit belongs to the outgoing pose. In Design, it updates the object across its lifetime. The new pose may inherit the text, or it may supply its own wording.

## History and files

The undo tree records editing history in memory. Keyframes are presentation content persisted in the deck. Undo can return to a version before a keyframe existed. Moving the playhead back leaves the keyframe in the presentation.

The desktop app watches the outline, layout, animation, constraints and template files. An invalid external edit can pause editing. Check the changed files against the [deck format](../reference/storage.md) and restore valid source before continuing. When a task changes several interdependent records, working on a copy protects the original while the parts are inconsistent.

## Why the next preview can show the same slide

The player follows **cues**. A cue can be a keyframe on this slide or a connection to another slide. The player finishes the slide’s builds before following its outgoing route. A backward step retraces visited cues, including the branch the presenter chose.

Consider routes from A to B to D and from A directly to D. D has page number 2 because the shortest path takes one hop. The presenter can still reach D as the third slide by choosing B. A numbered page expresses graph distance, while the presenter’s position counter refers to outline order. Neither counts every click.

Two objects can use identical pictures saved under different filenames. The player shares the image in memory so small edges stay consistent during a transition. Each object keeps its own file link, crop, position and timing.

See [Playback](../usage/playback.md) for the controls and [Data exchange](../reference/api.md) for programmatic access.
