import { expect, test } from "bun:test";
import { fontPayload } from "../src/api/media/font-data";
import { fontAsset } from "../src/api/media/font-assets";
import { fontName, fontSources, fontStack } from "../src/api/media/document-fonts";
import { emptyAnimation } from "../src/api/animation";

test("OpenType faces require an in-bounds OS/2 table and installable embedding", () => {
  for (const magic of [0x10000, 0x4f54544f]) {
    const sfnt = new DataView(new ArrayBuffer(38));
    sfnt.setUint32(0, magic);
    sfnt.setUint16(4, 1);
    sfnt.setUint32(12, 0x4f532f32);
    sfnt.setUint32(20, 28);
    sfnt.setUint32(24, 10);
    expect(fontPayload(sfnt.buffer)).toEqual(sfnt.buffer);
    for (const flag of [2,4,8,256,512]) {
      sfnt.setUint16(36, flag);
      expect(fontPayload(sfnt.buffer)).toBeUndefined();
    }
    sfnt.setUint16(36, 0);
    sfnt.setUint32(20, 29);
    expect(fontPayload(sfnt.buffer)).toBeUndefined();
  }
});

test("EOT envelope lengths, permission bits, origin limits and flags precede face decoding", () => {
  const data = new DataView(new ArrayBuffer(138));
  data.setUint32(0,138,true);
  data.setUint32(4,38,true);
  data.setUint32(8,0x20001,true);
  data.setUint16(34,0x504c,true);
  data.setUint32(100,0x10000);
  data.setUint16(104,1);
  data.setUint32(112,0x4f532f32);
  data.setUint32(120,28);
  data.setUint32(124,10);
  expect(fontPayload(data.buffer)).toEqual(data.buffer.slice(100));
  for (const at of [0,4,8,12,32,34,82,98,137]) {
    const invalid = new DataView(data.buffer.slice(0));
    invalid.setUint8(at,255);
    expect(fontPayload(invalid.buffer)).toBeUndefined();
  }
  for (let size=0; size<138; size++) expect(fontPayload(data.buffer.slice(0,size))).toBeUndefined();
});

test("font assets follow formatted runs through animation while retaining empty style slots", () => {
  const key = "font:assets/a.fntdata,,,assets/b.fntdata#Test Face";
  const typography = {font:key,runs:[{start:0,end:1,font:key}]};
  const changes = {label:{style:{typography}}};
  expect(fontSources({}, {...emptyAnimation, transitions:{
    k:{duration:1,changes,morphs:[],connect:[],disconnect:[]},
  }})).toEqual(["assets/a.fntdata","assets/b.fntdata"]);
  expect(fontAsset(key)?.paths).toEqual(["assets/a.fntdata","","","assets/b.fntdata"]);
  expect(fontName(key)).toBe("Test Face");
  expect(fontStack(key)).toStartWith("Elucidate_a___b,");
  expect(fontAsset(key.replace("assets/a","assets/../a"))).toBeUndefined();
  expect(fontAsset(key.replace(",,,",","))).toBeUndefined();
});

test("document font families keep distinct file names and face slots under CSS case folding", () => {
  const names = ["a_b,c,,", "a,b_c,,", "A_b,c,,", "a-5fb,c,,"];
  const families = names.map(name => {
    const paths = name.split(",").map(stem => stem && "assets/" + stem + ".fntdata");
    return fontAsset("font:" + paths.join(",") + "#Example")!.family.toLowerCase();
  });
  expect(new Set(families).size).toBe(names.length);
  expect(fontAsset("font:assets/Body_1.FNTDATA,,,#Example")?.paths[0]).toBe("assets/Body_1.FNTDATA");
  expect(fontAsset("font:ASSETS/body.fntdata,,,#Example")).toBeUndefined();
});
