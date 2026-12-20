import { test, expect } from "bun:test";
import { families } from "../src/api/fonts";
import { mergeFields } from "../src/api/cels/values";
import { interpolateRunMetrics } from "../src/api/cels/run-metrics";
import { defaultText, defaultType } from "../src/api/style";
import { replaceRuns, runType } from "../src/api/text-runs";
import { hasFormat, toggleFormat } from "../src/api/text-format";
import { familyFace } from "../src/api/media/font-family";

test("weight aliases collapse only with an installed parent and preserve embedded IDs", () => {
  expect(families(["IBM Plex Sans", "IBM Plex Sans SemiBold", "IBM Plex Sans Condensed", "Other Light"]))
    .toEqual(["Carlito", "IBM Plex Sans", "IBM Plex Sans Condensed", "Other Light"]);
  expect(familyFace("IBM Plex Mono Semi-Bold")).toEqual({ family: "IBM Plex Mono", weight: 600 });
  expect(familyFace("pdf:assets/one.pdf#IBM Plex Sans SemiBold")).toBeUndefined();
});

test("changing bold leaves independent widths and italic intact", () => {
  const t = runType(defaultType, { fontWidth: 85, fontWeight: 600, italic: true });
  expect(hasFormat(t, "bold")).toBe(false);
  const bold = { ...t, ...toggleFormat(t, "bold", true) };
  expect(bold).toMatchObject({ face: "boldItalic", fontWeight: 700, fontWidth: 85 });
  expect(runType(bold, { bold: false })).toMatchObject({ face: "italic", fontWeight: 400, fontWidth: 85 });
});

test("weight and width animate from the inherited face and remain distinct across ranges", () => {
  expect(mergeFields({face:"bold"}, {fontWeight:500, fontWidth:80}, .5))
    .toMatchObject({fontWeight:600, fontWidth:90});
  const runs = [{start:0,end:1,fontWidth:80}, {start:1,end:2,fontWeight:600}];
  expect(replaceRuns([], 0, 2, 2, runs)).toEqual(runs);
  expect(interpolateRunMetrics(defaultText, { ...defaultText, typography: { ...defaultType, runs } }, .5))
    .toEqual([{start:0,end:1,fontWidth:90}, {start:1,end:2,fontWeight:500}]);
});
