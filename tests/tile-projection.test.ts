import { expect, test } from "bun:test";
import { blindFaces, checkerFace } from "../src/components/cels/tile-projection";

test("checker tiles change faces once and settle back into the same grid", () => {
  for (const horizontal of [true,false]) {
    for (let i=0; i<35; i++) {
      const center = horizontal ? i%7-3 : Math.floor(i/7)-2;
      let front = true;
      for (let frame=0; frame<=60; frame++) {
        const face = checkerFace(i,frame/60,horizontal,center,1,8);
        if (!front) expect(face.front).toBe(false);
        front = face.front;
        expect(face.b.at).toBeGreaterThanOrEqual(face.a.at);
        if (frame === 0 || frame === 60) {
          expect(front).toBe(frame === 0);
          expect(face.a.at).toBeCloseTo(center-.5);
          expect(face.b.at).toBeCloseTo(center+.5);
        }
      }
    }
  }
});

test("blinds share a ridge while rotating and hide back faces", () => {
  for (const count of [14,18]) {
    for (let i=0; i<count; i++) {
      let turned = false;
      for (let frame=0; frame<=60; frame++) {
        const faces = blindFaces(i,count,frame/60,1,12);
        expect(faces.length).toBeGreaterThan(0);
        if (faces.length === 2) {
          expect(faces[0].b).toEqual(faces[1].a);
          turned = true;
        }
        if (frame === 0 || frame === 60) {
          expect(faces).toHaveLength(1);
          expect(faces[0].front).toBe(frame === 0);
          expect(faces[0].a.at).toBeCloseTo(i-count/2);
          expect(faces[0].b.at).toBeCloseTo(i+1-count/2);
        }
      }
      expect(turned).toBe(true);
    }
  }
});
