# Build a pulley

Pull one weight down. The other rises the same distance.

A **constraint** is a rule that keeps two objects moving together. Here the two hanging lengths of rope must always add up to 660.

![Two weights with a link between their hanging lengths](../assets/controls/pulley.png){ width="515" }

## Draw the weights

Start with [a blank slide](../tutorials/editor.md#draw-a-circle-on-a-slide) in **Design**.

1. Press <kbd>R</kbd> for **Rectangle**.
2. Draw a small rectangle halfway down the slide.
3. Press <kbd>R</kbd> again.
4. Draw another rectangle beside the first.
5. Press <kbd>Shift</kbd>+<kbd>Tab</kbd> to enter **Animate**.

## Hang the left weight

![The ruler is Measure](../assets/controls/measure.png){ width="472" }

1. Press <kbd>M</kbd> for **Measure**.
2. Start well above the left rectangle.
3. Drag straight down to the rectangle’s top edge.
4. Release when the line snaps to the middle.

The rings mark the ends of the rope. Fix the top ring so only the weight moves.

![Handle with both locks closed](../assets/controls/locks.png){ width="238" }

1. Click the upper ring.
2. Close the lock beside **X**.
3. Close the lock beside **Y**.

Leave the lower ring free. The little rectangle halfway along the line controls its length and direction.

![Distance and Angle after editing](../assets/controls/measure-values.png){ width="238" }

1. Click the little rectangle.
2. Set **Angle** to `90` and press <kbd>Enter</kbd>.
3. Set **Distance** to `170` and press <kbd>Enter</kbd>.

Entering a value locks it. An angle of 90° points straight down.

## Hang the right weight

1. Repeat the same steps for the right rectangle.
2. Use `490` for its **Distance**.

## Connect the weights

![Connect is the chain icon](../assets/controls/connect.png){ width="472" }

1. Press <kbd>C</kbd> for **Connect**.
2. Drag between the little rectangles, from left to right.
3. Click the chain on the new dotted line.
4. Choose **Constant sum** below the two **Distance** menus.

![Constant sum with an offset of 660](../assets/controls/constant.png){ width="254" }

**Offset** should read **660**, the total rope length.

## Test the pulley

1. Click outside the panel.
2. Press <kbd>V</kbd> for **Select**.
3. Drag either weight down.

The other weight should rise. If both stay still, check that the bottom rings have both locks open.

To animate a pull, click **+** and drag a weight. The lines and rings are editing guides. Only the weights appear in playback.

## Turn a wheel

Use the right rope’s length to turn a mark on a wheel.

1. Measure from the wheel’s center to the mark.
2. Lock **X** and **Y** at the center.
3. Lock the wheel’s **Distance** and leave **Angle** unlocked.
4. Connect the right rope’s measurement to the wheel’s measurement.
5. Choose **Distance** under **From** and **Angle** under **To**.
6. Enter `−0.5` for **Factor** and `245` for **Offset**.

Shortening the rope by 50 turns the wheel 25°. For gears, link two angles with a negative factor to reverse the direction.

## Keep two objects the same distance apart

For a horizontal gap, link the objects’ **X** positions directly. A **pin** puts a property beside its object.

![Pin property menu](../assets/controls/pin-menu.png){ width="244" }

1. Select an object in **Animate**.
2. Choose **Pin property → X**.
3. Repeat for the other object.
4. Drag the first pin’s chain onto the second pin.

![X pin with chain and close buttons](../assets/controls/pin.png){ width="188" }

Drag either object to test the gap. The **×** hides a pin. To remove the link, click its line and choose **Unlink**.

See [Measure](../usage/tools/measure.md) for other relationships.
