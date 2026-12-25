// PLATEAU 柏市 LOD1（3D Tiles / Draco 圧縮）から、対象範囲の建物の輪郭と高さを取り出して GeoJSON にする。
// 使い方: npm run data
import { writeFileSync } from "node:fs";
import draco3d from "draco3d";

const BASE = "https://assets.cms.plateau.reearth.io/assets/31/de9642-b7bf-4c9c-9f6a-8ee1e89ce21a/12217_kashiwa-shi_city_2020_citygml_7_op_bldg_3dtiles_lod1/";
const BOX = [139.93, 35.88, 139.97, 35.915];
const RAD = Math.PI / 180;
const draco = await draco3d.createDecoderModule({});

function toLonLat(x, y, z) {
  const a = 6378137, f = 1 / 298.257223563, e2 = f * (2 - f), p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - e2)), n = a;
  for (let i = 0; i < 5; i++) {
    n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
    lat = Math.atan2(z + e2 * n * Math.sin(lat), p);
  }
  return [Math.atan2(y, x) / RAD, lat / RAD, p / Math.cos(lat) - n];
}

function decode(gltfBuf) {
  const len = gltfBuf.readUInt32LE(12);
  const json = JSON.parse(gltfBuf.subarray(20, 20 + len).toString());
  const bin = gltfBuf.subarray(28 + len);
  const rtc = json.extensions?.CESIUM_RTC?.center;
  const out = [];
  for (const mesh of json.meshes) for (const prim of mesh.primitives) {
    const ext = prim.extensions.KHR_draco_mesh_compression;
    const view = json.bufferViews[ext.bufferView];
    const data = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const dec = new draco.Decoder(), buf = new draco.DecoderBuffer(), m = new draco.Mesh();
    buf.Init(new Int8Array(data), data.length);
    const st = dec.DecodeBufferToMesh(buf, m);
    if (!st.ok()) throw new Error(st.error_msg());
    const read = (id) => {
      const arr = new draco.DracoFloat32Array();
      dec.GetAttributeFloatForAllPoints(m, dec.GetAttributeByUniqueId(m, id), arr);
      const r = Float32Array.from({ length: arr.size() }, (_, i) => arr.GetValue(i));
      draco.destroy(arr);
      return r;
    };
    const pos = read(ext.attributes.POSITION), batch = read(ext.attributes._BATCHID);
    const face = new draco.DracoInt32Array(), tris = [];
    for (let i = 0; i < m.num_faces(); i++) {
      dec.GetFaceFromMesh(m, i, face);
      tris.push([face.GetValue(0), face.GetValue(1), face.GetValue(2)]);
    }
    [face, m, buf, dec].forEach((o) => draco.destroy(o));
    out.push({ pos, batch, tris });
  }
  return { rtc, out };
}

const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

/** 底面の三角形をつなぎ、1回しか使われない辺をたどって輪郭にする */
function footprint(tris) {
  const min = Math.min(...tris.flat().map((v) => v[2]));
  const edges = new Map(), pts = new Map();
  const key = (v) => { const k = `${round(v[0], 6)},${round(v[1], 6)}`; pts.set(k, [round(v[0], 6), round(v[1], 6)]); return k; };
  for (const t of tris) {
    if (t.some((v) => v[2] > min + 0.3)) continue;
    const k = t.map(key);
    if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) continue;
    for (let i = 0; i < 3; i++) {
      const a = k[i], b = k[(i + 1) % 3], rev = `${b}|${a}`;
      if (edges.has(rev)) edges.delete(rev); else edges.set(`${a}|${b}`, [a, b]);
    }
  }
  const next = new Map();
  for (const [a, b] of edges.values()) (next.get(a) ?? next.set(a, []).get(a)).push(b);
  const rings = [];
  while (next.size) {
    const start = next.keys().next().value, ring = [start];
    let cur = start;
    for (;;) {
      const list = next.get(cur);
      if (!list) { ring.length = 0; break; }
      const nx = list.pop();
      if (!list.length) next.delete(cur);
      ring.push(nx);
      if (nx === start) break;
      cur = nx;
    }
    if (ring.length >= 4) rings.push(ring.map((k) => pts.get(k)));
  }
  // 輪郭（外周−穴）の面積が底面の三角形の合計と合わなければ、輪郭を作れなかったとみなす
  const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + (p[0] - r[0][0]) * (q[1] - r[0][1]) - (q[0] - r[0][0]) * (p[1] - r[0][1]); }, 0));
  rings.sort((a, b) => area(b) - area(a));
  const want = tris.filter((t) => t.every((v) => v[2] <= min + 0.3)).reduce((s, t) => s + area(t), 0);
  const got = rings.reduce((s, r, i) => s + (i ? -area(r) : area(r)), 0);
  return Math.abs(got - want) <= want * 0.02 ? rings : [];
}

