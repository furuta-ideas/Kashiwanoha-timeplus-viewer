// 将来イメージ（203X年）の建物データを作り、今の建物に「模型では無くなる」印を付ける。
import { readFileSync, writeFileSync } from "node:fs";
import { SHAPES, MASK, KEEP, CLEAR, base, lonlat, pixel, inside } from "./future-shapes.mjs";

const COLOR = { dark: "#6d7270", wood: "#c9ab72", brown: "#8d6b5a" };
const r6 = (p) => p.map((v) => Math.round(v * 1e6) / 1e6);
const ring = (poly) => { const a = poly.map((p) => r6(lonlat(p))); return [[...a, a[0]]]; };
const feature = (poly, properties) => ({ type: "Feature", properties, geometry: { type: "Polygon", coordinates: ring(poly) } });
const shrink = (poly, k) => { const c = [0, 1].map((i) => poly.reduce((s, p) => s + p[i], 0) / poly.length); return poly.map((p) => p.map((v, i) => c[i] + (v - c[i]) * k)); };

const out = [];
for (const s of SHAPES) {
  const b = base(s);
  out.push(feature(b, { b: 0, h: s.h, c: COLOR[s.c] ?? "#f6f4ee", ...(s.y && { y: 1 }) }));
  if (s.top) out.push(feature(shrink(b, 0.62), { b: s.h, h: s.h + 0.6, c: s.top === 2 ? "#3a4f8f" : "#7ba35a", ...(s.y && { y: 1 }) })); // 屋上の太陽光パネル／緑
}
writeFileSync("public/data/future.json", JSON.stringify({ type: "FeatureCollection", features: out }));

const file = "public/data/buildings.json", now = JSON.parse(readFileSync(file, "utf8"));
const bases = SHAPES.map(base);
let gone = 0;
for (const f of now.features) {
  delete f.properties.x;
  delete f.properties.y;
  const o = f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry.coordinates.flatMap((p) => p[0]);
  const c = pixel([0, 1].map((i) => o.reduce((s, p) => s + p[i], 0) / o.length));
  if (inside(c, CLEAR) || bases.some((b, i) => SHAPES[i].y && inside(c, b))) f.properties.y = 1; // 2024年の写真で無くなっている建物
  if ((inside(c, MASK) && !inside(c, KEEP)) || inside(c, CLEAR) || bases.some((b) => inside(c, b))) { f.properties.x = 1; gone++; }
}
writeFileSync(file, JSON.stringify(now));
console.log("将来の建物", SHAPES.length, "／模型で置き換わる今の建物", gone);
