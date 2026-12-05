// wpe-33 工程D：気温の急な下がり（temp.fallSharp@2：2時間で 3.5℃ 以上の下がり）が、何を拾っているか。
// 型の性能を良くする研究ではない。定義・閾値・いつもの値は変えない（12/5 渡辺さん、外部レビュー R3-12）。
// 期間：調整の期間だけ。気温・降水・日照・気圧は 2016〜2022、風は 2016〜2020（2021〜は風の評価の期間なので使わない）。
// 判定は本体（patternsOfDay、アプリと同じ読み方 numericCell → valOf）。条件ごとに「成立した日のうちの割合」と「その条件の日の成り立ちやすさ」を
// 分けて出し、月をそろえた比（Mantel-Haenszel）も出す（季節の偏りで見かけの関係を作らない）。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { dayEdges } from "../../shared/dayParts";
import { patternsOfDay } from "../../shared/wpe/patterns";
import { valOf } from "../../shared/wpe/series";
import { numericCell } from "../../worker/src/jma-tables";
import { circDiff, dirOf, mayUse, numOf, round1 } from "./lib";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const dataDir = arg("data", "research/wpe-phase3/data");
type Raw = Record<string, string | null>;
interface File {
  year: number;
  hourly: Record<string, { n: number; raw: Raw }[] | null>;
  daily?: Record<string, Raw>;
}
const files = readdirSync(dataDir)
  .filter((f) => /^kochi-\d{4}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dataDir, f), "utf-8")) as File)
  .sort((a, b) => a.year - b.year);
const rowsOf = new Map<string, { n: number; raw: Raw }[] | null>();
const dailyOf = new Map<string, Raw>();
for (const f of files) {
  for (const [d, rows] of Object.entries(f.hourly)) if (Number(d.slice(0, 4)) === f.year || !rowsOf.has(d)) rowsOf.set(d, rows);
  for (const [d, v] of Object.entries(f.daily ?? {})) dailyOf.set(d, v);
}
// 調整の期間だけ（承認の印は使わない：mayUse の approved = false）
const rawAt = (date: string, n: number, key: string) => {
  const el = key === "wind" || key === "direction" ? "wind" : "temp";
  if (!mayUse(el, date, false)) return null;
  return rowsOf.get(date)?.find((x) => x.n === n)?.raw?.[key] ?? null;
};
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const addDay = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
/** 終わりの時刻（ミリ秒）から、その時刻の日付と n（1〜24）。 */
const dn = (end: number) => {
  const hh = new Date(end).getUTCHours();
  return { d: new Date(hh === 0 ? end - H : end).toISOString().slice(0, 10), n: hh === 0 ? 24 : hh };
};
const valAt = (end: number, key: string): number | null => {
  const { d, n } = dn(end);
  const r = rawAt(d, n, key);
  if (r == null) return null;
  if (key === "direction") {
    const x = dirOf(r);
    return typeof x === "number" ? x : null;
  }
  if (key === "rain" && r.trim() === "--") return 0;
  return numOf(r);
};
const daily = (d: string, k: string) => {
  const v = dailyOf.get(d)?.[k];
  return k === "sun" && v?.trim() === "--" ? 0 : numOf(v);
};

const PATTERN = "temp.fallSharp@2";
const days: string[] = [];
for (let d = "2016-01-01"; d <= "2022-12-31"; d = addDay(d, 1)) days.push(d);

