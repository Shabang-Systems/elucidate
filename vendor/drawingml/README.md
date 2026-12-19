# DrawingML shapes

Derived from the [Apache POI preset definitions](https://github.com/apache/poi/blob/9be035c29bc9d6b9a2fa076b234bd21bfc0074ca/poi/src/main/resources/org/apache/poi/sl/draw/geom/presetShapeDefinitions.xml) under the Apache License 2.0. See LICENSE and NOTICE.

Modified for Elucidate. The JSON contains all 187 presets. Each path records its own fill mode and stroke flag. The chart markers paint the backing before the symbol to match PowerPoint output. It lists the adjustment and geometry guides in declaration order, optional path dimensions, and drawing commands with coordinate pairs or arc arguments (horizontal radius, vertical radius, start angle, sweep angle). Nontrivial text rectangles list left, top, right and bottom guide names in that order. The pie rectangle uses the vertical guide for the top and the horizontal guide for the right. Connection sites and editing metadata are omitted.
