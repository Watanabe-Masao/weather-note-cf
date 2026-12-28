// 振り返りの材料のうち、高知の外と上空、10分ごとの値、概況の文、天気図と雨雲（scripts/lookback-material.mjs が使う。決まり：docs/lookback.md 2-2章）。
// どれも「見に行けば分かった」ことを記事で「分からない」と書かないために、毎回取る（2026-12-26 渡辺さん「持っているのに見ていないは怠慢」）。
// 取る・読むだけで、何が起きたかは言わない。取れない物は、呼ぶ側が missing にわけを書く。
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { run as archiveRun } from "./archive.mjs";
import { withNotes } from "./lookback-wire-lib.mjs";
import { decodePng } from "./png.mjs";
import { cloudSheet, markedChart, radarSheet } from "./lookback-pictures.mjs";
import { amountText, radarText, readRadar } from "./lookback-radar.mjs";
import { SEA_AREAS, seaRows } from "./shelf.mjs";
import { warningText } from "./lookback-warnings.mjs";

/** 見る周りの地点。kind は頁の種類（a アメダス・s 気象官署）。 */
export const NEIGHBORS = [
  { name: "後免", block: "1249", kind: "a", side: "東隣" },
  { name: "安芸", block: "0755", kind: "a", side: "東の海沿い" },
  { name: "須崎", block: "0756", kind: "a", side: "西の海沿い" },
  { name: "本山", block: "0746", kind: "a", side: "北の山あい" },
  { name: "窪川", block: "0758", kind: "a", side: "西の台地" },
  { name: "江川崎", block: "1235", kind: "a", side: "西の内陸" },
  { name: "宿毛", block: "47897", kind: "s", side: "西の端" },
  { name: "室戸岬", block: "47899", kind: "s", side: "東の岬" },
];
/** 見る高層の観測所：高知の東・西・北に 1 つずつ。 */
export const UPPER = [
  { name: "潮岬", block: "47778" },
  { name: "福岡", block: "47807" },
  { name: "松江", block: "47741" },
];
const LEVELS = [925, 850, 700, 500];
const PREC = 74;
const [text, num] = [(s) => s.replace(/<[^>]*>|&nbsp;|\s/g, ""), (s) => (/^-?\d+(\.\d+)?$/.test(s) ? +s : null)];
const ymd = (d) => d.split("-").map(Number);

export const neighborUrl = (n, date) => { const [y, m, d] = ymd(date); return `https://www.data.jma.go.jp/stats/etrn/view/hourly_${n.kind}1.php?prec_no=${PREC}&block_no=${n.block}&year=${y}&month=${m}&day=${d}&view=`; };
export const upperUrl = (u, date, hour) => { const [y, m, d] = ymd(date); return `https://www.data.jma.go.jp/stats/etrn/upper/view/hourly_usp.php?year=${y}&month=${m}&day=${d}&hour=${hour}&atm=&point=${u.block}&view=`; };
export const WIND_URL = "https://www.jma.go.jp/bosai/windprofiler/data/47893.json";

/** 周りの 1 地点の、その日の 1 時間ごとの値（0 番目が 1 時）。値の無い欄は null。 */
export function neighborOf(html, n, date, { parseFullDay, columnMap }) {
  const [y, m, d] = ymd(date);
  if (!html.includes(`${y}年${m}月${d}日`)) throw new Error(`${n.name}：${date} の頁ではない`);
  const rows = parseFullDay(html);
  const col = (k) => rows.map((r) => (typeof r[k] === "number" ? r[k] : null));
  const v = { name: n.name, side: n.side, ...Object.fromEntries(["temp", "dew", "humidity", "rain", "sun", "wind"].map((k) => [k, col(k)])), direction: rows.map((r) => r.direction ?? null) };
  // アメダスの頁の風速は「風速・風向」の下の「平均風速」。アプリの読み取りが持っていない見出しなので、風向のすぐ左のマスを読む
  if (v.wind.every((x) => x == null)) {
    const dir = columnMap(html, true).direction;
    const cells = new Map([...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => text(c[1]))).filter((c) => dir > 0 && c.length > dir).map((c) => [+c[0], num(c[dir - 1])]));
    v.wind = rows.map((r) => cells.get(r.n) ?? null);
  }
  // 日照の合計：夜の空欄は「値なし」で、欠けではない
  v.sunTotal = rows.every((r) => typeof r.sun === "number" || r.raw.sun === "") && rows.some((r) => typeof r.sun === "number") ? Math.round(rows.reduce((a, r) => a + (typeof r.sun === "number" ? r.sun : 0), 0) * 10) / 10 : null;
  if (v.temp.every((x) => x == null)) throw new Error(`${n.name}：値が無い`);
  // 型に渡す行（品質つき）。材料の JSON には入れない
  Object.defineProperty(v, "rows", { value: rows.map((r) => ({ ...r, date, type: "actual", provider: "JMA" })), enumerable: false });
  return v;
}

