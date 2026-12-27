// 雨雲の絵を画素から読む：毎正時に、高知の地点に雨の域がかかるか、いちばん近い域の向きとへだたり、四国の中の域の場所（決まり：docs/lookback.md 2-2章）。
// 目で絵を読むだけでは、高知にかかる時刻や、すぐ西の域を読み落とすため（2026-12-27、書き直した 11/17〜20 の4本のうち2本で起きた）。
// ここが言うのは「絵の色のある所」だけ。域の動きや、雨のわけは言わない。強さはその瞬間の段（mm/h）で、量（mm）ではない。
import { decodePng } from "./png.mjs";
import { mapPlace, mapXY, MARKS } from "./lookback-pictures.mjs";

const KOCHI = MARKS[0];
/** 印の絵の赤い輪の半径（km）。輪の線が半径 11 画素で、1 画素が約 0.68km（radarSheet の縮め方）。目で「印にかかる」と読むのは、この輪にかかる所まで。 */
export const RING_KM = 7.5;
/** この広さ（km²）に満たない四国の中の域は、場所を並べず数だけ言う（1〜数画素の点を、域として並べない）。並べないだけで、「四国に無い」とは言わない。 */
const SMALL_KM2 = 20;
/** 域をまとめる升（画素）。2 つ隣の升までを同じ域とするので、すき間がおよそ 2〜4km までの物は 1 つになる。 */
const CELL = 3;
/** 「高知の近く」と言う範囲（km）。人が書いた「近くに無い」を照らす線で、画面や記事の言葉の決まりではない。 */
export const NEAR_KM = 30;
const TILE = 256;

/** 海岸線の輪（経度・緯度の 100 倍の並び）が、その緯度を横切る経度（西から）。輪の中は、1 つ目と 2 つ目の間、3 つ目と 4 つ目の間…。 */
const crossings = (ring, lat) => {
  const out = [];
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [ring[i] / 100, ring[i + 1] / 100, ring[j] / 100, ring[j + 1] / 100];
    if (yi > lat !== yj > lat) out.push(((xj - xi) * (lat - yi)) / (yj - yi) + xi);
  }
  return out.sort((a, b) => a - b);
};
const within = (cuts, lon) => cuts.filter((c) => c < lon).length % 2 === 1;

/** 地図のマスの並びごとに 1 度だけ作る表：画素の緯度経度、高知からの km と方位、四国の中か。 */
function radarGrid(tiles, coast, { distanceBearing, compassAt }) {
  const [x0, y0] = [Math.min(...tiles.map((t) => t.x)), Math.min(...tiles.map((t) => t.y))];
  const [w, h] = [(Math.max(...tiles.map((t) => t.x)) - x0 + 1) * TILE, (Math.max(...tiles.map((t) => t.y)) - y0 + 1) * TILE];
  // 四国の本島：高知の北の山あい（北緯33.75・東経133.5）を中に含む輪
  const ring = coast.rings.find((r) => within(crossings(r, 33.75), 133.5));
  if (!ring) throw new Error("海岸線に四国が無い");
  const lats = Array.from({ length: h }, (_, y) => mapPlace(0, y0 * TILE + y + 0.5)[0]);
  const lons = Array.from({ length: w }, (_, x) => mapPlace(x0 * TILE + x + 0.5, 0)[1]);
  const [km, land] = [new Float32Array(w * h), new Uint8Array(w * h)];
  for (let y = 0; y < h; y++) for (let x = 0, cuts = crossings(ring, lats[y]); x < w; x++) {
    km[y * w + x] = distanceBearing(KOCHI.lat, KOCHI.lon, lats[y], lons[x]).km;
    if (cuts.length && within(cuts, lons[x])) land[y * w + x] = 1;
  }
  const [kx, ky] = mapXY(KOCHI.lat, KOCHI.lon);
  const dirOf = (i) => compassAt(distanceBearing(KOCHI.lat, KOCHI.lon, lats[Math.floor(i / w)], lons[i % w]).bearing);
  // 1 画素の広さ（km²）：高知の緯度で 1 つに決める（四国の南北で 3% ほどの違い）
  const px = (40075.017 * Math.cos((KOCHI.lat * Math.PI) / 180)) / (TILE * 2 ** tiles[0].z);
  return { w, h, x0, y0, lats, lons, km, land, landCount: land.reduce((a, b) => a + b, 0), dirOf, area: px * px, here: Math.floor(ky - y0 * TILE) * w + Math.floor(kx - x0 * TILE) };
}

