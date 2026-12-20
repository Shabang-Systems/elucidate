# Measure

![Measure selected in the toolbar](../../assets/controls/measure.png){ width="472" }

Animate · <kbd>M</kbd>

## Constrain distance and angle

Drag between two points. A measurement reports distance and angle. Lock a value to constrain the endpoints. You can drag a handle even where a measurement line crosses it. Use Connect to relate two measures. See [constraint simulations](../../how-to/simulations.md) for a worked example.

## Behavior

The midpoint control exposes **Distance** and **Angle**. With two measures, [Connect](connect.md) supports Equal, Fixed difference, Constant sum, Proportional and Linear. For a pulley, use a constant sum to trade one hanging length for the other.

## Relationships

Choose the source and target independently from Distance and Angle. The target equals the source times a factor, plus an offset.

| Preset | Rule for source s and target t |
| --- | --- |
| Equal | t = s |
| Fixed difference | t = s + offset |
| Constant sum | t = offset − s |
| Proportional | t = factor × s |
| Linear | t = factor × s + offset |

A field already driven by a relationship cannot have a second driver. Select its existing connection to change the relationship. A proportional link requires nonzero values. Select the connection and press Delete to unlink the measures without removing their endpoints.

[All editor tools](../editor.md#design-tools) · [Playback](../playback.md) · [Shortcuts](../shortcuts.md)
