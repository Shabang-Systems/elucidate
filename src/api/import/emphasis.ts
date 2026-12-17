// DrawingML uses different attributes for a shape's paint and its label.
export const paintChannels = [
  { attribute: "fillcolor", field: "fill", text: false, preset: 1, enable: [["fill.type", "solid"], ["fill.on", "true"]] },
  { attribute: "stroke.color", field: "stroke", text: false, preset: 7, enable: [["stroke.on", "true"]] },
  { attribute: "style.color", field: "fill", text: true, preset: 3, enable: [] },
] as const;