/** 高層の観測 1 回（指定気圧面のうち、見る高さだけ）。欠測なら断る。 */
export function upperOf(html, u, date, hour, { compassAt }) {
  const [y, m, d] = ymd(date);
  if (!text(html).includes(`【${u.name}${y}年${m}月${d}日${hour}時】`)) throw new Error(`${u.name}：${date} ${hour}時の頁ではない`);
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => text(c[1]))).filter((c) => c.length === 6);
  const levels = LEVELS.flatMap((hPa) => {
    const c = rows.find((r) => r[0] === String(hPa));
    if (!c) return [];
    const [height, temp, humidity, wind, deg] = c.slice(1).map(num);
    return temp == null && wind == null ? [] : [{ hPa, height, temp, humidity, wind, direction: deg == null || !wind ? null : compassAt(deg) }];
  });
  if (!levels.length) throw new Error(`${u.name}：欠測`);
  return { name: u.name, hour, levels };
}

/** 高知の真上の風：3 時間ごと、見る高さにいちばん近い層（150m より離れていれば出さない）。u は東向き・v は北向きの成分。 */
const HEIGHTS = [600, 900, 1500, 3000];
export function windAloftOf(all, date, { compassAt, windOfDay }) {
  const day = windOfDay(all, date);
  const at = (h) => {
    const t = new Date(Date.parse(`${date}T00:00:00+09:00`) + h * 3_600_000).toISOString().replace(/\D/g, "").slice(0, 14);
    const layers = day[t];
    if (!Array.isArray(layers)) return null;
    const near = HEIGHTS.flatMap((want) => {
      const x = layers.filter((l) => typeof l.u === "number" && typeof l.v === "number").sort((a, b) => Math.abs(a.height - want) - Math.abs(b.height - want))[0];
      if (!x || Math.abs(x.height - want) > 150) return [];
      return [{ height: x.height, wind: Math.round(Math.hypot(x.u, x.v) * 10) / 10, direction: compassAt((Math.atan2(-x.u, -x.v) * 180) / Math.PI) }];
    });
    return near.length ? { hour: h, layers: near } : null;
  };
  const got = [0, 3, 6, 9, 12, 15, 18, 21].map(at).filter(Boolean);
  if (!got.length) throw new Error("この日の値が無い");
  return got;
}

/** 高知の沖（土佐湾）の海面水温の、日ごとの表と、平年値の表。 */
const SEA_AREA = "516";
export const seaUrl = (stat = false) => `https://www.data.jma.go.jp/kaiyou/data/db/kaikyo/series/engan/txt/area${SEA_AREA}${stat ? "-stat" : ""}.txt`;
/** 新しい日の値は昼前に出る。朝に作る材料のために、3 日前までの値を、その日付で使う。 */
const SEA_BACK_DAYS = 3;
/**
 * 土佐湾の海面水温（date の値、まだ無ければ、いちばん近い前の日の値）と、その日より前の5年の同じ月日の平均と幅、平年値。差は、出す桁に丸めた値どうしで。
 * 最近5年は、日ごとの値から数える。気象庁の統計の表の「過去5年」は、いま公表中の期間で固定なので、前の年の記事では、その日や後の年が混ざる（2026-12-27 の外部レビュー）。
 */
