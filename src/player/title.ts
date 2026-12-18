import { STRINGS } from "../assets/strings.js";

export function presentationTitle(file?: string) {
  return file?.replace(/\.(elucidation|html)$/i, "") || STRINGS.files.name;
}
