# Objects and time

Imagine a slide with a dot and a heading. The dot moves twice. At the end the heading disappears. Three questions determine how to edit this scene.

## Which object is it?

An object has a stable identity. Two circles with identical sizes and colors can still be different objects. Moving one circle across three keyframes preserves its identity. Copying it creates a second circle. A morph link tells the renderer how two distinct objects should correspond for one transition.

The distinction matters when editing text. Suppose the original heading is **Signal sent**. Changing the wording at a later keyframe can keep **Signal** in place while **sent** changes to **received**. Using a separate text box gives the second heading an independent identity. To keep the visual connection between them, link their two poses.

## Which container owns the change?

A slide sets the presentation area. Items on the surrounding canvas can serve as working material. Moving the slide carries its children with it. A frame controls how its children share space. A group lets you treat several objects as a single selection while preserving their internal arrangement.

A circle in a row frame may move because its sibling got wider. That movement is a consequence of layout. A freely positioned circle may move because its X coordinate changed. To reproduce the first change, inspect the frame and its children. To reproduce the second, inspect the circle.

## At what point does it change?

The initial slide is pose 0. A later pose records the values that changed. Consider a circle whose other properties stay constant.

| Pose | Recorded change | Result on screen |
| --- | --- | --- |
| 0 | X = 100, blue | Blue circle at 100 |
| 1 | X = 500 | Blue circle at 500 |
| 2 | Fill = crimson | Crimson circle at 500 |
| 3 | Hide | Circle invisible |

Changing X at pose 1 to 600 also moves the circle at pose 2. A later explicit X would stop that inheritance. Restoring visibility later brings back the circle with its inherited properties. Deleting the artwork in Design removes the object itself.

## Why separate duration from advance?

The audience can trigger several changes together. A dot might travel for 0.8 seconds while a caption fades over 0.3 seconds. The caption finishes first. The next automatic build can begin after the dot arrives. A delay of 0.2 seconds on that next build puts its first movement one second after the original trigger.

The short timeline segment determines **when** a build begins. A canvas link determines **how** that particular object changes. To have two independently triggered movements, give them separate keyframes.

## Why can a drag move another object?

A constraint describes a relationship that should hold while you edit. A pulley with two hanging lengths summing to 600 can have lengths 250 and 350. Increasing the first to 310 leaves 290 for the second. The constraint supplies the second change. Locking both lengths independently leaves no freedom to pull.

Elucidate’s geometric solver uses handles, measurements and relationships. It can preserve a chosen distance during a drag without inferring a weight, gravity or acceleration. Timing comes from the authored animation. See [Simulations](../how-to/simulations.md) for examples and [Animation format](../reference/animation.md) for the records behind them.
