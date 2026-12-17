# Build a pulley with constraints

Make two weights travel in opposite directions. The straight sections of rope share a fixed length. Pull one weight down 50 units and the other rises 50.

<span class="tray animate"><span class="tool">Handle</span> <span class="tool">Measure</span> <span class="tool active">Connect</span></span>

## Give each weight a vertical track

1. In Design, draw two rectangles on a slide. Leave room above both. Make one red and one blue so you can distinguish their measurements.
2. Switch to Animate with <kbd>Shift</kbd>+<kbd>Tab</kbd>. Start on keyframe **0** to keep the mechanism available from the beginning.
3. Choose **Measure** (<kbd>M</kbd>). Start in empty space directly above the red weight. Drag **down** to the midpoint of its top edge. Release when the endpoint snaps to the rectangle.
4. Click the upper ring and lock **X** and **Y**. This is a fixed support. Leave both coordinates of the lower ring free.
5. Click the small rectangular marker halfway along the measurement. Set **Angle** to 90° and lock it. Set **Distance** to 170 and lock it as the driving value.
6. Repeat for blue, with a distance of 490. Lock its angle and upper support. Leave the blue distance unlocked so the relationship can drive it.

The rings and measurement lines are editing controls. If you want a visible rope during playback, draw a line in Design. Use **Handle** (<kbd>A</kbd>) to join its endpoints to the corresponding rings. Joining two points locks the distance between them at zero.

## Couple the distances

1. Choose **Connect** (<kbd>C</kbd>). Drag from the **middle marker** of the red measure to the middle marker of the blue one.
2. Click the new connection. Choose **Distance** for both **From** and **To**. Set **Relationship** to **Constant sum**. Check that **Factor** is −1 and **Offset** is 660.
3. Set the red distance to 220. The blue distance should now read 440. Try dragging the lower blue ring instead. The relationship works in either direction.

| Red distance | Blue distance | Total |
| ---: | ---: | ---: |
| 170 | 490 | 660 |
| 220 | 440 | 660 |
| 300 | 360 | 660 |

To animate the pull, advance one keyframe and change the red distance. The connected measure follows the same rule. The solver maintains the geometry as you edit. It does not simulate gravity, inertia or the length of a freehand curve.

## Turn a wheel with the rope

Measure from a fixed hub to a rim mark. Lock the hub coordinates and the radius, leaving the angle free. Connect the blue measure to this new measure. Set **From** to Distance and **To** to Angle. Enter a factor of −0.5 and an offset of 245. At a blue distance of 490 the angle is 0°. At 440 the angle is 25°.

For two meshing gears, use **Angle** for both ends. A factor of −2 makes the second gear turn twice as far in the opposite direction. Set the offset to align their teeth.

!!! tip "If nothing moves"
    Check the upper rings first. Only the supports need both coordinates locked. A second position lock on the weight can remove the motion you intended. Select a connection and press Delete to test each side independently.
