// Regenerate editor types from the same declarations the renderer consumes.
import ts from "typescript";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const files = {
  scene: "Point Box MathArtwork ImageCrop ImageTile",
  style: "Bullet Cap CapSize TextRun Typography Gradient blends effects strokeJoins ObjectStyle",
  path: "DrawingTool Knot PathContent",
  arc: "CircularArc",
  frame: "Insets Layout Mode Sizing",
  animation: "Morph Pose TextSteps Timing Connection Pin Keyframe slideEffects SlideEffect Animation",
  "cels/motion": "Waypoint",
  slides: "Camera",
};
const declarations = new Map();
for (const [module, names] of Object.entries(files)) {
  const path = "src/api/" + module + ".ts";
  const file = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
  const needed = new Set(names.split(" "));
  for (const node of file.statements) {
    const declaration = ts.isVariableStatement(node) ? node.declarationList.declarations[0] : node;
    const name = declaration.name?.getText(file);
    if (!needed.delete(name)) continue;
    declarations.set(name, declaration.type ?? declaration.initializer.expression);
  }
  if (needed.size) throw Error(path + " missing " + [...needed].join(", "));
}

const notes = {
  Point: "X increases rightward and Y downward. Use finite logical units. A slide child stores a local point.",
  Box: "Top-left point plus width and height before rotation. The slide supplies the origin for free children. Flex positions are solved in slide space.",
  MathArtwork: "Optional equation preview. The rectangle uses fractions of the equation box. A changed expression or fill invalidates the stamp.",
  ImageTile: "The box describes one cropped repeat in local slide units. Width and height are positive. Each flip reverses alternate columns or rows. Disable tiling to keep the settings without repeating the image.",
  ImageCrop: "Insets use fractions of the source image. Opposite edges must sum to less than one. Negative values add space.",
  Bullet: "One marker style applies to all paragraphs in a box. The none value disables markers. List indentation still belongs to the text.",
  Cap: "Open path endpoint style. Start and end follow drawing order. The default is flat.",
  CapSize: "Cap width and length can vary independently. Each accepts small, medium or large using its abbreviated value.",
  TextRun: "Start is inclusive and end exclusive, in UTF-16 code units. Keep runs sorted and disjoint. Missing values inherit the base typography.",
  Typography: "Size uses logical units. Line height is a percentage. Letter spacing and bullet gap use logical units. Unspecified bullet gap defaults to half the font size.",
  Gradient: "The main fill or background supplies the base color. Stop offsets are ordered from zero to one. Angles use degrees.",
  strokeJoins: "Stroke joins control the outer corners of paths and rectangles. The miter limit determines when a point becomes a bevel.",
  blends: "Blend modes composite an object against the artwork behind it. The ordinary mode is normal.",
  effects: "Surface treatments use the style blur and depth controls. The default has no effect.",
  ObjectStyle: "Paint uses hexadecimal RGB or RGBA strings. Stroke width ranges from 0 to 100. Text requires typography and supports a separate box background.",
  DrawingTool: "The drawing tool determines which path topologies are valid. Only pen paths may close.",
  Knot: "Anchor coordinates are normalized box fractions. Handles are offsets from the anchor. Missing incoming handles reflect the outgoing handle.",
  PathContent: "An open path needs two or more knots. Closed paths require three or more. A line has exactly two knots without handles.",
  CircularArc: "Start is 0–360 degrees. Signed sweep has magnitude 1–360 degrees. Ratio is the inner radius as a percentage from 0 to 99.",
  Insets: "Four distances in logical units, ordered top, right, bottom, left. A zero tuple leaves the box unchanged.",
  Layout: "Flex layout defaults to a row with start justification and stretch alignment. Gaps, padding and radius use logical units.",
  Mode: "Fill distributes available space by weight. Fixed uses the basis dimension. Hug follows intrinsic content where available.",
  Sizing: "Child dimensions are independent per axis. Bases use logical units. A default fill child has weight 1.",
  Morph: "Match the preceding pose of the source to the incoming pose of the destination. Copy keeps the source visible. Anchors pair source and target indices.",
  Pose: "Rotation uses degrees, opacity and paragraph visibility use fractions. A missing show flag defaults to visible.",
  TextSteps: "Reveal text or switch formatting by word or character. Offsets are UTF-16 boundaries. Interval sets the fraction of progress between starts. Fade range selects a section of a whole text box’s fade.",
  Timing: "Duration and offset use seconds. Ease selects the interpolation rule. The curve is the pair of cubic control points in normalized time and value coordinates.",
  Connection: "Target equals source times factor plus offset. The default factor is one. A missing target property uses the source path.",
  Pin: "Position of a property control relative to the object. Start identifies the first keyframe or the owner for frame zero.",
  Keyframe: "One destination in timeline order. Delay is in seconds from 0 to 86400. Automatic starts without a click.",
  slideEffects: "Supported whole-slide transition names. Directional variants use SlideEffect.",
  SlideEffect: "The kind selects the transition. Additional direction, orientation, variant and spoke fields apply only to relevant effects.",
  Animation: "Sequences give ordered destinations for each owner. Transitions are keyed by destination, initial owner or slide-link UUID.",
  Waypoint: "At is a fraction from zero to one. X and Y are offsets from straight travel. Pace samples encode normalized progress.",
  Camera: "Screen position equals world position times zoom plus X and Y. Valid zoom ranges from 0.025 to 8.",
};