export function seaOf(body, stat, date, { roundJma }) {
  const r1 = (v) => roundJma(v, 1);
  const rows = seaRows(body).filter(([d, area, temp]) => area === SEA_AREA && d <= date && temp !== "");
  const byDay = new Map(rows.map((r) => [r[0], r]));
  if (byDay.size !== rows.length) throw new Error("同じ日の行が2つある");
  const day = [...byDay.keys()].sort().at(-1);
  if (!day || Date.parse(date) - Date.parse(day) > SEA_BACK_DAYS * 86_400_000) throw new Error(`${date} までの${SEA_BACK_DAYS}日に値が無い`);
  const [, , temp, flag] = byDay.get(day);
  const raw = stat.split("\n").map((l) => l.trim().split(",")).find((c) => c.length === 8 && `${c[1]}-${c[2]}` === day.slice(5) && c[3] === SEA_AREA)?.[4];
  if (!raw?.trim() || !(+raw > -999)) throw new Error(`${day.slice(5)} の平年値が無い`);
  const [v, normal, year] = [r1(temp), r1(+raw), +day.slice(0, 4)];
  // 5年のうち1年でも欠ければ、比べない（4年を「5年」と言わない。2月29日も）
  const five = [5, 4, 3, 2, 1].map((n) => byDay.get(`${year - n}${day.slice(4)}`)?.[2]);
  const mean = five.every((x) => x != null) ? r1(five.reduce((a, b) => a + b, 0) / 5) : null;
  return { area: SEA_AREAS[SEA_AREA], date: day, temp: v, quick: flag === "P", normal, gap: r1(v - normal), recent: mean == null ? null : { from: year - 5, to: year - 1, mean, max: r1(Math.max(...five)), min: r1(Math.min(...five)), gap: r1(v - mean) } };
}

/** 10 分ごとの値の表と、その中の時刻の分かる極値（日の値とは少し違うことがある）。値の欠けた欄の極値は null。 */
export function tenOf(html, date, p) {
  const [y, m, d] = ymd(date);
  if (!html.includes(`${y}年${m}月${d}日`)) throw new Error(`${date} の頁ではない`);
  const rows = p.parseTenTable(html);
  const best = (k, better) => {
    if (rows.some((r) => typeof r[k] !== "number")) return null;
    const v = rows.map((r) => r[k]).reduce((a, b) => (better(b, a) ? b : a));
    const top = rows.filter((r) => r[k] === v);
    // 資料不足（]）の値がいちばんになったら言わない（10分の一部しか測れていない）。ほかの時刻がいちばんなら、そのまま言う
    return top.some((r) => r.quality[k] === "insufficient") ? null : { v, at: top.map((r) => r.time) };
  };
  const [hi, lo] = [(a, b) => a > b, (a, b) => a < b];
  const rain = best("rain", hi);
  const wet = rows.filter((r) => typeof r.rain === "number" && r.rain > 0).map((r) => r.time);
  return { rows, peaks: { max: best("temp", hi), min: best("temp", lo), gust: best("gust", hi), pressureMin: best("pressure", lo), rain: rain && rain.v > 0 ? { ...rain, first: wet[0], last: wet.at(-1) } : null } };
}

