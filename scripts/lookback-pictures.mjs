// 振り返りで見る絵に、経緯線と場所の印を重ねる（天気図・雨雲）。目だけで読むと、前線や雨の場所を取り違えるため
// （2026-12-26、12月の4本で実際に起きた）。元の絵の線や色は変えず、切り出して大きくし、上に印を描くだけ。
// 出来た絵は、役が見るための物。記事・画面・リポジトリには入れない。
import { decodeJpeg } from "./jpeg.mjs";
import { decodePng, encodePng } from "./png.mjs";

const RAD = Math.PI / 180;
/** 印を付ける場所。letter は絵の上の 1 字（K は赤い丸も付く）。 */
export const MARKS = [
  { name: "高知", letter: "K", lat: 33.567, lon: 133.548 },
  { name: "室戸岬", letter: "M", lat: 33.25, lon: 134.18 },
  { name: "足摺岬", letter: "A", lat: 32.72, lon: 133.01 },
];
/** 天気図だけに付ける、遠い目印。 */
export const FAR_MARKS = [
  { name: "福岡", letter: "F", lat: 33.58, lon: 130.38 },
  { name: "潮岬", letter: "S", lat: 33.45, lon: 135.76 },
  { name: "東京", letter: "T", lat: 35.69, lon: 139.75 },
];

// ── 描く部品（3×5 の字）
const ROWS = {
  0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 1, 1], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7],
  A: [2, 5, 7, 5, 5], E: [7, 4, 7, 4, 7], F: [7, 4, 7, 4, 4], K: [5, 5, 6, 5, 5], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], S: [7, 4, 7, 1, 7], T: [7, 2, 2, 2, 2], ":": [0, 2, 0, 2, 0],
};
const blank = (w, h, rgb) => { const px = Buffer.alloc(w * h * 4); for (let i = 0; i < px.length; i += 4) px.set([...rgb, 255], i); return { w, h, px }; };
const dot = (im, x, y, rgb, size = 1) => {
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) {
    const [X, Y] = [Math.round(x) + dx, Math.round(y) + dy];
    if (X < 0 || Y < 0 || X >= im.w || Y >= im.h) continue;
    // 1 画素ごとに並びを作らない（雨雲の並べ絵は 1 枚で数百万画素を描く）
    const i = (Y * im.w + X) * 4;
    im.px[i] = rgb[0];
    im.px[i + 1] = rgb[1];
    im.px[i + 2] = rgb[2];
    im.px[i + 3] = 255;
  }
};
const line = (im, a, b, rgb, size = 1) => { const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1)); for (let i = 0; i <= n; i++) dot(im, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, rgb, size); };
const ring = (im, x, y, r, rgb, size = 3) => { for (let t = 0; t < 360; t += 2) dot(im, x + r * Math.cos(t * RAD), y + r * Math.sin(t * RAD), rgb, size); };
function write(im, s, x, y, rgb, size = 3) {
  for (let dy = -size; dy < 6 * size; dy++) for (let dx = -size; dx < s.length * 4 * size; dx++) dot(im, x + dx, y + dy, [255, 255, 255]);
  [...s].forEach((c, k) => ROWS[c].forEach((bits, r) => { for (let b = 0; b < 3; b++) if (bits & (4 >> b)) dot(im, x + (k * 4 + b) * size, y + r * size, rgb, size); }));
}
function markPlaces(im, marks, at) {
  for (const m of marks) {
    const [x, y] = at(m.lat, m.lon);
    if (m.letter === "K") ring(im, x, y, 11, [230, 0, 0]);
    else line(im, [x - 4, y - 4], [x + 4, y - 4], [200, 0, 200], 2), line(im, [x - 4, y + 4], [x + 4, y + 4], [200, 0, 200], 2), line(im, [x - 4, y - 4], [x - 4, y + 4], [200, 0, 200], 2), line(im, [x + 4, y - 4], [x + 4, y + 4], [200, 0, 200], 2);
    write(im, m.letter, x + (m.letter === "K" ? 16 : 9), y - 7, m.letter === "K" ? [230, 0, 0] : [200, 0, 200]);
  }
}

// ── 天気図
/** 気象庁の実況天気図（SPAS_COLOR、600×581）の図法：北極を真上に置いた平射図法を、横だけ 0.962 倍に縮めた絵。
 * 2 日 14 枚の絵の経緯線（10° ごと、621 点）から求めた値で、線からのずれは真ん中の値で 0.1 画素、9 割が 0.3 画素まで。絵の海岸線とも合う。
 * 横の縮みを見落とすと、日本のあたりで 8 画素（緯度 0.7°）北へずれる（2026-12-26 に直した）。
 */