/** 輪郭をたどれない複雑な建物は、底面の三角形をそのまま面にする */
function bottom(tris) {
  const min = Math.min(...tris.flat().map((v) => v[2]));
  return tris.filter((t) => t.every((v) => v[2] <= min + 0.3)).map((t) => [[...t, t[0]].map((v) => [round(v[0], 6), round(v[1], 6)])]);
}

const tileset = await (await fetch(BASE + "tileset.json")).json();
const urls = [];
(function walk(t) {
  const r = t.boundingVolume.region;
  if (r[0] > BOX[2] * RAD || r[2] < BOX[0] * RAD || r[1] > BOX[3] * RAD || r[3] < BOX[1] * RAD) return;
  if (t.content) urls.push(t.content.uri ?? t.content.url);
  (t.children ?? []).forEach(walk);
})(tileset.root);

const features = new Map();
let failed = 0;
for (const [n, u] of urls.entries()) {
  const res = await fetch(new URL(u, BASE));
  if (!res.ok) throw new Error(`${u}: HTTP ${res.status}`);
  const B = Buffer.from(await res.arrayBuffer());
  const [fj, fb, bj, bb] = [12, 16, 20, 24].map((o) => B.readUInt32LE(o));
  const table = JSON.parse(B.subarray(28 + fj + fb, 28 + fj + fb + bj).toString().replace(/\0+$/, ""));
  const fjson = JSON.parse(B.subarray(28, 28 + fj).toString());
  const { rtc, out } = decode(B.subarray(28 + fj + fb + bj + bb));
  const c = rtc ?? fjson.RTC_CENTER ?? [0, 0, 0];
  const byId = new Map();
  for (const { pos, batch, tris } of out) for (const t of tris) {
    const id = batch[t[0]];
    // glTF は Y 上向き → 地心座標は Z 上向き
    const v = t.map((i) => toLonLat(c[0] + pos[i * 3], c[1] - pos[i * 3 + 2], c[2] + pos[i * 3 + 1]));
    (byId.get(id) ?? byId.set(id, []).get(id)).push(v);
  }
  for (const [id, tris] of byId) {
    const gml = table.gml_id[id];
    if (features.has(gml)) continue;
    const [lon, lat] = tris[0][0];
    if (lon < BOX[0] || lon > BOX[2] || lat < BOX[1] || lat > BOX[3]) continue;
    const rings = footprint(tris);
    if (!rings.length) failed++;
    const hs = tris.flat().map((v) => v[2]);
    const at = table.attributes?.[id] ?? {};
    const solid = Math.max(...hs) - Math.min(...hs);
    const h = at["bldg:measuredHeight"] > 0 ? at["bldg:measuredHeight"] : solid;
    features.set(gml, { type: "Feature", properties: { h: round(h, 1) }, geometry: rings.length ? { type: "Polygon", coordinates: rings } : { type: "MultiPolygon", coordinates: bottom(tris) } });
  }
  if (n % 20 === 0) console.log(`${n + 1}/${urls.length}`);
}
const list = [...features.values()];
writeFileSync("public/data/buildings.json", JSON.stringify({ type: "FeatureCollection", features: list }));
console.log("建物", list.length, "三角形で代用した数", failed, "最高", Math.max(...list.map((f) => f.properties.h)));
