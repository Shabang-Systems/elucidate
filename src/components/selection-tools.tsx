import { Hand, Maximize2, MousePointer2 } from "lucide-react";
import { STRINGS } from "../assets/strings.js";

export const pointers = [
  { id: "select", label: STRINGS.editor.select, icon: <MousePointer2 size={20} aria-hidden /> },
  { id: "resize", label: STRINGS.editor.resize, icon: <Maximize2 size={19} aria-hidden /> },
] as const;

export const selectionTools = [
  { label: STRINGS.editor.selectionTools, options: pointers },
  { id: "pan", label: STRINGS.editor.pan, icon: <Hand size={20} aria-hidden /> },
] as const;
