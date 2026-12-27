// 挿絵（きのうの振り返り、docs/lookback.md 3 章）の「上から見た絵」に敷く、地図の下絵の道具
// （2026-12-27 渡辺さん「フリーで使える地図や天気図を使うと良くなりますか？」「よく使うものはツールとしておいておくといいですね」）。
// 図の役は、絵に { t: "map", v: 範囲, x, y, w } を 1 つ置くだけ。陸の形は、送る道具がここで描く（記事は海岸線を持たない）。
// 地点を絵のどこに置くかは、この道具に聞く（手で目分量にしない）：
//   node scripts/lookback-sketch-map.mjs <範囲> <x> <y> <w> [経度,緯度 …]
// 海岸線は public/data/coast-japan.json（出典：Natural Earth、パブリックドメイン。台風の面と同じ物）。
import { readFileSync } from "node:fs";

/** よく使う範囲（経度・緯度）。足すときは、ここと docs/lookback.md に。 */
export const SKETCH_MAP_VIEWS = {
  shikoku: { name: "四国", w: 131.6, e: 135.0, s: 32.6, n: 34.35 },
  kochi: { name: "高知県", w: 132.55, e: 134.4, s: 32.65, n: 33.95 },
  nishinihon: { name: "西日本", w: 126.5, e: 137.5, s: 29.5, n: 36.5 },
};
/** よく使う地点（経度・緯度）：高知と周りの地点、上空の観測の地点、岬。 */
export const SKETCH_MAP_PLACES = {
  高知: [133.55, 33.567], 後免: [133.643, 33.59], 安芸: [133.922, 33.492], 室戸岬: [134.177, 33.252], 須崎: [133.275, 33.385],
  窪川: [133.125, 33.213], 江川崎: [132.792, 33.172], 宿毛: [132.695, 32.92], 本山: [133.585, 33.757], 足摺岬: [133.01, 32.722],
  潮岬: [135.757, 33.45], 福岡: [130.375, 33.582], 松江: [133.065, 35.457],
};
/** 陸の線（d）の字数の上限（shared/lookback.ts の SCREEN_LIMITS.sketchLand と同じ。試験が見張る）。 */
export const SKETCH_LAND_MAX = 8000;

let coastCache = null;
const coastOf = () => (coastCache ??= JSON.parse(readFileSync(new URL("../public/data/coast-japan.json", import.meta.url), "utf8")));

/** 四角で切る（陸の輪を、絵の枠の中だけにする）。 */
function clip(poly, x0, y0, x1, y1) {
  const lerpX = (a, b, x) => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
  const lerpY = (a, b, y) => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y];
  const edges = [[(p) => p[0] >= x0, (a, b) => lerpX(a, b, x0)], [(p) => p[0] <= x1, (a, b) => lerpX(a, b, x1)], [(p) => p[1] >= y0, (a, b) => lerpY(a, b, y0)], [(p) => p[1] <= y1, (a, b) => lerpY(a, b, y1)]];
  for (const [inside, cut] of edges) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (inside(a)) { out.push(a); if (!inside(b)) out.push(cut(a, b)); } else if (inside(b)) out.push(cut(a, b));
    }
    poly = out;
    if (!poly.length) break;
  }
  return poly;
}

/**
 * 範囲 v を、左上 (x, y)・横幅 w の四角に置く。高さは範囲の形から決まる（緯度の真ん中で縦横をそろえる）。
 * 返し：{ h, at(地点の名前 か [経度, 緯度]) → [x, y]（絵の座標）, km（1km が絵でいくつか）, land()（陸の線 d） }。知らない範囲は null。
 */
