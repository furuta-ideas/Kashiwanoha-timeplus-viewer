import maplibregl, { type FilterSpecification, type MapGeoJSONFeature } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
import { BUILDING_YEARS, ERAS, EVENTS, FIRST, FIRST_3D, FUTURE, FUTURE_TEXT, LAST, MODEL_PHOTOS, PLACES, type Era } from "./data";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

const CENTER: [number, number] = [139.952216, 35.893448];
const HOME_2D = { center: CENTER, zoom: 14.6, pitch: 0, bearing: 0 };
const HOME_3D = { center: [139.9521, 35.8944] as [number, number], zoom: 15.3, pitch: 58, bearing: -28 };
const HOME_FUTURE = { center: [139.9513, 35.8985] as [number, number], zoom: 15.6, pitch: 58, bearing: -28 };
const FADE = calm ? 0 : 600;
const HOME_COMPARE = { center: [139.9519, 35.8965] as [number, number], zoom: 14.8, pitch: 0, bearing: 0 };
const isFuture = () => year > LAST;
/** 比較中は、左右の位置をそろえるため真上からの表示だけにする */
const use3d = () => want3d && left === null;
const home = () => (left !== null ? HOME_COMPARE : isFuture() ? (want3d ? HOME_FUTURE : { ...HOME_FUTURE, pitch: 0, bearing: 0 }) : can3d(year) && want3d ? HOME_3D : HOME_2D);

/** 模型の画像の四隅（scripts/future-shapes.mjs の IMAGE_BOX から計算） */
const FUTURE_CORNERS: [[number, number], [number, number], [number, number], [number, number]] = [[139.9489973,35.9026605],[139.9567221,35.9026605],[139.9567221,35.8948386],[139.9489973,35.8948386]];

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 5 8 12l7.5 7 1.8-1.9L11.9 12l5.4-5.1z"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5 16 12l-7.5 7-1.8-1.9L12.1 12 6.7 6.9z"/></svg>',
};

const eraOf = (year: number): Era => [...ERAS].reverse().find((e) => e.from <= year) ?? ERAS[0];
const can3d = (y: number) => y >= FIRST_3D;

// ---- 写真の欠け（黒い部分）を透明にして、下の縞模様を見せる ----
maplibregl.addProtocol("gaps", async (params, abort) => {
  const res = await fetch(params.url.replace("gaps://", "https://"), { signal: abort.signal });
  // 404 は「その場所の写真がない」だけなので、地図側で無視できるよう status を付ける
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
  const bmp = await createImageBitmap(await res.blob());
  const cv = document.createElement("canvas");
  cv.width = bmp.width;
  cv.height = bmp.height;
  const cx = cv.getContext("2d", { willReadFrequently: true })!;
  cx.drawImage(bmp, 0, 0);
  const img = cx.getImageData(0, 0, cv.width, cv.height), d = img.data;
  const RUN = 24; // 横に24点以上続く黒だけを欠けとみなす（森の影を消さないため）
  let changed = false;
  let min = RUN;
  for (let pass = 0; pass < 2; pass++) for (let y = 0; y < cv.height; y++) {
    let start = -1;
    for (let x = 0; x <= cv.width; x++) {
      const i = (y * cv.width + x) * 4;
      const black = x < cv.width && d[i] < 5 && d[i + 1] < 5 && d[i + 2] < 5;
      if (black && start < 0) start = x;
      if (!black && start >= 0) {
        if (x - start >= min) {
          for (let k = start; k < x; k++) d[(y * cv.width + k) * 4 + 3] = 0;
          changed = true;
        }
        start = -1;
      }
    }
    // 欠けのある画像だけ、2回目で縁に残った短い黒も消す
    if (y === cv.height - 1) { if (!changed) break; min = 3; }
  }
  if (!changed) return { data: bmp };
  cx.putImageData(img, 0, 0);
  return { data: await createImageBitmap(cv) };
});

const tileUrl = (e: Era) => e.url ? location.origin + e.url : `${e.gaps ? "gaps" : "https"}://cyberjapandata.gsi.go.jp/xyz/${e.id}/{z}/{x}/{y}.${e.ext}`;

const rasterSource = (e: Era): maplibregl.RasterSourceSpecification => ({
  type: "raster", tiles: [tileUrl(e)], tileSize: e.url ? 512 : 256, minzoom: e.min, maxzoom: e.max,
  bounds: e.url ? [139.931, 35.8845, 139.9655, 35.9165] : [139.905, 35.862, 139.999, 35.935],
});