function publish(target, sections) {
  const output = sections.join("\n\n") + "\n";
  if (process.argv.includes("--check")) {
    if (readFileSync(target, "utf8") !== output) throw Error("Regenerate " + target);
  } else writeFileSync(target, output);
}
const directory = "docs/reference/types";
if (!process.argv.includes("--check")) mkdirSync(directory, { recursive: true });
const context = {
  Layout: ["Frame layout", "layout.lisp/Frames"], Sizing: ["Child layout", "layout.lisp/Frames"],
  PathContent: ["Embedded content", "api"], Animation: ["Embedded animation", "template.lisp/Templates"],
  Keyframe: ["Keyframe heading", "slides.org/Keyframe"], TextSteps: ["Formatting steps", "warp.lisp/Timing"], Timing: ["Timing rules", "warp.lisp/Timing"],
  Pose: ["Change patches", "warp.lisp/Changes"], Morph: ["Morphs", "warp.lisp/Morphs"],
  Connection: ["Connections", "warp.lisp/Connections"], Pin: ["Property pins", "warp.lisp/Connections"],
  SlideEffect: ["Slide links", "warp.lisp/SlideLinks"], Waypoint: ["Motion", "warp.lisp/Motion"],
  ObjectStyle: ["Paint", "layout.lisp/Paint"], Gradient: ["Paint", "layout.lisp/Paint"],
  TextRun: ["Typography", "layout.lisp/Typography"], Typography: ["Typography", "layout.lisp/Typography"],
};

function describe(type) {
  if (ts.isIndexedAccessTypeNode(type) && ts.isLiteralTypeNode(type.indexType)) {
    const owner = declarations.get(type.objectType.getText());
    const key = type.indexType.literal.text;
    const member = owner && ts.isTypeLiteralNode(owner) && owner.members.find(field => field.name.text === key);
    if (member) return describe(member.type);
  }
  if (ts.isUnionTypeNode(type)) return type.types.map(describe).join(" or ");
  if (ts.isArrayTypeNode(type)) return "List of " + describe(type.elementType);
  if (ts.isTupleTypeNode(type) || ts.isArrayLiteralExpression(type)) {
    return type.elements.map(describe).join(", ");
  }
  if (ts.isNamedTupleMember(type)) return type.name.text + " (" + describe(type.type) + ")";
  if (ts.isTypeLiteralNode(type)) return type.members.map(field => field.name.text + " (" + describe(field.type) + ")").join(", ");
  const text = type.getText();
  const name = text.match(/^typeof (\w+)\[number\]$/)?.[1] ?? text;
  if (declarations.has(name)) return "[" + name + "](" + name + ".md)";
  if (ts.isTypeReferenceNode(type) && type.typeName.getText() === "Record") {
    return "Map of UUIDs to " + describe(type.typeArguments[1]);
  }
  if (name === "Transition") return "[Transition](../warp.lisp/Transitions.md)";
  if (name === "SlideLink") return "[Slide link](../warp.lisp/SlideLinks.md)";
  if (name === "boolean") return "`t` or `nil`";
  return "`" + text + "`";
}

function fields(type) {
  if (ts.isIntersectionTypeNode(type)) return type.types.flatMap(fields);
  if (ts.isTypeReferenceNode(type)) return fields(declarations.get(type.getText()));
  if (!ts.isTypeLiteralNode(type)) return [];
  return type.members.map(field => {
    const key = field.name.text.replace(/[A-Z]/g, letter => "-" + letter.toLowerCase());
    return "| `:" + key + "` | " + describe(field.type) + " |";
  });
}

const index = ["# Data types", "Names in these tables use the [Lisp file syntax](storage.md#lisp-data-syntax). The links lead to individual value definitions. For complete file structures, see [Deck format](storage.md)."];
for (const name of [...declarations.keys()].sort()) {
  const type = declarations.get(name);
  if (!notes[name]) throw Error("Missing type description for " + name);
  const rows = fields(type);
  const [label, page] = context[name] ?? ["Deck format", "storage"];
  const title = name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase());
  publish(directory + "/" + name + ".md", [
    "# " + title, notes[name],
    rows.length ? ["| Field | Value |", "| --- | --- |", ...rows].join("\n") : describe(type),
    "[" + label + "](../" + page + ".md) · [Data types](../types.md)",
  ]);
  index.push("[" + title + "](types/" + name + ".md) · " + notes[name]);
}
publish(directory + ".md", index);