export function sketchMapOf(v, x, y, w) {
  const view = SKETCH_MAP_VIEWS[v];
  if (!view || ![x, y, w].every((n) => typeof n === "number" && Number.isFinite(n)) || w <= 0) return null;
  const k = Math.cos((((view.s + view.n) / 2) * Math.PI) / 180), s = w / ((view.e - view.w) * k), h = Math.round((view.n - view.s) * s * 10) / 10;
  const xy = (lon, lat) => [x + (lon - view.w) * k * s, y + (view.n - lat) * s];
  const at = (p) => {
    const q = typeof p === "string" ? SKETCH_MAP_PLACES[p] : p;
    return q ? xy(q[0], q[1]).map((n) => Math.round(n * 10) / 10) : null;
  };
  const land = () => {
    const rings = [];
    for (const r of coastOf().rings) {
      let pts = [];
      for (let i = 0; i < r.length; i += 2) pts.push(xy(r[i] / 100, r[i + 1] / 100));
      if (!pts.some((p) => p[0] > x - 40 && p[0] < x + w + 40 && p[1] > y - 40 && p[1] < y + h + 40)) continue;
      pts = clip(pts, x, y, x + w, y + h);
      // 絵で 2 に満たない小さな島は描かない（小さい地図で線が点の集まりになるのを避ける）。
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      if (pts.length > 2 && Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) >= 2) rings.push(pts);
    }
    // 細かさは、字数の上限に収まるまで粗くする（小さい地図ほど粗くてよい）。
    for (let step = 0.8; step <= 6; step += 0.4) {
      let d = "";
      for (const pts of rings) {
        const thin = [];
        for (const p of pts) { const q = thin[thin.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= step) thin.push(p); }
        if (thin.length > 2) d += "M" + thin.map((p) => `${Math.round(p[0] * 2) / 2} ${Math.round(p[1] * 2) / 2}`).join("L") + "Z";
      }
      if (d.length <= SKETCH_LAND_MAX) return d;
    }
    return "";
  };
  return { h, at, km: Math.round((s / 111.2) * 1000) / 1000, land };
}

/** 記事の絵（sou.sketch）を、画面が受け取る形に：地図（t: "map"）を、海の四角と陸の線に置き換える。ほかの部品はそのまま。 */
export function expandSketch(sk) {
  if (!sk || typeof sk !== "object" || !Array.isArray(sk.items)) return sk;
  return {
    ...sk,
    items: sk.items.flatMap((it) => {
      if (it?.t !== "map") return [it];
      const m = sketchMapOf(it.v, it.x, it.y, it.w);
      if (!m) return [it];
      const d = m.land();
      return [{ t: "rect", c: "map-sea", x: it.x, y: it.y, w: it.w, h: m.h }, ...(d ? [{ t: "path", c: "land", d }] : [])];
    }),
  };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop()) && process.argv.length > 2) {
  const [v, x, y, w, ...more] = process.argv.slice(2);
  const m = sketchMapOf(v, Number(x), Number(y), Number(w));
  if (!m) { console.error(`使い方：node scripts/lookback-sketch-map.mjs <${Object.keys(SKETCH_MAP_VIEWS).join("|")}> <x> <y> <w> [経度,緯度 …]`); process.exit(1); }
  console.log(`範囲：${SKETCH_MAP_VIEWS[v].name}　絵に置く部品：${JSON.stringify({ t: "map", v, x: Number(x), y: Number(y), w: Number(w) })}`);
  console.log(`地図の四角：左上 (${x}, ${y})、横 ${w}、縦 ${m.h}（下の端は y=${Math.round((Number(y) + m.h) * 10) / 10}）。1km は絵で ${m.km}（10km で ${Math.round(m.km * 100) / 10}）。`);
  const inside = (p) => p[0] >= Number(x) && p[0] <= Number(x) + Number(w) && p[1] >= Number(y) && p[1] <= Number(y) + m.h;
  for (const [n] of Object.entries(SKETCH_MAP_PLACES)) { const p = m.at(n); console.log(`  ${n}：${inside(p) ? `x ${p[0]}、y ${p[1]}` : "この範囲の外"}`); }
  for (const t of more) { const q = t.split(",").map(Number); const p = m.at(q); console.log(`  ${t}：${inside(p) ? `x ${p[0]}、y ${p[1]}` : `この範囲の外（x ${p[0]}、y ${p[1]}）`}`); }
}