const map = new maplibregl.Map({
  container: "map",
  style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#cfd8c2" } }] },
  ...HOME_3D,
  minZoom: 13,
  maxZoom: 17.8,
  maxPitch: 68,
  maxBounds: [[139.922, 35.873], [139.982, 35.921]],
  attributionControl: false,
  fadeDuration: 0,
});

let year = LAST; // 比較中は右側の年
let left: number | null = null; // 比較中の左側の年。比較していなければ null
let side: "left" | "right" = "right"; // 年表で動かす側
const cur = () => (side === "left" && left !== null ? left : year);
let shown: Era | null = null;
let ready = false;
let want3d = true;
let settle = 0;
let goal: { pitch: number; bearing: number; center?: [number, number]; zoom?: number } | null = null; // 視点を切り替えている途中の行き先

// ---- 地図の絵（縞模様と名札） ----
function hatch(): ImageData {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 16;
  const cx = cv.getContext("2d")!;
  cx.fillStyle = "#cfd8c2";
  cx.fillRect(0, 0, 16, 16);
  cx.strokeStyle = "#b9c5a9";
  cx.lineWidth = 3;
  for (const o of [-16, 0, 16]) { cx.beginPath(); cx.moveTo(o - 2, 18); cx.lineTo(o + 18, -2); cx.stroke(); }
  return cx.getImageData(0, 0, 16, 16);
}

function nameplate(text: string): ImageData {
  const r = 2, cv = document.createElement("canvas"), font = `700 ${14 * r}px "Noto Sans JP", sans-serif`;
  let cx = cv.getContext("2d")!;
  cx.font = font;
  const w = Math.ceil(cx.measureText(text).width) + 20 * r, h = 26 * r, tail = 8 * r;
  cv.width = w;
  cv.height = h + tail;
  cx = cv.getContext("2d")!;
  cx.fillStyle = "#ffffff";
  cx.beginPath();
  cx.roundRect(0, 0, w, h, 6 * r);
  cx.moveTo(w / 2 - 6 * r, h - 1);
  cx.lineTo(w / 2, h + tail);
  cx.lineTo(w / 2 + 6 * r, h - 1);
  cx.fill();
  cx.fillStyle = "#24421a";
  cx.font = font;
  cx.textBaseline = "middle";
  cx.textAlign = "center";
  cx.fillText(text, w / 2, h / 2 + r);
  return cx.getImageData(0, 0, cv.width, cv.height);
}

async function addPlaces(map: maplibregl.Map) {
  await document.fonts.load('700 14px "Noto Sans JP"', PLACES.map((p) => p.name).join("")).catch(() => undefined);
  PLACES.forEach((p, i) => map.addImage(`p${i}`, nameplate(p.name), { pixelRatio: 2 }));
  map.addSource("places", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: PLACES.map((p, i) => ({
        type: "Feature", geometry: { type: "Point", coordinates: p.at },
        properties: { icon: `p${i}`, from: p.from, to: p.to ?? 9999, rank: p.rank },
      })),
    },
  });
  map.addLayer({
    id: "places", type: "symbol", source: "places",
    layout: { "icon-image": ["get", "icon"], "icon-anchor": "bottom", "icon-padding": 4, "symbol-sort-key": ["get", "rank"] },
  });
}

const placeFilter = (y: number) => ["all", ["<=", ["get", "from"], y], [">=", ["get", "to"], y]] as FilterSpecification;

