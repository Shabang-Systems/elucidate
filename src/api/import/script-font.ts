// DrawingML keeps several faces on one run. Preserve UTF-16 offsets for
// editing and animation even when a character occupies two code units.
const scripts = [
  [/\p{Script=Han}/u, "Hani"], [/[\p{Script=Hiragana}\p{Script=Katakana}ー]/u, "Jpan"],
  [/\p{Script=Hangul}/u, "Hang"], [/\p{Script=Bopomofo}/u, "Hant"],
  [/\p{Script=Arabic}/u, "Arab"], [/\p{Script=Hebrew}/u, "Hebr"],
  [/\p{Script=Thai}/u, "Thai"], [/\p{Script=Devanagari}/u, "Deva"],
  [/\p{Script=Bengali}/u, "Beng"], [/\p{Script=Tamil}/u, "Taml"],
  [/\p{Script=Telugu}/u, "Telu"], [/\p{Script=Kannada}/u, "Knda"],
  [/\p{Script=Gujarati}/u, "Gujr"], [/\p{Script=Malayalam}/u, "Mlym"],
  [/\p{Script=Gurmukhi}/u, "Guru"], [/\p{Script=Khmer}/u, "Khmr"],
] as const;

type Range = { start: number; end: number; slot: "latin" | "ea" | "cs"; script: string };

export function scriptRanges(text: string, language = ""): Range[] {
  if (!/[^\x00-\x7f]/.test(text)) return [{ start: 0, end: text.length, slot: "latin", script: "" }];
  const han = /^ja\b/i.test(language) ? "Jpan" : /^ko\b/i.test(language) ? "Hang"
    : /^zh-(Hant|TW|HK|MO)\b/i.test(language) ? "Hant" : "Hans";
  const ranges: Range[] = [];
  for (const ch of text) {
    const last = ranges[ranges.length - 1];
    const code = last && /[\p{Mark}\u200c\u200d]/u.test(ch) ? last.script
      : scripts.find(([pattern]) => pattern.test(ch))?.[1] ?? "";
    const script = code === "Hani" ? han : code;
    if (last && last.script === script) last.end += ch.length;
    else {
      const start = last?.end ?? 0;
      const slot = !script ? "latin" : ["Jpan","Hang","Hans","Hant"].includes(script) ? "ea" : "cs";
      ranges.push({ start, end: start + ch.length, slot, script });
    }
  }
  return ranges;
}