const CHART = { w: 600, h: 581, x0: 342.36, y0: -287.77, k: 1098.1, sx: 0.962, lon: 140 };
/** 緯度・経度 → 天気図の画素。 */
export const chartXY = (lat, lon) => { const r = CHART.k * Math.tan(((90 - lat) / 2) * RAD); return [CHART.x0 + CHART.sx * r * Math.sin((lon - CHART.lon) * RAD), CHART.y0 + r * Math.cos((lon - CHART.lon) * RAD)]; };
/** 絵に描いてある 10° ごとの経緯線（緑）と、計算の経緯線が重なる割合。図の形が変われば下がる。 */
export function chartFit(im) {
  const green = (x, y) => { const i = (y * im.w + x) * 4; const [r, g, b] = [im.px[i], im.px[i + 1], im.px[i + 2]]; return r < 150 && g - r > 50 && g - b > 45; };
  let n = 0;
  let hit = 0;
  const see = (lat, lon) => {
    const [x, y] = chartXY(lat, lon).map(Math.round);
    if (x < 10 || y < 10 || x > im.w - 12 || y > im.h - 12) return;
    n++;
    if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => green(x + a, y + b))) hit++;
  };
  for (let lat = 10; lat <= 60; lat += 10) for (let lon = 90; lon <= 190; lon += 0.5) see(lat, lon);
  for (let lon = 100; lon <= 180; lon += 10) for (let lat = 5; lat <= 65; lat += 0.5) see(lat, lon);
  return n ? hit / n : 0;
}
const VIEW = { x: 170, y: 170, w: 260, h: 220 };
/** 日本のまわりを 4 倍に切り出し、5° ごとの経緯線と場所の印を重ねる。図の形が違えば断る（ずれた印は、無いより悪い）。 */
export function markedChart(buf) {
  const im = decodePng(buf);
  const fit = im.w === CHART.w && im.h === CHART.h ? chartFit(im) : 0;
  // 合っている絵は 0.93 以上、2 画素（緯度 0.2°）ずれると 0.6（12月の 4 日 28 枚で測った）
  if (fit < 0.8) throw new Error(`天気図の形が変わった（経緯線の重なり ${Math.round(fit * 100)}%）。印を重ねない`);
  const S = 4;
  const out = blank(VIEW.w * S, VIEW.h * S, [255, 255, 255]);
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) im.px.copy(out.px, (y * out.w + x) * 4, ((VIEW.y + Math.floor(y / S)) * im.w + VIEW.x + Math.floor(x / S)) * 4, ((VIEW.y + Math.floor(y / S)) * im.w + VIEW.x + Math.floor(x / S)) * 4 + 4);
  const at = (lat, lon) => { const [x, y] = chartXY(lat, lon); return [(x + 0.5 - VIEW.x) * S, (y + 0.5 - VIEW.y) * S]; };
  const grid = [150, 90, 0];
  for (let lat = 20; lat <= 50; lat += 5) for (let lon = 115; lon < 165; lon += 0.25) dot(out, ...at(lat, lon), grid);
  for (let lon = 115; lon <= 165; lon += 5) for (let lat = 20; lat < 50; lat += 0.2) dot(out, ...at(lat, lon), grid);
  for (let lat = 25; lat <= 40; lat += 5) for (const lon of [127.5, 147.5]) write(out, `N${lat}`, ...at(lat, lon), grid, 2);
  for (let lon = 125; lon <= 150; lon += 5) for (const lat of [27.5, 37.5]) write(out, `E${lon}`, ...at(lat, lon), grid, 2);
  markPlaces(out, [...MARKS, ...FAR_MARKS], at);
  return encodePng(out);
}

// ── 雨雲
const Z = 8;
/** 緯度・経度 → 地図のマスの画素（段階 8、世界の左上から）。 */
export const mapXY = (lat, lon) => { const n = 256 * 2 ** Z; return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * n]; };
/** 地図のマスの画素 → 緯度・経度（mapXY の逆）。 */
export const mapPlace = (x, y) => { const n = 256 * 2 ** Z; return [Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) / RAD, (x / n) * 360 - 180]; };
/**
 * 雨雲の絵を、時刻の順に 1 枚に並べる（横 4 つ）。frames：[{ hour, tiles: [{ x, y, body }] }]、coast：public/data/coast-japan.json。
 * 海岸線・1° ごとの経緯線・場所の印を重ねる。絵が無い時刻は × にする（雨が無いのと見分ける）。
 */