map.on("load", async () => {
  map.addImage("hatch", hatch());
  map.setPaintProperty("bg", "background-pattern", "hatch");

  for (const e of ERAS) {
    map.addSource(e.id, rasterSource(e));
    map.addLayer({
      id: e.id, type: "raster", source: e.id, layout: { visibility: "none" },
      paint: { "raster-opacity": 0, "raster-opacity-transition": { duration: FADE, delay: 0 }, "raster-fade-duration": 150 },
    });
  }

  // 将来イメージの地面。3Dのときは建物を消した版、真上からのときは模型の写真そのもの
  for (const kind of ["top", "ground"]) {
    map.addSource(`future-${kind}`, { type: "image", url: `/future/${kind}.webp`, coordinates: FUTURE_CORNERS });
    map.addLayer({
      id: `future-${kind}`, type: "raster", source: `future-${kind}`, layout: { visibility: "none" },
      paint: { "raster-opacity": 0, "raster-opacity-transition": { duration: FADE, delay: 0 }, "raster-fade-duration": 0 },
    });
  }

  map.addSource("buildings", { type: "geojson", data: "/data/buildings.json", tolerance: 0.1 });
  map.addLayer({
    id: "buildings", type: "fill-extrusion", source: "buildings", layout: { visibility: "none" },
    paint: {
      "fill-extrusion-color": ["interpolate", ["linear"], ["get", "h"], 0, "#d9dccf", 12, "#e9e6da", 40, "#f3efe4", 120, "#ffffff"],
      "fill-extrusion-height": 0,
      "fill-extrusion-height-transition": { duration: calm ? 0 : 900, delay: 0 },
      "fill-extrusion-opacity": 0.94,
    },
  });
  map.addSource("future-buildings", { type: "geojson", data: "/data/future.json", tolerance: 0.1 });
  map.addLayer({
    id: "future-buildings", type: "fill-extrusion", source: "future-buildings", layout: { visibility: "none" },
    paint: {
      "fill-extrusion-color": ["get", "c"], "fill-extrusion-base": 0, "fill-extrusion-height": 0,
      "fill-extrusion-height-transition": { duration: calm ? 0 : 900, delay: 0 },
      "fill-extrusion-base-transition": { duration: calm ? 0 : 900, delay: 0 },
    },
  });
  map.setLight({ anchor: "map", position: [1.4, 210, 40], intensity: 0.38, color: "#fffaf0" });

  await addPlaces(map);

  ready = true;
  render();
});

map.on("click", "places", (ev) => {
  const f = ev.features?.[0] as MapGeoJSONFeature | undefined;
  if (f?.geometry.type === "Point") map.easeTo({ center: f.geometry.coordinates as [number, number], zoom: Math.max(map.getZoom(), 16) });
});

// ---- 写真が読めないときの案内 ----
const failed = new Set<string>();
map.on("error", (ev) => {
  const id = (ev as unknown as { sourceId?: string }).sourceId;
  if (!id) { console.error(ev.error); return; }
  failed.add(id);
  if (id === shown?.id) toast("写真の一部を読み込めませんでした。通信状況を確認してください。");
  if (id === "buildings" || id.startsWith("future")) toast("街のデータを読み込めませんでした。通信状況を確認してください。");
});
let toastTimer = 0;
function toast(msg: string) {
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ($("toast").hidden = true), 5000);
}

// ---- 写真の切り替え ----
function showEra(era: Era) {
  if (!ready || era === shown) return;
  shown = era;
  map.setLayoutProperty(era.id, "visibility", "visible");
  map.moveLayer(era.id, "future-top");
  // 直前の写真は残したまま、新しい写真を上に重ねていく
  requestAnimationFrame(() => map.setPaintProperty(era.id, "raster-opacity", 1));
  clearTimeout(settle);
  settle = window.setTimeout(function tidy() {
    if (shown !== era) return;
    // 新しい写真が読み終わるまで、前の写真を消さない（最長4秒）
    if (!map.isSourceLoaded(era.id) && performance.now() < limit) { settle = window.setTimeout(tidy, 200); return; }
    const i = ERAS.indexOf(era);
    for (const e of ERAS) {
      if (e === era) continue;
      map.setPaintProperty(e.id, "raster-opacity", 0);
      // 前後の写真は透明のまま先読みしておく
      map.setLayoutProperty(e.id, "visibility", Math.abs(ERAS.indexOf(e) - i) === 1 ? "visible" : "none");
    }
  }, FADE + 100);
  const limit = performance.now() + 4000;
  if (failed.has(era.id)) failed.delete(era.id);
}

