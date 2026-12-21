import { CodeXml, VectorPolygon, Image, FileText, Sigma, Frame, PenTool, Spline, SquarePlus, Type } from "lucide-react";
import { selectionTools } from "./selection-tools";
import { RectangleHorizontal, Circle, Slash, Pencil } from "lucide-react";
import { STRINGS } from "../assets/strings.js";

const shapes = [
  { id: "rectangle", label: STRINGS.editor.rectangle, icon: <RectangleHorizontal size={20} aria-hidden /> },
  { id: "circle", label: STRINGS.editor.circle, icon: <Circle size={20} aria-hidden /> },
  { id: "line", label: STRINGS.editor.line, icon: <Slash size={18} aria-hidden /> },
  { id: "sketch", label: STRINGS.editor.sketch, icon: <Pencil size={19} aria-hidden /> },
] as const;

export const formats = [
  { id: "html", label: STRINGS.media.html, icon: <CodeXml size={20} aria-hidden /> },
  { id: "svg", label: STRINGS.media.svg, icon: <VectorPolygon size={20} aria-hidden /> },
  { id: "image", label: STRINGS.media.image, icon: <Image size={20} aria-hidden /> },
  { id: "pdf", label: STRINGS.media.pdf, icon: <FileText size={20} aria-hidden /> },
] as const;

export const textTool = { id: "text", label: STRINGS.editor.text, icon: <Type size={20} aria-hidden /> } as const;
export const drawingTools = [
  { id: "frame", label: STRINGS.editor.frame, icon: <Frame size={20} aria-hidden /> },
  { label: STRINGS.editor.shapes, options: shapes },
  { label: STRINGS.editor.penTools, options: [
    { id: "pen", label: STRINGS.editor.pen, icon: <PenTool size={20} aria-hidden /> },
    { id: "bend", label: STRINGS.editor.bend, icon: <Spline size={20} aria-hidden /> },
  ] },
] as const;

export const designTools = [
  ...selectionTools,
  { id: "slide", label: STRINGS.editor.slide, icon: <SquarePlus size={20} aria-hidden /> },
  ...drawingTools,
  { label: STRINGS.equation.tools, options: [
    textTool,
    { id: "math", label: STRINGS.equation.label, icon: <Sigma size={20} aria-hidden /> },
  ] },
  { label: STRINGS.media.title, options: formats },
] as const;