export function radarSheet(frames, tiles, coast) {
  const [x0, y0] = [Math.min(...tiles.map((t) => t.x)), Math.min(...tiles.map((t) => t.y))];
  const side = (Math.max(...tiles.map((t) => t.x)) - x0 + 1) * 256;
  const S = 0.75;
  const W = Math.round(side * S);
  const cols = 4;
  const out = blank(cols * (W + 8), Math.ceil(frames.length / cols) * (W + 8), [90, 90, 90]);
  frames.forEach((f, k) => {
    const [ox, oy] = [(k % cols) * (W + 8), Math.floor(k / cols) * (W + 8)];
    // 地の色は灰色：いちばん弱い段（1mm/h 未満）の色はほぼ白で、白い地では見えない（2026-12-27、その域の読み落としがあった）
    const one = blank(W, W, [196, 200, 196]);
    const at = (lat, lon) => { const [x, y] = mapXY(lat, lon); return [(x - x0 * 256) * S, (y - y0 * 256) * S]; };
    for (const t of f.tiles) {
      const im = decodePng(t.body);
      // 縮めて重なる画素は、いちばん弱い段でない方を残す。元の絵の画素の側から描くので、1 画素の域も消えない
      for (const weak of [true, false]) for (let i = 0; i < im.px.length; i += 4) {
        if (im.px[i + 3] === 0 || (Math.min(im.px[i], im.px[i + 1], im.px[i + 2]) > 235) !== weak) continue;
        const [x, y] = [Math.floor(((i / 4) % im.w) * S), Math.floor(Math.floor(i / 4 / im.w) * S)];
        im.px.copy(one.px, (((t.y - y0) * 256 * S + y) * W + (t.x - x0) * 256 * S + x) * 4, i, i + 3);
      }
    }
    for (const r of coast.rings) for (let i = 0; i + 3 < r.length; i += 2) {
      const [a, b] = [at(r[i + 1] / 100, r[i] / 100), at(r[i + 3] / 100, r[i + 2] / 100)];
      if ([a, b].some(([x, y]) => x > -W && y > -W && x < 2 * W && y < 2 * W)) line(one, a, b, [60, 60, 60]);
    }
    for (let lat = 31; lat <= 36; lat++) for (let x = 0; x < W; x += 4) dot(one, x, at(lat, 133)[1], [170, 140, 90]);
    for (let lon = 131; lon <= 136; lon++) for (let y = 0; y < W; y += 4) dot(one, at(33, lon)[0], y, [170, 140, 90]);
    if (!f.tiles.length) line(one, [0, 0], [W, W], [120, 120, 120], 3), line(one, [W, 0], [0, W], [120, 120, 120], 3);
    markPlaces(one, MARKS, at);
    write(one, `${f.hour}:00`, 8, 8, [0, 0, 0], 4);
    for (let y = 0; y < W; y++) one.px.copy(out.px, ((oy + y) * out.w + ox) * 4, y * W * 4, (y + 1) * W * 4);
  });
  return encodePng(out);
}

/**
 * ひまわりの雲の画像を、時刻の順に 1 枚に並べる（横 3 つ）。frames・coast は radarSheet と同じ形で、tiles の中身は JPEG。
 * 海岸線（黄色）・2° ごとの経緯線・場所の印を重ねる。絵が無い時刻は × にする。
 */
export function cloudSheet(frames, tiles, coast) {
  const [x0, y0] = [Math.min(...tiles.map((t) => t.x)), Math.min(...tiles.map((t) => t.y))];
  const S = 2 / 3;
  const [W, H] = [tiles.map((t) => t.x - x0), tiles.map((t) => t.y - y0)].map((n) => Math.floor((Math.max(...n) + 1) * 256 * S));
  const far = 2 ** (Z - tiles[0].z); // mapXY は段階 Z の画素
  const at = (lat, lon) => { const [x, y] = mapXY(lat, lon); return [(x / far - x0 * 256) * S, (y / far - y0 * 256) * S]; };
  const cols = 3;
  const out = blank(cols * (W + 8), Math.ceil(frames.length / cols) * (H + 8), [90, 90, 90]);
  frames.forEach((f, k) => {
    const [ox, oy] = [(k % cols) * (W + 8), Math.floor(k / cols) * (H + 8)];
    const one = blank(W, H, [40, 40, 40]);
    const ims = new Map(f.tiles.map((t) => [`${t.x}/${t.y}`, decodeJpeg(t.body)]));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const [X, Y] = [Math.floor(x / S), Math.floor(y / S)];
      const im = ims.get(`${x0 + (X >> 8)}/${y0 + (Y >> 8)}`);
      if (im) im.px.copy(one.px, (y * W + x) * 4, ((Y & 255) * im.w + (X & 255)) * 4, ((Y & 255) * im.w + (X & 255)) * 4 + 3);
    }
    for (const r of coast.rings) for (let i = 0; i + 3 < r.length; i += 2) {
      const [a, b] = [at(r[i + 1] / 100, r[i] / 100), at(r[i + 3] / 100, r[i + 2] / 100)];
      if ([a, b].some(([x, y]) => x >= 0 && y >= 0 && x < W && y < H)) line(one, a, b, [235, 200, 0]);
    }
    for (let lat = 28; lat <= 36; lat += 2) for (let x = 0; x < W; x += 6) dot(one, x, at(lat, 133)[1], [0, 190, 220]);
    for (let lon = 124; lon <= 140; lon += 2) for (let y = 0; y < H; y += 6) dot(one, at(33, lon)[0], y, [0, 190, 220]);
    if (!f.tiles.length) line(one, [0, 0], [W, H], [150, 150, 150], 3), line(one, [W, 0], [0, H], [150, 150, 150], 3);
    markPlaces(one, MARKS, at);
    write(one, `${f.hour}:00`, 8, 8, [0, 0, 0], 4);
    for (let y = 0; y < H; y++) one.px.copy(out.px, ((oy + y) * out.w + ox) * 4, y * W * 4, (y + 1) * W * 4);
  });
  return encodePng(out);
}