let filterKey = 0;
/** 建物のデータがある年は3D。その年にある建物だけを出す */
function apply3d() {
  const on = !!shown && can3d(year) && use3d(), future = isFuture();
  for (const [kind, show] of [["top", future && !on], ["ground", future && on]] as const) {
    const id = `future-${kind}`;
    if (show) map.setLayoutProperty(id, "visibility", "visible");
    map.setPaintProperty(id, "raster-opacity", show ? 1 : 0);
  }
  map.setLayoutProperty("future-buildings", "visibility", on && future ? "visible" : "none");
  map.setPaintProperty("future-buildings", "fill-extrusion-height", on && future ? ["get", "h"] : 0);
  map.setPaintProperty("future-buildings", "fill-extrusion-base", on && future ? ["get", "b"] : 0);
  // f: 建った年 / t: 最後にある年 / x: 模型では別の建物に置き換わる
  const key = future ? FUTURE : (BUILDING_YEARS.findLast((y) => y <= year) ?? 0);
  if (key !== filterKey) {
    filterKey = key;
    const has = ["all", ["<=", ["coalesce", ["get", "f"], 0], key], [">=", ["coalesce", ["get", "t"], 9999], key]];
    map.setFilter("buildings", (future ? [...has, ["!", ["has", "x"]]] : has) as FilterSpecification);
  }
  map.setLayoutProperty("buildings", "visibility", on ? "visible" : "none");
  map.setPaintProperty("buildings", "fill-extrusion-height", on ? ["get", "h"] : 0);
  if (on) {
    map.dragRotate.enable();
    map.touchZoomRotate.enableRotation();
    map.touchPitch.enable();
  } else {
    map.dragRotate.disable();
    map.touchZoomRotate.disableRotation();
    map.touchPitch.disable();
  }
  if (on === (goal ? goal.pitch > 0 : map.getPitch() > 1)) return;
  goal = on ? isFuture() ? HOME_FUTURE : { pitch: HOME_3D.pitch, bearing: HOME_3D.bearing } : { pitch: 0, bearing: 0 };
  tilt();
}

function tilt() {
  const g = goal;
  if (!g) return;
  map.easeTo({ ...g, duration: calm ? 0 : 800 });
  map.once("moveend", () => { if (goal === g && Math.abs(map.getPitch() - g.pitch) < 1 && (!g.zoom || Math.abs(map.getZoom() - g.zoom) < 0.05)) goal = null; });
}

// 指で動かし始めたら、自動の視点移動はやめる
map.on("dragstart", () => { goal = null; });

// ---- 画面の文字と年表 ----
function render() {
  const y = cur(), era = eraOf(y), future = y > LAST;
  $("year").innerHTML = `${label(y)}<small>年</small>`;
  const ev = [...EVENTS].reverse().find((e) => e.year <= y)!;
  const now = future || ev.year === y;
  $("event").textContent = future ? FUTURE_TEXT.event : now ? ev.text : `${ev.date}：${ev.text}`;
  $("event").classList.toggle("past", !now);
  $("photo").textContent = future ? FUTURE_TEXT.photo : y > era.to ? `写真は${era.label}のもの（この年はなし）` : `写真は${era.label}に撮影`;
  $("home").textContent = left !== null || future ? "全体" : "駅前";
  const anyFuture = future || (left !== null && (left > LAST || year > LAST)); // 比較中は両側の出典を示す
  $("credit").textContent = anyFuture ? "出典：国土地理院、国土交通省 PLATEAU、まちづくりビジョン2018年度版の模型を加工" : `出典：国土地理院${era.id === "photo2024" ? "撮影の空中写真（2024年撮影）、国土交通省 PLATEAU" : can3d(y) && left === null ? `（${era.credit}）、国土交通省 PLATEAU` : left !== null ? "" : `（${era.credit}）`}を加工して作成`;
  const range = $<HTMLInputElement>("range");
  range.value = String(y);
  range.setAttribute("aria-valuetext", future ? "203X年 将来イメージ" : `${y}年`);
  $<HTMLButtonElement>("prev").disabled = y <= FIRST;
  $<HTMLButtonElement>("next").disabled = y >= FUTURE;
  $("view3d").hidden = left !== null || !can3d(y);
  $("view3d").setAttribute("aria-pressed", String(want3d));
  $("view3d").textContent = want3d ? "真上から" : "3Dで見る";
  $("model").hidden = !future;
  document.querySelectorAll<HTMLElement>("#dots i").forEach((d) => d.classList.toggle("on", d.dataset.id === (future ? "future" : era.id)));
  if (left !== null) {
    for (const [id, v] of [["left", left], ["right", year]] as const) {
      $(`side-${id}`).innerHTML = `${label(v)}年${v > LAST ? "<small>将来イメージ</small>" : ""}`;
      $(`side-${id}`).setAttribute("aria-pressed", String(side === id));
    }
    showLeft();
  }
  if (!ready) return;
  map.setFilter("places", placeFilter(year));
  showEra(eraOf(year));
  apply3d();
  if (isFuture() !== wasFuture) {
    wasFuture = isFuture();
    if (wasFuture && left === null) { goal = want3d ? HOME_FUTURE : { ...HOME_FUTURE, pitch: 0, bearing: 0 }; tilt(); } // 変わる場所（駅の北側）へ寄る
  }
}

