# Object drawers

The drawer immediately follows the heading between `:PROPERTIES:` and `:END:`. Include each field at most once. Unknown properties fail parsing. Object drawers accept `:ID:` for identity, `:GROUPS:` for a path of group UUIDs, `:APPEAR:` for a destination keyframe UUID and `:PDF:` for the original PDF link. All four are optional. A shape heading with no body has no text. An unrecognized object heading becomes the first line of a Text box, so preserve type capitalization.

Plain paragraphs directly under a slide or keyframe become separate text boxes. An explicit Text heading keeps a multiline body together. Prefix literal heading lines and list markers with a comma. An Org list becomes one box. Use `- ` or `1. ` and indent subitems. Elucidate uses two spaces per unordered level and three per numbered level. The box's typography controls the marker.

`[[id:UUID]]` displays a field's text or slide name, with one level of expansion. `[[id:UUID][label]]` displays a fixed label. The page number field is a Text body containing `{{{page}}}`. It expands during rendering. See [route numbering](../animation.md#slide-routes).