/**
 * 1 こまの絵 → 画素ごとの段（-1 雨なし、0〜7 段、-2 色が読めない）。段の色とぴったり同じ、透けていない色だけを段とする
 * （本物の絵 4,356 枚を数え、色は 8 段のどれかとぴったり、透けは全部か無しかだけだった。違う色が出たら、絵の作りが変わった合図）。
 */
function levelsOf(frame, g, steps) {
  const out = new Int8Array(g.w * g.h).fill(-1);
  for (const t of frame.tiles) {
    const im = decodePng(t.body);
    if (im.w !== TILE || im.h !== TILE) throw new Error("雨雲の絵の大きさが違う");
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      const i = (y * TILE + x) * 4;
      if (im.px[i + 3] === 0) continue;
      out[((t.y - g.y0) * TILE + y) * g.w + (t.x - g.x0) * TILE + x] = steps.get(im.px.readUInt32BE(i)) ?? -2;
    }
  }
  return out;
}

/** 四国の中の色のある所を、近い物どうし（CELL）まとめる。返すのは画素の番号の並びの並び。 */
function groupsOf(on, g) {
  const boxes = new Map();
  const wide = Math.ceil(g.w / CELL) + 4; // 升の番号＝縦×wide＋横（横の余りは、隣を見るときに次の行へ回り込まないため）
  for (const i of on) {
    const k = Math.floor(Math.floor(i / g.w) / CELL) * wide + Math.floor((i % g.w) / CELL);
    if (!boxes.has(k)) boxes.set(k, []);
    boxes.get(k).push(i);
  }
  const out = [];
  while (boxes.size) {
    const [first] = boxes.keys();
    const [todo, group] = [[first], []];
    for (const i of boxes.get(first)) group.push(i);
    boxes.delete(first);
    while (todo.length) {
      const from = todo.pop();
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const k = from + dy * wide + dx;
        if (!boxes.has(k)) continue;
        for (const i of boxes.get(k)) group.push(i);
        boxes.delete(k);
        todo.push(k);
      }
    }
    out.push(group);
  }
  return out.sort((a, b) => b.length - a.length);
}

const r1 = (v) => Number(v.toFixed(1));
/** 地点からの km は 1m まで残す（輪や近くの線を、丸めた値で決めない）。 */
const r3 = (v) => Number(v.toFixed(3));
/**
 * 1 こまを読む。at：高知の地点の画素の段（-1 雨なし・null 読めない）。near：いちばん近い色のある画素の km・向き・段（絵の中に無ければ null）。色の読めない画素は、雨に数えず unread に数だけ出す。near1 は、その 1mm/h 以上だけの物。share：四国の中で色のある所の割合（%）。
 * top：四国の中でいちばん強い段の所（同じ段なら、高知にいちばん近い画素）。
 * shikoku：四国の中の域（広い順）の、向き・高知からの km の幅・緯度経度の幅・いちばん強い段・広さ。small：小さくて並べない域の数。
 */