const label = (y: number) => (y > LAST ? "203X" : String(y));
let wasFuture = false;
/** 最後の写真より先は、その年か203X年のどちらかに寄せる */
function go(y: number) {
  const v = y > LAST ? ((y - LAST) * 2 >= FUTURE - LAST ? FUTURE : LAST) : Math.max(FIRST, y);
  if (side === "left" && left !== null) left = v;
  else year = v;
  render();
}

// ---- くらべる：左の年代をもう1枚の地図で重ね、境目の線で見比べる ----
let leftMap: maplibregl.Map | null = null;
let leftReady = false;
function follow() {
  leftMap?.jumpTo({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding() });
}
function showLeft() {
  if (!leftMap || !leftReady || left === null) return;
  const m = leftMap, era = eraOf(left), future = left > LAST;
  if (!m.getSource(era.id)) {
    m.addSource(era.id, rasterSource(era));
    m.addLayer({ id: era.id, type: "raster", source: era.id, paint: { "raster-fade-duration": 150 } }, "places");
  }
  if (future && !m.getSource("future-top")) {
    m.addSource("future-top", { type: "image", url: "/future/top.webp", coordinates: FUTURE_CORNERS });
    m.addLayer({ id: "future-top", type: "raster", source: "future-top" }, "places");
  }
  for (const e of ERAS) if (m.getLayer(e.id)) m.setLayoutProperty(e.id, "visibility", e === era ? "visible" : "none");
  if (m.getLayer("future-top")) m.setLayoutProperty("future-top", "visibility", future ? "visible" : "none");
  m.setFilter("places", placeFilter(left));
}
function setSplit(v: number) {
  const p = Math.min(95, Math.max(5, v));
  document.body.style.setProperty("--split", `${p}%`);
  $("divider").setAttribute("aria-valuenow", String(Math.round(p)));
}
function startCompare() {
  stop();
  left = FIRST;
  if (year === FIRST) year = FUTURE;
  side = "right";
  setSplit(50);
  document.body.classList.add("comparing");
  for (const id of ["left-map", "divider", "sides"]) $(id).hidden = false;
  $("compare").textContent = "比較を終える";
  const m = (leftMap = new maplibregl.Map({
    container: "left-map", interactive: false, attributionControl: false, fadeDuration: 0, minZoom: 13, maxZoom: 17.8,
    style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#cfd8c2" } }] },
  }));
  follow();
  map.on("move", follow);
  m.on("error", (ev) => { if ((ev as unknown as { sourceId?: string }).sourceId) toast("写真の一部を読み込めませんでした。通信状況を確認してください。"); });
  m.on("load", async () => {
    m.addImage("hatch", hatch());
    m.setPaintProperty("bg", "background-pattern", "hatch");
    await addPlaces(m);
    if (leftMap !== m) return; // 読み込み中に比較を終えた
    leftReady = true;
    showLeft();
  });
  render();
  if (!ready) return;
  apply3d();
  goal = HOME_COMPARE;
  tilt();
}
function endCompare() {
  stop();
  map.off("move", follow);
  leftMap?.remove();
  leftMap = null;
  leftReady = false;
  left = null;
  side = "right";
  document.body.classList.remove("comparing");
  for (const id of ["left-map", "divider", "sides"]) $(id).hidden = true;
  $("compare").textContent = "くらべる";
  goal = null;
  render();
  if (ready) apply3d();
}

const at = (y: number) => (y - FIRST) / (FUTURE - FIRST);
$("dots").innerHTML = ERAS.map((e) => `<i data-id="${e.id}" style="--p:${at(e.from)}"></i>`).join("")
  + `<i data-id="future" style="--p:1"></i><b style="--p:${at(LAST)}"></b>`
  + [1961, 1974, 1987, 2008, 2024].map((y) => `<span style="--p:${at(y)}">${y}</span>`).join("") + `<span style="--p:1">203X</span>`;