/** 倉庫の控えから、その日の物を読む（名前 → 中身。.gz はほどく）。読めなければ断る。 */
export async function fromArchive(date, kinds, { run = archiveRun } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "lookback-archive-"));
  try {
    const r = await run(["get", date, "--kind", kinds.join(","), "--out", join(dir, "x")], { log: () => {} });
    return new Map(r.rows.map((f) => { const b = readFileSync(join(dir, "x", f.key)); return [f.key, f.key.endsWith(".gz") ? gunzipSync(b) : b]; }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const pad = (n) => String(n).padStart(2, "0");
/**
 * 日の最高・最低・最大瞬間風速の、分までの時刻（気象庁の10分ごとの記録に付いている「ここまでの極値」。時刻は UTC で入っている）。
 * きのうの分は、夜の終わりのこまがまだ控えに無いことがある。そのときは、日の値（day）と同じ値になっている物だけを出す。
 */
export function timesOf(files, day) {
  const last = [...files].filter(([k]) => k.startsWith("amedas/")).sort(([a], [b]) => (a < b ? -1 : 1)).at(-1);
  if (!last) return null;
  const all = JSON.parse(last[1]);
  const x = all[Object.keys(all).sort().at(-1)];
  const one = (k, v) => (x[k]?.[0] == null || x[k][0] !== v || !x[`${k}Time`] ? null : { v, at: `${pad((x[`${k}Time`].hour + 9) % 24)}:${pad(x[`${k}Time`].minute)}` });
  const got = { max: one("maxTemp", day.max), min: one("minTemp", day.min), gust: one("gust", day.gust) };
  return Object.values(got).some(Boolean) ? got : null;
}
/** 天気概況の文（VPFG50）：その日に出た全部を、出た順に。 */
export function overviewsOf(files) {
  return [...files].filter(([k]) => k.includes("_VPFG50_")).map(([, b]) => {
    const x = b.toString();
    return { at: x.match(/<ReportDateTime>([^<]+)/)?.[1].slice(0, 16) ?? "?", text: (x.match(/<Text type="本文">([\s\S]*?)<\/Text>/)?.[1] ?? "").replace(/\s+/g, " ").trim() };
  }).filter((o) => o.text).sort((a, b) => (a.at < b.at ? -1 : 1));
}

/** その日の実況天気図（元の絵と、日本のまわりに経緯線と印を重ねた絵）を dir に置く。アプリに残した物を先に、無ければ気象庁の頁から。 */
export async function chartsOf(date, dir, { p, appUrl, page, note }) {
  const hours = [];
  const why = [];
  for (const hour of p.CHART_HOURS) {
    const url = p.quickChartUrl(date, hour);
    let body = null;
    for (const from of [appUrl && new URL(`/api/wxchart-file/wxchart/quick/${date.slice(0, 7)}/${url.split("/").pop()}`, appUrl).href, url].filter(Boolean)) {
      try {
        body = await page(from);
        break;
      } catch (e) {
        why.push(e.message);
      }
    }
    if (!body) continue;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `tenkizu-${pad(hour)}.png`), body);
    try {
      writeFileSync(join(dir, `tenkizu-${pad(hour)}-shirushi.png`), markedChart(body));
    } catch (e) {
      note(`${hour}時：${e.message}`);
    }
    hours.push(hour);
  }
  if (!hours.length) throw new Error(why[0] ?? "取れない");
  return hours;
}

const hourName = (date, hour) => new Date(Date.parse(`${date}T00:00:00+09:00`) + hour * 3_600_000).toISOString().replace(/\D/g, "").slice(0, 14);
/**
 * その日のひまわりの雲の画像（倉庫の控え files から）を並べて dir に置く。赤外は毎正時の 0〜23 時（kumo-00-07.png など 3 枚）、色つきは 8〜16 時（kumo-iro.png）。
 * 24 時の分は次の日の控えにあるので、使わない。返すのは、赤外の絵のある時刻。
 */
export function cloudsOf(files, date, dir, { p, coast, note }) {
  const frame = (product) => (hour) => {
    const tiles = p.SAT_TILES.map((c) => ({ ...c, body: files.get(p.satKey({ ms: Date.parse(`${date}T00:00:00+09:00`) + hour * 3_600_000, product }, c.z, c.x, c.y)) }));
    // 1 枚でも欠けた時刻は、雲が無いのと見分けられないので、全部を「絵が無い」にする
    return { hour, tiles: tiles.every((t) => t.body) ? tiles : [] };
  };
  const ir = Array.from({ length: 24 }, (_, h) => frame("ir")(h));
  const color = Array.from({ length: 9 }, (_, i) => frame("color")(8 + i));
  const hours = ir.filter((f) => f.tiles.length).map((f) => f.hour);
  if (!hours.length) throw new Error("控えに、そろった時刻が無い");
  const lost = [["赤外", ir], ["色つき", color]].map(([name, fs]) => [name, fs.filter((f) => !f.tiles.length).map((f) => f.hour)]).filter(([, hs]) => hs.length);
  if (lost.length) note(lost.map(([name, hs]) => `${name} ${hs.join("・")}時`).join("、"));
  mkdirSync(dir, { recursive: true });
  for (const from of [0, 8, 16]) writeFileSync(join(dir, `kumo-${pad(from)}-${pad(from + 7)}.png`), cloudSheet(ir.slice(from, from + 8), p.SAT_TILES, coast));
  writeFileSync(join(dir, "kumo-iro.png"), cloudSheet(color, p.SAT_TILES, coast));
  return hours;
}

/** その日の雨雲の絵（毎正時、1〜24 時）を、8 こまずつ 3 枚に並べて dir に置く。kind が rain なら、解析雨量の絵（その時刻までの1時間の量）。返すのは、絵のある時刻と、機械の読み（read）。取れない・読めない時刻のわけは note に。 */
export async function radarOf(date, dir, { p, appUrl, page, coast, note, kind = "radar" }) {
  const [keyOf, name] = kind === "rain" ? [(t, c) => p.rasrfKey(t, "none", c.z, c.x, c.y), "uryo"] : [(t, c) => p.radarKey(t, c.z, c.x, c.y), "amagumo"];
  if (!appUrl) throw new Error("アプリの場所（WN_APP_URL）を渡していない");
  const tiles = p.radarTiles();
  const frames = [];
  const lost = [];
  for (let hour = 1; hour <= 24; hour++) {
    const t = hourName(date, hour);
    // 1 枚でも欠けた時刻は、雨が無いのと見分けられないので、全部を「絵が無い」にする
    const got = await Promise.all(tiles.map(async (c) => ({ ...c, body: await page(new URL(`/api/radar-file/${keyOf(t, c)}`, appUrl).href) }))).then((xs) => (xs.forEach((x) => decodePng(x.body)), xs)).catch((e) => (lost.push(`${hour}時：${e.message}`), []));
    frames.push({ hour, tiles: got });
  }
  const hours = frames.filter((f) => f.tiles.length).map((f) => f.hour);
  if (!hours.length) throw new Error(lost[0]);
  if (lost.length) note(lost.join("、"));
  mkdirSync(dir, { recursive: true });
  for (const from of [0, 8, 16]) writeFileSync(join(dir, `${name}-${pad(from + 1)}-${pad(from + 8)}.png`), radarSheet(frames.slice(from, from + 8), tiles, coast));
  return { hours, read: readRadar(frames, tiles, coast, p) };
}

/** 府県天気予報を、使う順に。同じ時刻の発表が 2 つあれば、アプリが選んだ物（preferred：訂正の電文など、worker/src/forecastParse.ts）、気象庁の電文、外の記録の順。 */
export const byUse = (issues) => issues.filter((i) => i.kind === "VPFD51").sort((a, b) => (b.preferred ?? 0) - (a.preferred ?? 0) || Number(a.issue_id.startsWith("shiro")) - Number(b.issue_id.startsWith("shiro")));
/** 予報の数。値の無い電文の欄（null と空）は、0 にせず null。 */
export const forecastNumber = (v) => (v == null || v === "" ? null : Number(v));
/** 時刻ごとの予報の数。値の無い時刻は入れない（個数が足りないことが、欠けに出る）。 */
export const numbersByHour = (entries) => entries.map((e) => ({ hour: +e.valid_from.slice(11, 13), v: forecastNumber(e.value) })).filter((x) => x.v !== null).sort((a, b) => a.hour - b.hour);

/** その日に関わる府県天気予報の全部の回（前の日の 17 時から、その日の 17 時まで）。同じ時刻の発表が 2 つあれば、byUse の先の物だけ（訂正があれば訂正）。 */
export function issuesOf(history, date, prev, { area, point }) {
  const seen = new Map();
  for (const i of byUse(history.issues).filter((x) => x.issued_at >= `${prev}T17:00` && x.issued_at < `${date}T18:00`)) {
    const at = i.issued_at.slice(0, 16);
    const mine = history.entries.filter((e) => e.issue_id === i.issue_id && e.valid_from.startsWith(date));
    if (seen.has(at) || !mine.length) continue;
    const one = (el, place, period) => mine.find((e) => e.element === el && e.place === place && (!period || e.period === period))?.value ?? null;
    seen.set(at, { at, weather: one("weather_text", area) ?? one("weather", area), wind: one("wind_text", area), min: one("temp_min", point, "PT9H"), max: one("temp_max", point, "PT9H"), pop: numbersByHour(mine.filter((e) => e.element === "pop" && e.place === area)) });
  }
  return [...seen.values()].sort((a, b) => (a.at < b.at ? -1 : 1));
}

/**
 * この日のデータの欄：一覧（shared/dataHoldings.ts）の物を、1 つずつ 4 つの状態のどれかにする。
 *   used … 材料に入れた／unseen … 手元にあるが、見ていない／fetch … 手元に無いが、取りに行ける（取りに行って取れなかった物は、わけつき）／none … 取れない（わけつき）
 * got は材料に入れた物の id、failed は id → 取れなかったわけ。調べるためだけの物（lookOnly）は、記事に使えないので出さない。
 * out は、出たときだけの物が、その日に出ていた名前（id → 名前の並び）。出ていた物は、記事が見るまで unseen のまま（withNotes が照らす）。
 */
export function dataOf(date, today, got, failed, { HOLDINGS, holdingOn, WATCH }, out = new Map()) {
  return HOLDINGS.filter((h) => !h.lookOnly).map((h) => {
    const row = { id: h.id, name: h.name, words: h.words, ...(WATCH[h.id].when ? { when: WATCH[h.id].when } : {}) };
    if (out.get(h.id)?.length) return { ...row, state: "unseen", out: out.get(h.id) };
    // その話を書く日に見る物（when）は、材料に行を出していても、書き手が「見た（…）」の行を足すまで「使った」にしない
    if (got.has(h.id)) return { ...row, state: row.when ? "unseen" : "used" };
    const s = holdingOn(h, date, today);
    if (s.state === "none") return { ...row, state: "none", why: s.why };
    const why = failed.get(h.id);
    return { ...row, state: s.state === "held" ? "unseen" : "fetch", ...(why ? { why } : {}) };
  });
}
const at = (v, digits) => (v == null ? "欠" : digits == null ? String(v) : v.toFixed(digits));
const when = (x) => x.at.slice(0, 3).join("・") + (x.at.length > 3 ? "ほか" : "");
/** 差の言葉。 */
const gapText = (d) => (d === 0 ? "と同じ" : `より${Math.abs(d).toFixed(1)}℃${d > 0 ? "高い" : "低い"}`);
const seaText = (s) =>
  `海 ${s.area}の海面水温（海域の平均で、1か所で測った値ではない。${s.quick ? "速報値" : "再解析値"}）：${+s.date.slice(5, 7)}/${+s.date.slice(8)}は${at(s.temp, 1)}℃。${s.recent ? `その前の5年（${s.recent.from}〜${s.recent.to}年）の同じ日の平均${at(s.recent.mean, 1)}℃${gapText(s.recent.gap)}（5年の幅は${at(s.recent.min, 1)}〜${at(s.recent.max, 1)}℃）。` : "その前の5年の同じ日の値がそろわないので、比べない。"}平年値（1991〜2020年）${at(s.normal, 1)}℃${gapText(s.gap)}`;
/**
 * .txt の行。「周り 〈地点〉：」「上空 〈地点〉：」「海 〈海域〉」「データ 〈状態〉：」の始まりは、検査（lookback-check-lib.mjs placedNumbers）が見る：
 * ここの数は、その場所の名前を書いた文だけが使える（高知の数の確かめを、何でも通す物にしないため）。
 */
/** 絵を見て書く行の見本。 */
const PICTURE_LINE = { chart: "天気図（09時）", radar: "雨雲（12時）", satellite: "雲の画像（12時）" };
export function aroundText({ rain, warnings, outlook, typhoons, ten, times, neighbors, neighborDiffs, upper, upperDiffs, aloft, sea, issues, pictures, radar, data: rows }, notes) {
  const data = withNotes(rows, notes);
  const line = (xs) => xs.join(" ");
  const list = (state, f) => data.filter((d) => d.state === state).map(f).join("／") || "なし";
  const sum = (xs, digits, unit) => (xs.some((v) => v == null) ? "欠" : `${xs.reduce((a, b) => a + b, 0).toFixed(digits)}${unit}`);
  const todo = (d) => (d.out ? `この日に出ていた：${d.out.join("・")}。記事に書くか、書かないわけを「見た（${d.out[0]}）：…」の行で足す` : pictures?.[d.id]?.length ? `絵を出した。見て「${PICTURE_LINE[d.id]}：…」の行を足す` : d.why ? `取り出せなかった：${d.why}` : d.when ? `見るのは：${d.when}。見たら「見た（${d.name}）：…」の行を足す` : "毎日かならず見る物");
  return [
    ...(times ? [`日の極値の時刻（分まで）：${[["最高", times.max], ["最低", times.min], ["最大瞬間", times.gust]].filter(([, x]) => x).map(([n, x]) => `${n}${at(x.v, 1)}は${x.at}`).join("、")}`] : []),
    ten
      ? `高知の10分ごとの値の中の極値：${[ten.max && `気温の最高${at(ten.max.v, 1)}（${when(ten.max)}）`, ten.min && `最低${at(ten.min.v, 1)}（${when(ten.min)}）`, ten.pressureMin && `気圧のいちばん低い値${at(ten.pressureMin.v, 1)}（${when(ten.pressureMin)}）`, ten.rain && `10分の雨の最大${at(ten.rain.v, 1)}mm（${when(ten.rain)}）、0.5mm以上の雨が最初に出たのは${ten.rain.first}・最後は${ten.rain.last}`].filter(Boolean).join("、")}`
      : "高知の10分ごとの値：取れていない",
    ...(issues?.length ? [`気象庁の予報の出し直し（この日の分。${issues.length}回）：${issues.map((i) => `${+i.at.slice(8, 10)}日${+i.at.slice(11, 13)}時「${at(i.weather)}」風「${at(i.wind)}」最高${at(i.max)} 最低${at(i.min)} 降水確率 ${line(i.pop.map((x) => `${x.hour}時:${x.v}`))}`).join("／")}`] : []),
    ...neighbors.map((n) => `周り ${n.name}（高知の${n.side}）：3時間ごとの 気温/露点/風 ${line([3, 6, 9, 12, 15, 18, 21, 24].map((h) => `${h}時:${at(n.temp[h - 1], 1)}/${at(n.dew[h - 1], 1)}/${at(n.direction[h - 1])}${at(n.wind[h - 1], 1)}`))}。1時間ごとの値の最高${at(Math.max(...n.temp.filter((v) => v != null)), 1)}・雨の合計${sum(n.rain, 1, "mm")}・日照の合計${n.sunTotal == null ? "欠" : `${at(n.sunTotal, 1)}時間`}`),
    ...(neighborDiffs ?? []).map((n) => `周り ${n.name}（前の日と比べて）：${n.lines.join("。")}`),
    ...upper.map((u) => `上空 ${u.name} ${u.hour}時（高層の観測。高知の真上ではない）：${line(u.levels.map((l) => `${l.hPa}hPa(約${l.height}m):${at(l.temp, 1)}℃・湿度${at(l.humidity)}%・${l.direction ?? "風向なし"}${at(l.wind, 1)}m/s`))}`),
    ...(upperDiffs ?? []).map((u) => `上空 ${u.name} ${u.hour}時（この回 − 12時間前／この回 − 前の日の${u.hour}時。露点は気温と湿度からの計算）：${u.lines.join("。")}`),
    ...(aloft ? [`上空 高知の真上（ウィンドプロファイラの観測）：${aloft.map((a) => `${a.hour}時 ${line(a.layers.map((l) => `${l.height}m:${l.direction}${at(l.wind, 1)}m/s`))}`).join("／")}`] : []),
    ...(sea ? [seaText(sea)] : []),
    ...radarText(radar),
    ...amountText(rain),
    ...warningText({ warnings, outlook, typhoons }),
    `データ 使った：${list("used", (d) => d.name)}`,
    `データ あるが見ていない：${list("unseen", (d) => `${d.name}（${todo(d)}）`)}`,
    `データ 取りに行ける：${list("fetch", (d) => `${d.name}（${d.why ? `今回は取れなかった：${d.why}` : todo(d)}）`)}`,
    `データ 取れない：${list("none", (d) => `${d.name}（${d.why}）`)}`,
  ];
}

/**
 * 人か AI が .txt に書き写した行（「天気概況（04:40）：「…」」「10分ごと（04:20）：湿度95%」）を、取った物と照らす。返すのは、合わない行とわけ。
 * 原本の文と全部の値は git に入れない（docs/archive.md 1章）ので、.txt に残るのは記事が使う所だけ。写し間違いは、作り直すときにここで拾う。
 */
export function wrongCopies(notes, { overviews, ten }) {
  const flat = (s) => s.normalize("NFKC").replace(/\s+/g, "");
  return notes.split("\n").flatMap((line) => {
    const m = line.match(/^(天気概況|10分ごと)（(\d\d:\d\d)）[：:](.*)$/);
    if (!m) return /^(天気概況|10分ごと)（/.test(line) ? [`${line}：時刻は（04:40）の形で書く`] : [];
    const [, kind, time, body] = m;
    if (kind === "天気概況") {
      if (!overviews) return [`${line}：概況の文が取れていないので、照らせない`];
      const text = overviews.filter((o) => o.at.slice(11) === time).map((o) => flat(o.text));
      const quotes = [...body.matchAll(/「([^」]+)」/g)].map((q) => flat(q[1]));
      if (!text.length) return [`${line}：${time} の発表は無い`];
      return quotes.length && quotes.every((q) => text.some((t) => t.includes(q))) ? [] : [`${line}：発表の文と違う`];
    }
    if (!ten) return [`${line}：10分ごとの観測が取れていないので、照らせない`];
    const row = ten.find((r) => r.time === time);
    if (!row) return [`${line}：${time} の行は無い`];
    const have = Object.values(row).filter((v) => typeof v === "number");
    const nums = (flat(body).match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    return nums.length && nums.every((n) => have.includes(n)) ? [] : [`${line}：その時刻の値と違う`];
  });
}

/**
 * 役に見せる 1 枚（Markdown）。概況の文など、気象庁の原本の文を含むので、リポジトリの中には置かない（docs/archive.md 1章）。
 */
export function sheetOf(m, raw) {
  const h = (n) => m.neighbors.map((x) => `${at(x.temp[n - 1], 1)}℃ 露点${at(x.dew[n - 1], 1)} ${at(x.direction[n - 1])}${at(x.wind[n - 1], 1)} 雨${at(x.rain[n - 1], 1)}`);
  const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${" --- |".repeat(head.length)}`, ...rows.map((r) => `| ${r.join(" | ")} |`)];
  return [
    `# 見る物：${m.date}`,
    "",
    "この日に持っている記録を、1回で取り出した物です。気象庁の原本の文と絵を含むので、リポジトリに入れません。絵は同じ所にあります。",
    "",
    "## 1. 天気図・雨雲・雨の量・雲の絵",
    m.pictures?.chart?.length ? `- 天気図：\`tenkizu-<時>.png\`（元の絵）と \`tenkizu-<時>-shirushi.png\`（日本のまわりを大きくし、5度ごとの経緯線と印を重ねた物）。${m.pictures.chart.join("・")}時。印は K 高知（赤い丸）・M 室戸岬・A 足摺岬・F 福岡・S 潮岬・T 東京。**前線や低気圧の場所は、印の絵で緯度と経度を読んでから書く。**` : "- 天気図：取れていない",
    m.pictures?.radar?.length ? `- 雨雲：\`amagumo-01-08.png\`・\`amagumo-09-16.png\`・\`amagumo-17-24.png\`（毎正時、その瞬間の雨の強さ。海岸線・1度ごとの線・印つき）。× のこまは絵が無い時刻で、雨が無いという意味ではない。` : "- 雨雲：取れていない",
    ...(m.pictures?.rain?.length ? ["- 雨の量（解析雨量）：`uryo-01-08.png`・`uryo-09-16.png`・`uryo-17-24.png`（毎正時、その時刻までの1時間の雨の量。雨雲の絵の強さとは別の物）。"] : []),
    ...(m.pictures?.satellite?.length ? ["- 雲の画像（ひまわり）：`kumo-00-07.png`・`kumo-08-15.png`・`kumo-16-23.png`（赤外。高い雲ほど白い。低い雲や霧は、海や地面と見分けにくい）と `kumo-iro.png`（色つき、8〜16時）。黄色は海岸線、線は2度ごと。左上の角の三角は、写っていない所。出典：気象庁「気象衛星ひまわり」、色つきは気象庁・NOAA/NESDIS・CSU/CIRA。"] : []),
    "",
    "## 2. 天気概況の文（高知地方気象台の発表、そのまま。記事に引く所だけ、.txt に「天気概況（04:40）：「…」」の行で書き写す）",
    ...(raw.overviews?.length ? raw.overviews.map((o) => `- ${o.at.replace("T", " ")}：${o.text}`) : ["取れていない"]),
    "",
    "## 3. 高知の10分ごとの観測（全部。記事に使う値は、.txt に「10分ごと（04:20）：湿度95%」の行で書き写す）",
    ...(raw.ten ? table(["時刻", "気温", "湿度", "風", "10分の雨", "10分の日照(分)", "海面気圧"], raw.ten.map((r) => [r.time, at(r.temp, 1), at(r.humidity), `${at(r.direction)}${at(r.wind, 1)}`, r.raw.rain || "欠", r.raw.sunMin || "-", at(r.pressure, 1)])) : ["取れていない"]),
    "",
    "## 4. 周りの地点の1時間ごとの観測（アメダスの雨の 0.0 は、降っていないのか 0.5mm 未満なのかを分けられない）",
    ...(m.neighbors.length ? table(["時", ...m.neighbors.map((n) => `${n.name}（${n.side}）`)], Array.from({ length: 24 }, (_, i) => [i + 1, ...h(i + 1)])) : ["取れていない"]),
    "",
    "## 5. 予報の出し直し・上空・この日のデータ",
    ...aroundText(m, "").filter((l) => !l.startsWith("周り")).map((l) => `- ${l}`),
    "",
  ].join("\n");
}