function readFrame(frame, g, steps) {
  // 1 枚でも足りないこまは読まない（足りない所を雨なしと取り違える）
  if (new Set(frame.tiles.map((t) => `${t.x}/${t.y}`)).size * TILE * TILE !== g.w * g.h) return { hour: frame.hour, none: true };
  const lv = levelsOf(frame, g, steps);
  let [near, near1] = [-1, -1];
  const on = [];
  let [unread, top] = [0, -1];
  for (let i = 0; i < lv.length; i++) {
    if (lv[i] === -2) unread++;
    if (lv[i] < 0) continue;
    if (near < 0 || g.km[i] < g.km[near]) near = i;
    // 1mm/h 以上（段 1 から）だけの、いちばん近い所：いちばん弱い段の縁と分ける
    if (lv[i] > 0 && (near1 < 0 || g.km[i] < g.km[near1])) near1 = i;
    if (!g.land[i]) continue;
    on.push(i);
    if (top < 0 || lv[i] > lv[top] || (lv[i] === lv[top] && g.km[i] < g.km[top])) top = i;
  }
  const place = (i) => (i < 0 ? null : { km: r3(g.km[i]), dir: g.dirOf(i), level: lv[i] });
  const all = groupsOf(on, g).map((xs) => {
    // 向きは、域の画素の場所の平均から（広い帯では、いちばん近い所の向きと違うことがある。それは near が言う）
    let [y, x, top, lo, hi, n, s, e, w] = [0, 0, -1, Infinity, 0, -90, 90, -180, 180];
    for (const i of xs) {
      const [a, b] = [Math.floor(i / g.w), i % g.w];
      y += a; x += b; top = Math.max(top, lv[i]);
      lo = Math.min(lo, g.km[i]); hi = Math.max(hi, g.km[i]);
      n = Math.max(n, g.lats[a]); s = Math.min(s, g.lats[a]); e = Math.max(e, g.lons[b]); w = Math.min(w, g.lons[b]);
    }
    return { dir: g.dirOf(Math.floor(y / xs.length) * g.w + Math.floor(x / xs.length)), km: [r1(lo), r1(hi)], lat: [r1(s), r1(n)], lon: [r1(w), r1(e)], level: top, area: r1(xs.length * g.area) };
  });
  const shikoku = all.filter((a) => a.area >= SMALL_KM2);
  return { hour: frame.hour, at: lv[g.here] === -2 ? null : lv[g.here], unread, near: place(near), near1: place(near1), top: place(top), share: Math.round((100 * on.length) / g.landCount), shikoku, small: all.length - shikoku.length };
}
/** 1 日の読み（材料の JSON の radar）。bands は段の幅（mm/h）の名前で、at・level の番号で引く。 */
export function readRadar(frames, tiles, coast, p) {
  const g = radarGrid(tiles, coast, p);
  const steps = new Map(p.RAIN_LEVELS.map((l, i) => [Buffer.from([...l.rgb, 255]).readUInt32BE(0), i]));
  return { bands: p.RAIN_LEVELS.map((l) => l.label), hours: frames.map((f) => readFrame(f, g, steps)) };
}