const range = $<HTMLInputElement>("range");
range.min = String(FIRST);
range.max = String(FUTURE);
range.addEventListener("input", () => { stop(); go(Number(range.value)); });
$("prev").innerHTML = ICON.prev;
$("next").innerHTML = ICON.next;
$("prev").addEventListener("click", () => { stop(); go([...ERAS].reverse().find((e) => e.from < cur())?.from ?? FIRST); });
$("next").addEventListener("click", () => { stop(); go(ERAS.find((e) => e.from > cur())?.from ?? FUTURE); });

// ---- 自動再生：写真と出来事のある年を順に訪ねる ----
const STOPS = [...new Set([...ERAS.map((e) => e.from), ...EVENTS.map((e) => e.year)])].filter((y) => y >= FIRST && y <= LAST).sort((a, b) => a - b).concat(FUTURE);
let timer = 0;
function stop() {
  clearTimeout(timer);
  timer = 0;
  $("play").innerHTML = ICON.play;
  $("play").setAttribute("aria-label", "自動再生");
}
function step() {
  const nx = STOPS.find((y) => y > cur());
  if (nx === undefined) return stop();
  go(nx);
  timer = window.setTimeout(step, 2200);
}
$("play").addEventListener("click", () => {
  if (timer) return stop();
  if (cur() >= LAST) go(FIRST);
  $("play").innerHTML = ICON.pause;
  $("play").setAttribute("aria-label", "止める");
  timer = window.setTimeout(step, 2200);
});
stop();

// ---- ボタン ----
$("view3d").addEventListener("click", () => { want3d = !want3d; render(); if (ready) apply3d(); });
$("home").addEventListener("click", () => map.easeTo({ ...home(), duration: calm ? 0 : 800 }));

$("compare").addEventListener("click", () => (left === null ? startCompare() : endCompare()));
for (const id of ["left", "right"] as const) $(`side-${id}`).addEventListener("click", () => { stop(); side = id; render(); });
const divider = $("divider");
divider.addEventListener("pointerdown", (ev) => { ev.preventDefault(); divider.setPointerCapture(ev.pointerId); divider.focus({ preventScroll: true }); });
divider.addEventListener("pointermove", (ev) => { if (divider.hasPointerCapture(ev.pointerId)) setSplit((ev.clientX / innerWidth) * 100); });
divider.addEventListener("keydown", (ev) => {
  const d = ev.key === "ArrowLeft" ? -5 : ev.key === "ArrowRight" ? 5 : 0;
  if (d) { ev.preventDefault(); setSplit(Number(divider.getAttribute("aria-valuenow")) + d); }
});

const list = $<HTMLDialogElement>("list");
$("events").innerHTML = EVENTS.map((e, i) => `<li><button type="button" data-i="${i}"><b>${e.date}</b><span>${e.text}</span></button><a href="${e.source}" target="_blank" rel="noopener" aria-label="${e.date}の出典 ${e.by}">出典</a></li>`).join("");
$("events").addEventListener("click", (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>("button[data-i]");
  if (!b) return;
  stop();
  go(EVENTS[Number(b.dataset.i)].year);
  list.close();
});
$("open-list").addEventListener("click", () => { stop(); list.showModal(); });
$("close-list").addEventListener("click", () => list.close());
list.addEventListener("click", (ev) => { if (ev.target === list) list.close(); });

const photos = $<HTMLDialogElement>("photos");
$("model").addEventListener("click", () => {
  stop();
  if (!$("model-list").childElementCount) $("model-list").innerHTML = MODEL_PHOTOS.map((p) => `<figure><img src="${p.src}" alt="${p.text}"><figcaption>${p.text}</figcaption></figure>`).join("");
  photos.showModal();
});
$("close-photos").addEventListener("click", () => photos.close());
photos.addEventListener("click", (ev) => { if (ev.target === photos) photos.close(); });

// 下のパネルに隠れない範囲を地図の中心にする
let panelHeight = 0;
new ResizeObserver(() => {
  const h = $("panel").offsetHeight;
  if (h === panelHeight) return;
  panelHeight = h;
  document.body.style.setProperty("--panel", `${h}px`);
  map.setPadding({ top: 40, bottom: h, left: 0, right: 0 });
  tilt(); // setPadding は視点の動きを止めるので、途中なら続きを動かす
}).observe($("panel"));

render();
if (import.meta.env.DEV) Object.assign(window, { map, go });
