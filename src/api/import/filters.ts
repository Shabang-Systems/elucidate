// Each entry pairs the DrawingML filter with its PowerPoint preset and subtype.
type Filter = [name: string, preset: number, subtype: number];
const fixed: Record<string, Filter> = {
  fade: ["fade", 10, 0],
  blindsHorizontal: ["blinds(horizontal)", 3, 5],
  blindsVertical: ["blinds(vertical)", 3, 10],
  checkerAcross: ["checkerboard(across)", 5, 10],
  checkerDown: ["checkerboard(down)", 5, 5],
  boxIn: ["box(in)", 4, 16], boxOut: ["box(out)", 4, 32],
  circleIn: ["circle(in)", 6, 16], circleOut: ["circle(out)", 6, 32],
  diamondIn: ["diamond(in)", 8, 16], diamondOut: ["diamond(out)", 8, 32],
  splitVerticalIn: ["barn(inVertical)", 16, 21], splitVerticalOut: ["barn(outVertical)", 16, 37],
  splitHorizontalIn: ["barn(inHorizontal)", 16, 26], splitHorizontalOut: ["barn(outHorizontal)", 16, 42],
};

// Wipes are named by the fixed visible edge in the editor.
const left: Filter = ["wipe(left)", 22, 8], right: Filter = ["wipe(right)", 22, 2];
const top: Filter = ["wipe(up)", 22, 1], bottom: Filter = ["wipe(down)", 22, 4];
const entrance = { ...fixed, wipe: left, wipeRight: right, wipeTop: top, wipeBottom: bottom };
const exit = { ...fixed, wipe: right, wipeRight: left, wipeTop: bottom, wipeBottom: top };

export function appearanceFilters(entering: boolean): Readonly<Record<string, Filter>> {
  return entering ? entrance : exit;
}