// ── .txt の行
const pad = (n) => String(n).padStart(2, "0");
/** 段の字：「1未満」→「1mm/h未満」、「1〜5」→「1〜5mm/h」。 */
const strong = (l, bands) => bands[l].replace(/\d(?=\D*$)/, "$&mm/h");
const span = ([a, b]) => (a === b ? `${a}` : `${a}〜${b}`);
const far = (km) => (km < 10 ? km.toFixed(1) : km.toFixed(0));
/** .txt に並べる、四国の中の域の数（広い順）。全部は JSON にある。 */
const LIST = 3;
/** 機械の読みの行。「雨雲の機械の読み」の始まりは、検査（lookback-check-lib.mjs scopedNumbers）が見る。 */
export function radarText(radar) {
  if (!radar) return [];
  const { bands, hours } = radar;
  const none = hours.filter((r) => r.none).map((r) => r.hour);
  return [
    `雨雲の機械の読み（毎正時の絵の色を画素から数えた。強さはその瞬間の段で、量ではない。輪＝印の絵の赤い輪、高知の地点から${RING_KM}kmまで。範囲は、四国の中で広い方から${LIST}つまで）${none.length ? `：絵が無い時刻 ${none.join("・")}時` : ""}`,
    ...hours.filter((r) => !r.none).map((r) => {
      const here = r.at === -1 ? `かからない${r.near && r.near.km <= RING_KM ? "が、輪にはかかる" : ""}` : r.at == null ? "色が読めない" : `かかる（${strong(r.at, bands)}）`;
      const near = r.at !== -1 ? "" : r.near ? `。いちばん近い域は${r.near.dir}へ${far(r.near.km)}km（${strong(r.near.level, bands)}）${r.near.level === 0 ? (r.near1 ? `、1mm/h以上では${r.near1.dir}へ${far(r.near1.km)}km` : "、1mm/h以上の所は無い") : ""}` : "。絵の中に雨の域が無い";
      const list = r.shikoku.slice(0, LIST).map((a) => `${a.dir}に${far(a.km[0])}〜${far(a.km[1])}km（北緯${span(a.lat)}度・東経${span(a.lon)}度、いちばん強い所${strong(a.level, bands)}）`);
      const rest = r.shikoku.length - LIST;
      const more = [rest > 0 && `ほかに${rest}つ`, r.small && `小さな域${r.small}つ`].filter(Boolean).join("と");
      return `雨雲の機械の読み ${pad(r.hour)}時：高知の地点に${here}${near}。四国の中${r.shikoku.length ? `（広さの${r.share ? `約${r.share}%` : "1%未満"}）` : ""}：${[...list, more].filter(Boolean).join("、") || "雨の域が無い"}${r.unread ? `。色の読めない画素が${r.unread}（そこは雨か分からない）` : ""}`;
    }),
  ];
}

/** 解析雨量の絵（1 時間の雨の量）を同じ読み方で読んだ物の行。段は量（mm）で、雨雲の強さ（mm/h）とは別の物。「雨の量の機械の読み」の始まりは、検査が見る。 */
export function amountText(rain) {
  if (!rain) return [];
  const { bands, hours } = rain;
  const mm = (l) => bands[l].replace(/\d(?=\D*$)/, "$&mm");
  const seen = hours.filter((r) => !r.none);
  const none = hours.filter((r) => r.none).map((r) => r.hour);
  const most = Math.max(-1, ...seen.map((r) => r.top?.level ?? -1));
  const at = seen.filter((r) => r.top?.level === most);
  return [
    `雨の量の機械の読み（解析雨量：雨量計で直した、その時刻までの1時間の雨の量の段。高知の地点の画素）：${seen.map((r) => `${r.hour}時 ${r.at == null ? "読めない" : r.at < 0 ? "無し" : mm(r.at)}`).join("／")}${none.length ? `。絵が無い時刻 ${none.join("・")}時` : ""}`,
    `雨の量の機械の読み 四国の中：${most < 0 ? "雨の量が出た所は無い" : `いちばん多い段は${mm(most)}で、${at.map((r) => `${r.hour}時（高知から${r.top.dir}へ${far(r.top.km)}km）`).join("・")}`}`,
  ];
}

// ── 人か AI が書いた「雨雲（12時）：…」の行を、機械の読みと照らす
const NOT = /(?:無|な)(?:い|く|かった)|ません|(?:から|わ|おら)ず/;
/** 文の中の毎正時（「1時から9時」「18時と19時」）。「22時30分」は、毎正時の絵ではないので読まない（timed：時刻の書かれた文か）。 */
const timed = (s) => /\d{1,2}時(?!間)/.test(s);
export function hoursIn(s) {
  const out = new Set();
  for (const m of s.matchAll(/(\d{1,2})時?(?:から|〜|～)(\d{1,2})時(?!\d|間|半)/g)) for (let h = +m[1]; h <= +m[2]; h++) out.add(h);
  for (const m of s.matchAll(/(\d{1,2})時(?!\d|間|半)/g)) out.add(+m[1]);
  return [...out];
}
/**
 * 「雨雲（」の行を機械の読みと照らす。wrong：合わない所とわけ。unchecked：高知にかかるか・かからないかを、どの行からも読めなかった時刻。
 * 読む言い方は 5 つ：高知の地点にかかる・かからない（真上の 1 画素）、高知の印（輪）にかかる・かからない、高知の近くに無い、四国に無い。
 * ほかの言い方は照らさない（合っているとも言わない）。絵の無い時刻と、色の読めない画素のある時刻に「無い」と書いていれば、それも合わない。
 */
