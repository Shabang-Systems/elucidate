import { createContext } from "react";
import type { Widget } from "../../api/cels/widgets";

export const WidgetContext = createContext(new Map<string, Widget>());
