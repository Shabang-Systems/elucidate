# playheads.json

Optional UTF-8 JSON object storing the last viewed keyframe for each slide or group. An empty map is `{}`. The file tracks the editing view independently from [playback timing](../warp.lisp/index.md).

```json
{
  "1a84fc1d-f82a-43fa-81bd-79ac68843bd3": "a34a2ad6-cadc-44a4-8bb7-1d52cec0a6e0"
}
```

Each [position](Positions.md) pairs an owner key with a destination value. The session reads it when the deck opens. Close the deck before resetting the file externally.
