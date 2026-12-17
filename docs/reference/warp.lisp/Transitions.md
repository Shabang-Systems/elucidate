# Transition entries

Each pair in `:transitions` identifies the destination and its incoming transition. Use a slide or group UUID as the key to set starting values. Use a [Keyframe](../slides.org/Keyframe.md) UUID for a subsequent pose. The example moves the referenced object to X = 320.

```lisp
("45da0055-e571-423a-bbe0-0d9976acd82f"
 (:changes (("15af51dc-7096-4235-8c59-8d82dd26d549"
   (:x 320 :timing (:ease "linear" :duration 0.6))))))
```

| Field | Default and semantics |
| --- | --- |
| `:duration` | Fallback duration of 0.6 seconds, range 0–86400 |
| `:ease :curve` | Fallback [interpolation](Timing.md). Set timing on each destination to override. |
| `:changes` | Empty list by default. Each pair contains an object, slide or widget ID and a [patch](Changes.md). |
| `:morphs` | Empty list of [source and destination pairs](Morphs.md) |
| `:connect` | Empty list of new [relationships](Connections.md) |
| `:disconnect` | Empty list of relationship UUIDs to release |

A blank keyframe has no interpolation work. Editing the name or ordering in Org retains the incoming transition as long as the ID stays the same.