interface Day {
  date: string;
  month: number;
  state: string;
  maxFall: number | null;
  end?: number; // いちばん大きな下がりの組の終わり（ミリ秒）
  start?: number;
  sunsetH: number; // 日の入り（時、小数）
  sunriseH: number;
  rainDay: number | null; // 日の降水量（毎時の合計）
  sun: number | null; // 日照時間（日別の表）
  range: number | null; // 日較差（日別の表）
  tmin: number | null;
}
const out: Day[] = [];
for (const date of days) {
  const d0 = Date.parse(`${date}T00:00:00Z`);
  const points = Array.from({ length: 26 }, (_, i) => {
    const end = d0 + (i - 1) * H;
    const { d, n } = dn(end);
    const r = rawAt(d, n, "temp");
    if (r == null) return { t: iso(end), val: { none: "absent" as const } };
    const c = numericCell(r, "temp");
    return { t: iso(end), val: valOf({ temp: c.value, quality: { temp: c.quality }, raw: { temp: r }, provider: "JMA" } as never, "temp", "℃") };
  });
  const s = { var: "hour.temp", key: "temp", unit: "℃", grain: "1h" as const, where: "47893", origin: "obs" as const, frame: { from: iso(d0 - 2 * H), to: iso(d0 + 24 * H) }, points };
  // D-04：版を明示する（版 3 ができても、この記録は版 2 で数える）
  const r = patternsOfDay(s as never, date).find((x) => x.pattern === PATTERN);
  if (!r) throw new Error(`${PATTERN} が登録に無い（版が変わった？）`);
  const claim = r.features?.claim ?? {};
  const e = dayEdges(date, "47893");
  const rains = Array.from({ length: 24 }, (_, i) => valAt(d0 + (i + 1) * H, "rain"));
  out.push({
    date,
    month: Number(date.slice(5, 7)),
    state: r.state,
    maxFall: typeof claim.maxFall === "number" ? claim.maxFall : null,
    ...(typeof claim.maxFallEnd === "string" ? { end: Date.parse(`${claim.maxFallEnd}:00Z`), start: Date.parse(`${claim.maxFallStart}:00Z`) } : {}),
    sunsetH: e.set / 60,
    sunriseH: e.rise / 60,
    rainDay: rains.some((x) => x == null) ? null : (rains as number[]).reduce((a, b) => a + b, 0),
    sun: daily(date, "sun"),
    range: daily(date, "max") != null && daily(date, "min") != null ? daily(date, "max")! - daily(date, "min")! : null,
    tmin: daily(date, "min"),
  });
}
const judged = out.filter((x) => x.state !== "unknown");
const hit = judged.filter((x) => x.state === "match");
// D-04：記録と同じ数で数えていることを確かめる（違えば止める）
const EXPECT = { days: 2557, match: 203, unknown: 5 };
if (out.length !== EXPECT.days || hit.length !== EXPECT.match || out.length - judged.length !== EXPECT.unknown)
  throw new Error(`数が記録と違う：日 ${out.length}・成立 ${hit.length}・不明 ${out.length - judged.length}（${JSON.stringify(EXPECT)} のはず）`);
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "—");
const L: string[] = [];
const say = (s = "") => L.push(s);
say("# 工程D：気温の急な下がり（temp.fallSharp@2）の性質（調整の期間 2016〜2022、自動で作った表）");
say();
say(`- 判定できた日 ${judged.length}、成り立つ日 ${hit.length}（${pct(hit.length, judged.length)}）、判定できない日 ${out.length - judged.length}`);

