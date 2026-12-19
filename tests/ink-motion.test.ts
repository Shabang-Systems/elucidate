import { expect, test } from "bun:test";
import { defaultText } from "../src/api/style";
import { inkMotion, inkPhase, inkRuns } from "../src/api/cels/ink-motion";

const before = { ...defaultText, typography: { ...defaultText.typography!, runs: [
  {start:1,end:4,fill:"#12345600"}, {start:5,end:6,fill:"#112233"},
] } };
const runs = [
  {start:1,end:2,fill:"#123456"}, {start:2,end:4,fill:"#FF000080"}, {start:5,end:6,fill:"#11223300"},
];
const change = {appear:"flyRight", disappear:"wipe", style:{typography:{runs}}};

test("a partial text effect moves adjacent colors together and isolates a simultaneous exit", () => {
  const motion = inkMotion(before, change, 7)!;
  expect(motion.offsets).toEqual([0,1,4,5,6,7]);
  expect(motion.units.map(u => u.side)).toEqual([undefined,"appear",undefined,"disappear",undefined]);
  const fixed = inkRuns(runs, motion.units, change, .5);
  expect(fixed.filter(r => r.fill !== "transparent").map(r => r.start)).toEqual([0,4,6]);
  const entering = inkRuns(runs, motion.units, change, .5, undefined, 1);
  expect(entering.filter(r => r.fill !== "transparent")).toEqual(runs.slice(0,2));
  const exiting = inkRuns(before.typography.runs, motion.units, change, .5, undefined, 3);
  expect(exiting.filter(r => r.fill !== "transparent")).toEqual([before.typography.runs[1]]);
});

test("reverse stagger moves only the active letters and leaves held ink in the static layer", () => {
  const steps = { unit:"character" as const, offsets:[1,2,3,4], interval:.4, backwards:true };
  const patch = {...change,disappear:"fade"};
  const {units} = inkMotion(before, patch, 7, steps)!;
  expect(units.slice(1,4).map(u => inkPhase(u,.1,steps))).toEqual([0,0,expect.closeTo(.5)]);
  const fixed = inkRuns(runs, units, patch, .1, steps);
  expect(fixed.filter(r => r.fill === "transparent").map(r => r.start)).toEqual([3]);
  expect(inkMotion(before,{...patch,appear:"fade"},7,steps)).toBeUndefined();
  expect(inkMotion(before,{...change,show:true},7)).toBeUndefined();
  expect(inkMotion(before,{...change,paragraphs:[1]},7)).toBeUndefined();
});