export function checkRadar(notes, radar) {
  const lines = notes.split("\n").filter((l) => l.startsWith("雨雲（"));
  if (!radar || !lines.length) return { wrong: [], unchecked: [] };
  const at = new Map(radar.hours.map((r) => [r.hour, r]));
  const point = (r) => r.at != null && r.at >= 0;
  const inRing = (r) => r.near != null && r.near.km <= RING_KM;
  const told = (r) => (point(r) ? "高知の地点にかかる" : r.near ? `いちばん近い域は${r.near.dir}へ${far(r.near.km)}km` : "絵の中に雨の域が無い");
  const land = (r) => (r.shikoku.length ? `四国の中の${r.shikoku[0].dir}に域がある` : `四国の中に小さな域が${r.small}つある`);
  const [wrong, checked, covered] = [[], new Set(), new Set()];
  for (const line of lines) {
    const [head, ...rest] = line.normalize("NFKC").split(/\)\s*:/);
    let before = hoursIn(head);
    for (const s of rest.join("):").replace(/\([^()]*\)/g, "").split("。").filter(Boolean)) {
      const whole = hoursIn(s);
      let hours = before;
      for (const c of s.split("、")) {
        if (timed(c)) hours = hoursIn(c);
        else if (/ほかの|それ以外|残りの/.test(c)) hours = []; // どの時刻かを数えられない
        const seen = (/どちらも|いずれも|どれも/.test(c) && whole.length ? whole : hours).map((h) => at.get(h)).filter(Boolean);
        const no = NOT.test(c);
        const say = (r, why) => wrong.push(`「${c}」：${r.hour}時は${why}（機械の読み）`);
        /** 「ある」と書いた：機械の読みにも無ければ合わない。「無い」と書いた：あるか、読めない所があれば合わない。 */
        const claim = (has, what, here) => {
          for (const r of seen) {
            if (here) checked.add(r.hour);
            if (here && has !== point) covered.add(r.hour);
            if (r.none) say(r, "絵が無く、言えない");
            else if (has(r) === no) say(r, what(r));
            else if (no && r.unread) say(r, "色の読めない画素があり、無いとは言えない");
          }
        };
        const kochi = /高知|印|輪/.test(c);
        if (/絵が無い/.test(c)) { for (const r of seen) if (!r.none) say(r, "絵がある"); }
        else if (kochi && /地点|真上/.test(c) && /かか|無/.test(c)) claim(point, told, true);
        else if (kochi && (no ? /かか|(?:印|輪|上|所|輪の中)に/ : /かか|覆|おお/).test(c)) claim(inRing, told, true);
        else if (kochi && no && /近く|まわり|周り/.test(c)) claim((r) => r.near != null && r.near.km <= NEAR_KM, told, true);
        else if (no && !/前線|風/.test(c) && /四国(?:の(?:真?上|中))?に/.test(c)) claim((r) => r.shikoku.length + r.small > 0, land, false);
      }
      if (timed(s)) before = whole;
    }
  }
  const left = [...at.values()].filter((r) => !r.none && inRing(r) && !covered.has(r.hour)).map((r) => r.hour);
  if (left.length) wrong.push(`${left.join("・")}時は、高知の印の輪に雨の域がかかる（機械の読み）のに、「雨雲（」の行に「印にかかる」と書いていない`);
  return { wrong, unchecked: [...at.values()].filter((r) => !r.none && !checked.has(r.hour) && !left.includes(r.hour)).map((r) => r.hour) };
}