/** 条件 f の日（true/false）ごとの、成立日のうちの割合・成り立ちやすさ・月をそろえた比。 */
function compare(label: string, f: (x: Day) => boolean | null, pool = judged) {
  const xs = pool.filter((x) => f(x) !== null);
  const a = xs.filter((x) => f(x) && x.state === "match").length;
  const n1 = xs.filter((x) => f(x)).length;
  const b = xs.filter((x) => !f(x) && x.state === "match").length;
  const n0 = xs.length - n1;
  // Mantel-Haenszel の比（月ごとの層）：Σ(a_k n0_k / N_k) / Σ(b_k n1_k / N_k)
  let num = 0;
  let den = 0;
  for (let m = 1; m <= 12; m++) {
    const ys = xs.filter((x) => x.month === m);
    const ak = ys.filter((x) => f(x) && x.state === "match").length;
    const n1k = ys.filter((x) => f(x)).length;
    const bk = ys.filter((x) => !f(x) && x.state === "match").length;
    const n0k = ys.length - n1k;
    const N = ys.length;
    if (!N) continue;
    num += (ak * n0k) / N;
    den += (bk * n1k) / N;
  }
  const rr = n1 && n0 && b ? a / n1 / (b / n0) : NaN;
  say(`| ${label} | ${n1} 日 | ${pct(a, a + b)} | ${pct(a, n1)} | ${pct(b, n0)} | ${Number.isFinite(rr) ? rr.toFixed(2) : "—"} | ${den ? (num / den).toFixed(2) : "—"} |`);
}
say();
say("## 1. 条件ごとの比べ（成立日のうちの割合 と その条件の日の成り立ちやすさ を分ける）");
say();
say("| 条件 | 条件の日 | 成立日のうちこの条件 | この条件の日の成立率 | 条件でない日の成立率 | 比 | 月をそろえた比（MH） |");
say("|---|---|---|---|---|---|---|");
const sunQ3 = new Map<number, number>();
for (let m = 1; m <= 12; m++) {
  const v = judged.filter((x) => x.month === m && x.sun != null).map((x) => x.sun!).sort((a, b) => a - b);
  sunQ3.set(m, v[Math.floor(v.length * 0.75)]);
}
const sunQ1 = new Map<number, number>();
for (let m = 1; m <= 12; m++) {
  const v = judged.filter((x) => x.month === m && x.sun != null).map((x) => x.sun!).sort((a, b) => a - b);
  sunQ1.set(m, v[Math.floor(v.length * 0.25)]);
}
compare("雨の日（日の降水 1mm 以上）", (x) => (x.rainDay == null ? null : x.rainDay >= 1));
compare("よく晴れた日（日照がその月の上位 1/4）", (x) => (x.sun == null ? null : x.sun >= sunQ3.get(x.month)!));
compare("日照が少ない日（その月の下位 1/4）", (x) => (x.sun == null ? null : x.sun <= sunQ1.get(x.month)!));
const rangeQ = (() => {
  const v = judged.filter((x) => x.range != null).map((x) => x.range!).sort((a, b) => a - b);
  return v[Math.floor(v.length * 0.9)];
})();
compare(`日較差が上位 10%（${rangeQ.toFixed(1)}℃ 以上）`, (x) => (x.range == null ? null : x.range >= rangeQ));
compare("冬（12〜2月）", (x) => x.month === 12 || x.month <= 2);
compare("夏（6〜8月）", (x) => x.month >= 6 && x.month <= 8);
say();
say("- 比：その条件の日の成立率 ÷ 条件でない日の成立率。月をそろえた比：月ごとに同じ比べをして合わせた値（季節の偏りを除く）。");

// 2. いつ起きるか（日の入りとの時間差）：いちばん大きな下がりの組の終わり
say();
say("## 2. いつ起きるか：いちばん大きな下がりの組の終わりと、日の入りの時間差（成立日）");
say();
const off = hit.filter((x) => x.end).map((x) => {
  const d0 = Date.parse(`${x.date}T00:00:00Z`);
  return (x.end! - d0) / H - x.sunsetH;
});
const bins: [string, (h: number) => boolean][] = [
  ["日の入りの 6時間より前", (h) => h < -6],
  ["日の入りの 6〜3時間前", (h) => h >= -6 && h < -3],
  ["日の入りの 3時間前〜日の入り", (h) => h >= -3 && h < 0],
  ["日の入り〜2時間後", (h) => h >= 0 && h < 2],
  ["日の入りの 2〜4時間後", (h) => h >= 2 && h < 4],
  ["日の入りの 4時間後より後", (h) => h >= 4],
];
say("| 時間差 | 成立日 | 割合 |");
say("|---|---|---|");
for (const [l, f] of bins) say(`| ${l} | ${off.filter(f).length} | ${pct(off.filter(f).length, off.length)} |`);

// 3. 月ごとの成立率
say();
say("## 3. 月ごとの成立率");
say();
say("| 月 | 成立日／判定できた日 | 成立率 |");
say("|---|---|---|");
for (let m = 1; m <= 12; m++) {
  const ys = judged.filter((x) => x.month === m);
  const a = ys.filter((x) => x.state === "match").length;
  say(`| ${m}月 | ${a}／${ys.length} | ${pct(a, ys.length)} |`);
}

// 4. 種類分け（成立日）：雨 → 晴れて穏やかな夕方 → 気圧・風 → 夜 → 日中 → 分からない（先に当たったもの）
const sumRain = (from: number, to: number) => {
  let s = 0;
  for (let t = from + H; t <= to; t += H) {
    const v = valAt(t, "rain");
    if (v == null) return null;
    s += v;
  }
  return s;
};
// D-01：分類に使う要素をそろえる。7年（2016〜2022）は気温・降水・日照・気圧、5年（2016〜2020）は風速・風向も足す。
const isNight = (x: Day, endH: number) => endH > x.sunsetH + 3 || endH <= x.sunriseH;
const kindOf = (x: Day, withWind: boolean) => {
  const d0 = Date.parse(`${x.date}T00:00:00Z`);
  const endH = (x.end! - d0) / H;
  const rainNear = sumRain(x.start! - H, x.end! + H);
  if (rainNear != null && rainNear >= 0.5) return "雨を伴う（組の前後1時間に 0.5mm 以上）";
  const windMax = withWind ? numOf(dailyOf.get(x.date)?.windMax) : null;
  const sunny = x.sun != null && x.sun >= sunQ3.get(x.month)! && (x.rainDay ?? 1) === 0;
  const calm = withWind ? sunny && windMax != null && windMax < 5 : sunny;
  if (calm && Math.abs(endH - x.sunsetH) <= 3) return withWind ? "晴れて穏やかな日の夕方（日の入り ±3時間、風も弱い）" : "よく晴れて雨の無い日の夕方（日の入り ±3時間。風は見ない）";
  const p0 = valAt(x.start!, "pressure");
  const p1 = valAt(x.end!, "pressure");
  const dp = p0 != null && p1 != null ? p1 - p0 : null;
  let dturn: number | null = null;
  if (withWind) {
    const w0 = valAt(x.start!, "direction");
    const w1 = valAt(x.end!, "direction");
    const u0 = valAt(x.start!, "wind");
    const u1 = valAt(x.end!, "wind");
    dturn = w0 != null && w1 != null && (u0 ?? 0) >= 2 && (u1 ?? 0) >= 2 ? circDiff(w0, w1) : null;
  }
  if ((dp != null && dp >= 1) || (dturn != null && dturn >= 90)) return withWind ? "気圧の上がり（1hPa 以上）か風向の変化（90° 以上）を伴う" : "気圧の上がり（1hPa 以上）を伴う";
  if (isNight(x, endH)) return "夜（日の入り 3時間後〜日の出）";
  if (endH >= x.sunriseH + 4 && endH <= x.sunsetH - 3) return "日中（日の出 4時間後〜日の入り 3時間前）";
  return "上のどれにも当たらない";
};
const kind = (x: Day) => kindOf(x, false);
const table = (title: string, xs: Day[], withWind: boolean) => {
  say();
  say(title);
  say();
  const m = new Map<string, number>();
  for (const x of xs.filter((x) => x.end)) m.set(kindOf(x, withWind), (m.get(kindOf(x, withWind)) ?? 0) + 1);
  say("| 種類 | 成立日 | 割合 |");
  say("|---|---|---|");
  for (const [k, v] of [...m].sort((a, b) => b[1] - a[1])) say(`| ${k} | ${v} | ${pct(v, xs.length)} |`);
};
say();
say("## 4. 成立日の種類分け（先に当たったものに入れる。原因の特定ではない）");
table(`### 4-1. 7年（2016〜2022、成立 ${hit.length} 日）：気温・降水・日照・気圧で`, hit, false);
const hit5 = hit.filter((x) => Number(x.date.slice(0, 4)) <= 2020);
table(`### 4-2. 5年（2016〜2020、成立 ${hit5.length} 日）：風速・風向も足して`, hit5, true);

// D-02：夜の3つの数を分ける
say();
say("### 4-3. 夜（日の入り 3時間後〜日の出）の3つの数");
say();
const nightEnd = hit.filter((x) => x.end && isNight(x, (x.end - Date.parse(`${x.date}T00:00:00Z`)) / H)).length;
const anyNight = hit.filter((x) => {
  const d0 = Date.parse(`${x.date}T00:00:00Z`);
  for (let k = 1; k <= 24; k++) {
    const end = d0 + k * H;
    const a = valAt(end - 2 * H, "temp");
    const b = valAt(end, "temp");
    if (a != null && b != null && round1(a - b) >= 3.5 && isNight(x, k)) return true;
  }
  return false;
}).length;
const nightKind = hit.filter((x) => x.end && kindOf(x, false) === "夜（日の入り 3時間後〜日の出）").length;
say("| 数 | 成立日 | 割合 |");
say("|---|---|---|");
say(`| いちばん大きな下がりの組の終わりが夜 | ${nightEnd} | ${pct(nightEnd, hit.length)} |`);
say(`| 条件を満たす組（2時間で 3.5℃ 以上）が夜に1つでもある | ${anyNight} | ${pct(anyNight, hit.length)} |`);
say(`| 先に当たったものに入れる種類分け（4-1）で「夜」 | ${nightKind} | ${pct(nightKind, hit.length)} |`);

// 4b. 時刻をそろえた比べ：成立日のいちばん大きな下がりの組と、同じ月・同じ終わりの時刻の「成り立たなかった日」の同じ時刻の組で、
//     雨・気圧の上がり・風向の変化がどれくらい起きているか（夕方の気圧の日変化・海陸風の切り替わりなど、時刻だけで起きることを除く）。
say();
say("## 4b. 時刻をそろえた比べ（成立日の組 と 同じ月・同じ時刻の、成り立たなかった日の組）");
say();
const feats = (date: string, end: number) => {
  const start = end - 2 * H;
  const rainNear = sumRain(start - H, end + H);
  const p0 = valAt(start, "pressure");
  const p1 = valAt(end, "pressure");
  const w0 = valAt(start, "direction");
  const w1 = valAt(end, "direction");
  const u0 = valAt(start, "wind");
  const u1 = valAt(end, "wind");
  return {
    rain: rainNear == null ? null : rainNear >= 0.5,
    press: p0 == null || p1 == null ? null : p1 - p0 >= 1,
    turn: Number(date.slice(0, 4)) > 2020 || w0 == null || w1 == null || u0 == null || u1 == null ? null : u0 >= 2 && u1 >= 2 && circDiff(w0, w1) >= 90,
  };
};
const tally = { rain: [0, 0, 0, 0], press: [0, 0, 0, 0], turn: [0, 0, 0, 0] } as Record<string, number[]>; // [成立の当たり, 成立の数, 対照の当たり, 対照の数]
const noDays = judged.filter((x) => x.state === "no");
for (const x of hit.filter((x) => x.end)) {
  const f = feats(x.date, x.end!);
  const d0 = Date.parse(`${x.date}T00:00:00Z`);
  const off = x.end! - d0;
  const ctrl = noDays.filter((y) => y.month === x.month).map((y) => feats(y.date, Date.parse(`${y.date}T00:00:00Z`) + off));
  for (const k of ["rain", "press", "turn"] as const) {
    if (f[k] == null) continue;
    const cs = ctrl.filter((c) => c[k] != null);
    if (!cs.length) continue;
    tally[k][0] += f[k] ? 1 : 0;
    tally[k][1] += 1;
    tally[k][2] += cs.filter((c) => c[k]).length / cs.length; // 1日ぶんの重みで足す
    tally[k][3] += 1;
  }
}
say("| 組の前後で起きたこと | 成立日の組 | 同じ月・同じ時刻の、成り立たなかった日の組 |");
say("|---|---|---|");
for (const [k, l] of [["rain", "雨（組の前後1時間に 0.5mm 以上）"], ["press", "気圧の上がり（2時間で 1hPa 以上）"], ["turn", "風向の変化（90° 以上、前後とも 2 m/s 以上。2016〜2020）"]] as const)
  say(`| ${l} | ${pct(tally[k][0], tally[k][1])}（${tally[k][1]} 日） | ${pct(tally[k][2], tally[k][3])} |`);

// 5. 持続：組の終わりのあと 1・2・3時間の気温（終わりの気温との差）
say();
say("## 5. 冷え込みの持続：いちばん大きな下がりの組の終わりからの気温の差（成立日、中央値と四分位）");
say();
const q = (v: number[], p: number) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) * p)] : NaN;
};
say("| 何時間後 | 日数 | 下の四分位 | 中央値 | 上の四分位 | 1℃ 以上戻った割合 |");
say("|---|---|---|---|---|---|");
const noDays5 = judged.filter((x) => x.state === "no");
const after = (date: string, end: number, k: number) => {
  const a = valAt(end, "temp");
  const b = valAt(end + k * H, "temp");
  return a == null || b == null ? null : round1(b - a);
};
for (const k of [1, 2, 3]) {
  const v = hit.filter((x) => x.end).flatMap((x) => {
    const d = after(x.date, x.end!, k);
    return d == null ? [] : [d];
  });
  say(`| ${k} | ${v.length} | ${q(v, 0.25)} | ${q(v, 0.5)} | ${q(v, 0.75)} | ${pct(v.filter((x) => x >= 1).length, v.length)} |`);
}
// D-03：同じ月・同じ時刻の、成り立たなかった日の同じ時刻からの変化（対照）
say();
say("対照：同じ月・同じ時刻の、成り立たなかった日（成立日 1 日につき、その月の成り立たなかった日すべての中央値をとり、それをまた中央値に）");
say();
say("| 何時間後 | 成立日 | 対照の中央値の中央値 | 対照で 1℃ 以上戻った割合（平均） |");
say("|---|---|---|---|");
for (const k of [1, 2, 3]) {
  const meds: number[] = [];
  const back: number[] = [];
  for (const x of hit.filter((x) => x.end)) {
    const off = x.end! - Date.parse(`${x.date}T00:00:00Z`);
    const c = noDays5.filter((y) => y.month === x.month).flatMap((y) => {
      const d = after(y.date, Date.parse(`${y.date}T00:00:00Z`) + off, k);
      return d == null ? [] : [d];
    });
    if (!c.length) continue;
    meds.push(q(c, 0.5));
    back.push(c.filter((z) => z >= 1).length / c.length);
  }
  say(`| ${k} | ${meds.length} | ${q(meds, 0.5)} | ${pct(back.reduce((a, b) => a + b, 0), back.length)} |`);
}

// 6. 日較差・最低気温との違い：成立日のうち、日較差が上位 10% に入らない日・下がりのあとが日の最低気温にならない日
say();
say("## 6. 既存の指標との違い");
say();
const notTopRange = hit.filter((x) => x.range != null && x.range < rangeQ).length;
say(`- 成立日のうち、日較差が上位 10% に入らない日：${notTopRange}／${hit.filter((x) => x.range != null).length}（${pct(notTopRange, hit.filter((x) => x.range != null).length)}）`);
const notMin = hit.filter((x) => x.end && x.tmin != null).filter((x) => {
  const t = valAt(x.end!, "temp");
  return t != null && t - x.tmin! >= 2;
}).length;
say(`- 成立日のうち、下がった先の気温が日の最低気温より 2℃ 以上高い日（日の最低気温の時刻とは別の出来事）：${notMin}／${hit.filter((x) => x.end && x.tmin != null).length}（${pct(notMin, hit.filter((x) => x.end && x.tmin != null).length)}）`);

// 7. 近いが成り立たなかった日（いちばん大きな下がり 3.0〜3.4℃）
say();
say("## 7. 近いが成り立たなかった日（いちばん大きな 2時間の下がりが 3.0〜3.4℃）");
say();
const near = judged.filter((x) => x.state === "no" && x.maxFall != null && x.maxFall >= 3 && x.maxFall < 3.5);
say(`- ${near.length} 日（成立日 ${hit.length} 日に対して ${(near.length / hit.length).toFixed(2)} 倍）。閾値のすぐ下にも、同じくらいの数の日がある。`);
const nearKinds = new Map<string, number>();
for (const x of near.filter((x) => x.end)) nearKinds.set(kind(x), (nearKinds.get(kind(x)) ?? 0) + 1);
say("| 種類 | 日 | 割合 |");
say("|---|---|---|");
for (const [k, v] of [...nearKinds].sort((a, b) => b[1] - a[1])) say(`| ${k} | ${v} | ${pct(v, near.length)} |`);

console.log("=====CHARACTER=====");
console.log(L.join("\n"));
console.log("=====END=====");
