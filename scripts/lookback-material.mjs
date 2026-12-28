// きのうの振り返りの材料を 1 回で作る（決まり：docs/lookback.md 2-2章）。日付を渡すと、JSON 1 枚と、書く役が読む .txt 1 枚を出す。
//
//   npm run lookback:material -- 2026-12-06 --out <置き場>/materials       <年>/<月>/<日付>.json と .txt
//   npm run lookback:material -- 2026-12-06 --out … --cache /tmp/m         取った物を残して、作り直すときに取り直さない
//   役に見せる 1 枚（概況の文・10 分ごと・周りの地点）と、天気図・雨雲の絵は、--look <所>（無ければ一時の置き場）に置く。リポジトリの中には置けない。
//   もうある .txt は上書きしない。作り直すときは --again（人か AI が書き足した「天気図（」「雨雲（」「雲の画像（」「天気概況（」「10分ごと（」「見た（」の行は残す）。
//
// アプリの URL は環境変数 WN_APP_URL から受け取る（リポジトリにもログにも書かない）。無ければ予報と平年値は「欠け」になる。
// 値の読み取り・型の事実は、アプリの正本を束ねて使う（scripts/lookback-material-parts.mjs）。ここは集めて並べるだけ。
// その日より後の値は、分けて置く「次の日」（after と nextForecast。記事の end と ahead だけが使う）のほかは入れない。取れない物は止めずに missing に書く（観測が無いときだけ止まる）。
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { aroundText, chartsOf, cloudsOf, dataOf, fromArchive, issuesOf, NEIGHBORS, neighborOf, neighborUrl, overviewsOf, radarOf, seaOf, seaUrl, sheetOf, tenOf, timesOf, UPPER, upperOf, upperUrl, WIND_URL, windAloftOf, wrongCopies } from "./lookback-around.mjs";
import { changedOf } from "./lookback-compare.mjs";
import { checkRadar } from "./lookback-radar.mjs";
import { BACK_DAYS, dayAdd, hasStart, outlookOf, outNames, typhoonsOf, warningsOf } from "./lookback-warnings.mjs";
import { recordsOf, recordsText, recordsUrl } from "./lookback-records.mjs";
import { filesOfTar, safeOut } from "./archive.mjs";
import { fetchPage, GAP_MS, load, newest, shelfReader, tagOf } from "./shelf.mjs";

const STATION = "47893";
const HOUR_KEYS = ["temp", "rain", "sun", "radiation", "wind", "pressure", "humidity", "dew"];
const MODEL = { temp: "temperature_2m", rain: "precipitation", cloud: "cloud_cover", radiation: "shortwave_radiation" };
const JMA = "出典：気象庁ホームページ（過去の気象データ）を加工";
const SEA = "出典：気象庁ホームページ（日本沿岸域の海面水温情報）を加工";
const METEO = "出典：Open-Meteo.com（CC BY 4.0、モデルの値）";
const WEEK = "日月火水木金土";
const NUM = /^-?\d+(\.\d+)?$/;
const DIR = /^(静穏|[東西南北]{1,3})$/;

export const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const jstOf = (ms) => `${new Date(ms + 9 * 3_600_000).toISOString().slice(0, 16)}+09:00`;
const prevMonth = (m) => addDays(`${m}-01`, -1).slice(0, 7);

/** 表の、ある欄のすぐ右のマス（風速の右の風向、露点の右の蒸気圧）。アプリの表の読み取りが持っていない欄だけに使う。 */
export function cellsAfter(html, key, { columnMap, hourly }) {
  const at = columnMap(html, hourly)[key];
  const table = html.match(/<table[^>]*id=['"]tablefix1['"][^>]*>([\s\S]*?)<\/table>/i)?.[1] ?? "";
  const out = new Map();
  if (!(at >= 0)) return out;
  for (const [, tr] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...tr.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1].replace(/<[^>]*>|&nbsp;|\s/g, ""));
    if (cells.length > at + 1) out.set(+cells[0], cells[at + 1]);
  }
  return out;
}

/** 雨の元の字の区別：none＝「--」（降っていない）・trace＝「0.0」（0.5mm 未満の雨）・wet＝0.5mm 以上・unknown＝分からない。 */
export const rainMark = (raw, v) => (v == null ? "unknown" : raw.startsWith("--") ? "none" : v === 0 ? "trace" : "wet");

/** 1 日の 1 時間ごとの値（0 番目が 1 時）。marks は、ただの数でないマスの元の字（雨・日照の「--」と、夜の空欄は除く）。 */
export function hoursOf(rows, vapor) {
  const col = (k) => rows.map((r) => (typeof r[k] === "number" ? r[k] : null));
  const marks = rows.flatMap((r) => HOUR_KEYS.flatMap((k) => (NUM.test(r.raw[k]) || (r.raw[k] === "--" && (k === "rain" || k === "sun")) || (r.raw[k] === "" && (k === "sun" || k === "radiation") && (r.n < 9 || r.n > 15)) ? [] : [{ hour: r.n, key: k, raw: r.raw[k] }])).concat(r.weather == null ? [{ hour: r.n, key: "weather", raw: r.raw.weather }] : []));
  return {
    hour: rows.map((r) => r.n),
    weather: rows.map((r) => r.weather ?? null),
    temp: col("temp"),
    rain: col("rain"),
    rainMark: rows.map((r) => rainMark(r.raw.rain, r.rain)),
    sun: col("sun"),
    radiation: col("radiation").map((v) => (v == null ? null : Math.round((v * 1e6) / 3600))),
    direction: rows.map((r) => r.direction ?? null),
    wind: col("wind"),
    pressure: col("pressure"),
    humidity: col("humidity"),
    dew: col("dew"),
    vapor: rows.map((r) => (NUM.test(vapor.get(r.n) ?? "") ? +vapor.get(r.n) : null)),
    marks,
  };
}

const DAY_KEYS = ["max", "min", "rain", "sun", "windMax", "gust"];
/** 日の値 1 つ。 */
export function dayOf(row, dirs) {
  const v = (k) => (typeof row[k] === "number" ? row[k] : null);
  const dir = (m) => (DIR.test(m?.get(row.n) ?? "") ? m.get(row.n) : null);
  return {
    date: row.date,
    max: v("max"), min: v("min"), rain: v("rain"), rainMark: rainMark(row.raw.rain, row.rain), sun: v("sun"),
    windMax: v("windMax"), windMaxDir: dir(dirs.wind), gust: v("gust"), gustDir: dir(dirs.gust),
    dayWeather: row.dayWeather ?? null, nightWeather: row.nightWeather ?? null,
    marks: DAY_KEYS.filter((k) => !NUM.test(row.raw[k]) && row.raw[k] !== "--").map((k) => ({ key: k, raw: row.raw[k] })),
  };
}

/** 前の日 17 時の気象庁の発表から、その日の分。無ければ null（ほかの時刻の発表で代えない）。 */
export function forecastOf(history, date, { area, point }) {
  const at = `${addDays(date, -1)}T17:00`;
  // 同じ発表が 2 つの出どころで入っていることがある。気象庁の電文を先に使う
  const ids = history.issues.filter((i) => i.kind === "VPFD51" && i.issued_at.startsWith(at)).map((i) => i.issue_id).sort((a, b) => a.startsWith("shiro") - b.startsWith("shiro"));
  for (const id of ids) {
    const mine = history.entries.filter((e) => e.issue_id === id && e.valid_from.startsWith(date));
    if (!mine.length) continue;
    const one = (el, place, period) => mine.find((e) => e.element === el && e.place === place && (!period || e.period === period))?.value ?? null;
    const byHour = (el, place) => mine.filter((e) => e.element === el && e.place === place).map((e) => ({ hour: +e.valid_from.slice(11, 13), v: e.value })).sort((a, b) => a.hour - b.hour);
    const n = (v) => (v == null || v === "" ? null : Number(v));
    return {
      issuedAt: `${at}+09:00`,
      weather: one("weather_text", area, "P1D") ?? one("weather", area, "P1D"),
      wind: one("wind_text", area, "P1D"),
      min: n(one("temp_min", point, "PT9H")),
      max: n(one("temp_max", point, "PT9H")),
      pop: byHour("pop", area).map((x) => ({ hour: x.hour, v: Number(x.v) })),
      threeHourly: { weather: byHour("weather_3h", area), windDir: byHour("wind_dir_3h", area), windClass: byHour("wind_speed_3h", area), temp: byHour("temp", point).map((x) => ({ hour: x.hour, v: Number(x.v) })) },
    };
  }
  return null;
}

/**
 * 次の日の朝 5 時の発表の、その日の天気の文と、日中（9〜18時）の最高。記事の「これからへ」に引く形で返す。無ければ null。
 * day は次の日。発表の文の空きは、1 つの半角の空きにそろえる（言葉は変えない）。
 */
export function nextForecastOf(history, day, place) {
  const i = issuesOf(history, day, addDays(day, -1), place).find((x) => x.at === `${day}T05:00`);
  if (!i?.weather || i.max == null) return null;
  return { issued: `${+day.slice(5, 7)}月${+day.slice(8)}日5時`, text: `${i.weather.replace(/\s+/g, " ").trim()}。日中の最高${i.max}℃` };
}

/** モデル 1 つの、その日の 1〜24 時（各時刻の 24 時間前の計算）。値が 1 つも無い欄は null。 */
export function modelOf(json, date) {
  const at = Array.from({ length: 24 }, (_, i) => (i === 23 ? `${addDays(date, 1)}T00:00` : `${date}T${String(i + 1).padStart(2, "0")}:00`)).map((t) => json.hourly.time.indexOf(t));
  return Object.fromEntries(
    Object.entries(MODEL).map(([k, f]) => {
      const vs = at.map((i) => json.hourly[`${f}_previous_day1`]?.[i] ?? null);
      return [k, vs.some((v) => v != null) ? vs : null];
    }),
  );
}

/** 倉庫の棚 id（model-prev は月ごと、model-days は1日ごと）から、その日の入ったモデルの計算（モデルの名前 → 中身と、取った時刻）。無ければ投げる。 */
export async function modelsFromShelf(id, date, reader = shelfReader()) {
  const tar = newest((await reader.assets(tagOf(id))) ?? []).find((a) => date.startsWith(a.month));
  if (!tar) throw new Error(`棚 ${id} に ${date} が無い`);
  return Object.fromEntries(filesOfTar(await reader.whole(tar)).map((f) => [f.key.match(/([^/]+)\.json\.gz$/)[1], { at: Date.parse(f.takenAt), body: gunzipSync(f.data).toString("utf8") }]));
}

/** 取った物を残す所（無ければ残さない）。アプリの URL は残さない（名前だけで引く）。 */
function cacheOf(dir) {
  const file = (key) => join(dir, `${createHash("sha256").update(key).digest("hex").slice(0, 24)}.json`);
  return {
    get: (key) => (dir && existsSync(file(key)) ? JSON.parse(readFileSync(file(key), "utf8")) : null),
    put(key, x) {
      if (!dir) return;
      mkdirSync(dir, { recursive: true });
      writeFileSync(file(key), JSON.stringify({ key, ...x }));
    },
  };
}

/** 材料 1 枚（JSON）を作る。 */
export async function materialOf(date, { appUrl = "", cacheDir = "", lookDir = "", now = Date.now(), get, archive = fromArchive, shelf = modelsFromShelf, prev = null, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)) } = {}) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date)) || addDays(date, 0) !== date) throw new Error("日付は YYYY-MM-DD");
  if (date >= jstOf(now).slice(0, 10)) throw new Error(`${date} はまだ終わっていない`);
  const p = await load(new URL("lookback-material-parts.mjs", import.meta.url));
  const station = p.stations.find((s) => s.blockNo === STATION);
  const cache = cacheOf(cacheDir);
  const missing = [];
  const sources = [];
  let last = "";
  /** 1 つ取る。同じ相手には間をあける。 */
  const take = async (what, key, url, credit) => {
    let x = cache.get(key);
    if (!x) {
      const host = new URL(url).host;
      if (host === last) await wait(GAP_MS);
      last = host;
      x = { at: now, body: await fetchPage(url, { get, wait }) };
      cache.put(key, x);
    }
    sources.push({ what, fetchedAt: jstOf(x.at), credit });
    return x;
  };
  /** 無くても材料は作れる物。取れなければ missing に書く。 */
  const maybe = async (what, f) => {
    try {
      const v = await f();
      if (v != null) return v;
      missing.push({ what, why: "無い" });
    } catch (e) {
      missing.push({ what, why: e.message });
    }
    return null;
  };

  // 観測：1 時間ごと（その日と前の日）・日ごと（前の月とこの月、その日まで）
  const taken = [];
  const hourly = async (d) => {
    const x = await take(`1時間ごとの観測 ${d}`, `hourly/${STATION}/${d}`, p.tableUrl(station, +d.slice(0, 4), +d.slice(5, 7), +d.slice(8)), JMA);
    const [y, m, dd] = d.split("-").map(Number);
    if (!x.body.includes(`${y}年${m}月${dd}日`)) throw new Error(`${d} の頁ではない`);
    const rows = p.parseTable(x.body, true).map((r) => ({ ...r, date: d, type: "actual", provider: "JMA" }));
    if (rows.length !== 24) throw new Error(`${d} の1時間ごとの行が ${rows.length}（24 のはず）`);
    taken.push(x.at);
    return { rows, values: hoursOf(rows, x.body.includes("蒸気圧") ? cellsAfter(x.body, "dew", { ...p, hourly: true }) : new Map()) };
  };
  const today = await hourly(date);
  const before = await hourly(addDays(date, -1));
  const month = date.slice(0, 7);
  const dayRows = [];
  const days = [];
  // 次の日の値は、あとから足す一行（記事の end）のためだけに、本体と分けて持つ。まだ終わっていない日は「まだ無い」（null）
  const nextDate = addDays(date, 1);
  const nextEnded = nextDate < jstOf(now).slice(0, 10);
  let after = null;
  for (const m of [prevMonth(month), month, ...(nextEnded && nextDate.slice(0, 7) !== month ? [nextDate.slice(0, 7)] : [])]) {
    // この月の頁は毎日変わるので、残した物も「何日の分のために取ったか」まで名前に入れる
    const x = await take(`日ごとの観測 ${m}`, `daily/${STATION}/${m}${m >= month ? `/${date}` : ""}`, p.tableUrl(station, +m.slice(0, 4), +m.slice(5)), JMA);
    if (!x.body.includes(`${+m.slice(0, 4)}年${+m.slice(5)}月`)) throw new Error(`${m} の頁ではない`);
    taken.push(x.at);
    const dirs = { wind: cellsAfter(x.body, "windMax", { ...p, hourly: false }), gust: cellsAfter(x.body, "gust", { ...p, hourly: false }) };
    const all = p.parseTable(x.body).map((r) => ({ ...r, date: `${m}-${String(r.n).padStart(2, "0")}`, type: "actual", provider: "JMA" }));
    const next = nextEnded && all.find((r) => r.date === nextDate && typeof r.max === "number");
    if (next) after = dayOf(next, dirs);
    const rows = all.filter((r) => r.date <= date);
    dayRows.push(...rows);
    days.push(...rows.map((r) => dayOf(r, dirs)));
  }
  const day = days.find((d) => d.date === date);
  if (!day || day.max == null) throw new Error(`${date} の日の値がまだ無い`);
  // 概況は、日が変わってすぐの頁にはまだ無い（2026-12-26 0:43 に見た 12/25 の頁）
  for (const [k, name] of [["dayWeather", "昼の概況"], ["nightWeather", "夜の概況"]]) if (day[k] == null) missing.push({ what: name, why: "気象庁の頁にまだ無い" });
  for (const k of ["hour", "day"]) {
    const marks = k === "hour" ? today.values.marks.map((m) => `${m.hour}時の${m.key}「${m.raw}」`) : day.marks.map((m) => `${m.key}「${m.raw}」`);
    if (marks.length) missing.push({ what: k === "hour" ? "1時間ごとの観測の印" : "日の値の印", why: marks.join("・") });
  }

  // その月としての観測史上の順位（表は毎日変わるので、残した物も「何日の分のために取ったか」まで名前に入れる）
  const records = await maybe("その月としての観測史上の順位", async () => {
    const x = await take(`観測史上1〜10位の値 ${+month.slice(5)}月`, `records/${STATION}/${month.slice(5)}/${date}`, recordsUrl(STATION, station.precNo, +month.slice(5)), JMA);
    const got = recordsOf(x.body, day, days);
    if (got.unread.length) missing.push({ what: "その月としての観測史上の順位", why: `読めない：${got.unread.join("・")}` });
    return got;
  });

  // アプリが持っている物：前の日 17 時の予報・平年値
  const app = async (what, key, path) => {
    if (!cache.get(key) && !appUrl) throw new Error("アプリの場所（WN_APP_URL）を渡していない");
    return JSON.parse((await take(what, key, cache.get(key) ? "" : new URL(path, appUrl).href, "気象庁の発表（アプリの保存）を加工")).body);
  };
  let issues = null;
  const forecast = await maybe("前の日17時の予報", async () => {
    const h = await app("予報の発表の記録", `forecast/${STATION}/${date}`, `/api/forecast-history?station=${STATION}&date=${date}`);
    issues = issuesOf(h, date, addDays(date, -1), p.STATION_PLACES[STATION].forecast);
    return forecastOf(h, date, p.STATION_PLACES[STATION].forecast);
  });
  // 「これからへ」に引く、次の日の朝5時の予報。次の日のことなので、after と同じく本体と分けて持つ。朝5時より前は、まだ無い
  const nextForecast = jstOf(now).slice(0, 16) < `${nextDate}T05:00` ? null : await maybe("次の日の朝5時の予報", async () => nextForecastOf(await app("次の日の予報の発表の記録", `forecast-next/${STATION}/${nextDate}`, `/api/forecast-history?station=${STATION}&date=${nextDate}`), nextDate, p.STATION_PLACES[STATION].forecast));
  if (forecast) {
    for (const [k, name] of [["weather", "天気の言葉"], ["wind", "風の言葉"], ["max", "最高"], ["min", "最低"]]) if (forecast[k] == null) missing.push({ what: `予報の${name}`, why: "発表に無い" });
    if (forecast.pop.length !== 4) missing.push({ what: "予報の降水確率", why: `${forecast.pop.length} 個（4 個のはず）` });
    for (const [k, v] of Object.entries(forecast.threeHourly)) if (v.length !== 8) missing.push({ what: `3時間ごとの予報 ${k}`, why: `${v.length} 個（8 個のはず）` });
  }
  const normals = await maybe("日ごとの平年値", async () => app("平年値", `normals/${STATION}`, `/api/normals?station=${STATION}`));

  // 1978 年からの日ごとの値：4 つの季節を全部（1978 年からの前後 7 日の順位と、季節の始まりが使う）。表は月が終わると増えるので、日付も名前に入れる
  const history = await maybe("1978年からの日ごとの値", async () => {
    const got = [];
    for (const start of [12, 3, 6, 9]) got.push(await app(`1978年からの日ごとの記録（${start}月からの季節）`, `season-rain/${STATION}/${start}/${date}`, `/api/season-history?station=${STATION}&start=${start}&rain=1`));
    return got.every((h) => h.supported) ? got : null;
  });

  // モデル 4 つ（各時刻の 24 時間前の計算）。Open-Meteo は回数の上限（HTTP 429）に当たることがあるので、
  // 倉庫の棚 → Open-Meteo → 前に作った材料（prev）の順に使う。終わった日の計算は後から変わらないので、どれでも値は同じ
  const models = {};
  // 24 時の値は次の日の 0 時にあるので、月の終わりの日は、月の棚でなく1日ごとの棚から
  const spans = p.HOLDINGS.find((h) => h.id === "model-prev").spans.filter((s) => s.at === "shelf" && s.from <= date);
  const shelved = nextDate.slice(0, 7) === month && spans.some((s) => s.id === "model-prev" && date <= s.until.day) ? "model-prev" : spans.find((s) => s.id === "model-days")?.id;
  let kept = null;
  let stop = "";
  for (const model of p.FORECAST_MODELS) {
    const what = `モデルの計算 ${model}`;
    const key = `model/${STATION}/${date}/${model}`;
    const got = await maybe(what, async () => {
      if (shelved && !cache.get(key)) {
        // 棚が読めなければ、Open-Meteo に聞く
        kept ??= await shelf(shelved, date).catch(() => ({}));
        if (kept[model]) {
          cache.put(key, kept[model]);
          sources.push({ what: `${what}（倉庫の棚）`, fetchedAt: jstOf(kept[model].at), credit: METEO });
          return modelOf(JSON.parse(kept[model].body), date);
        }
      }
      try {
        if (stop) throw new Error(stop);
        const q = new URLSearchParams({ ...p.coords(station), timezone: "Asia/Tokyo", start_date: date, end_date: addDays(date, 1), models: model, hourly: Object.values(MODEL).map((f) => `${f}_previous_day1`).join(",") });
        return modelOf(JSON.parse((await take(what, key, `https://previous-runs-api.open-meteo.com/v1/forecast?${q}`, METEO)).body), date);
      } catch (e) {
        if (/HTTP 429/.test(e.message)) stop = "取れる回数の上限に当たった（HTTP 429）";
        const before = prev?.date === date && prev.station === STATION ? prev.models?.[model] : null;
        if (!before) throw stop ? new Error(stop) : e;
        const from = prev.sources?.find((s) => s.what.startsWith(what));
        sources.push({ what: `${what}（前に作った材料の値）`, fetchedAt: from?.fetchedAt ?? prev.madeAt, credit: METEO });
        return before;
      }
    });
    models[model] = got;
    for (const [k, v] of Object.entries(got ?? {})) if (!v) missing.push({ what: `${what} の ${k}`, why: "値が無い" });
  }

  // 高知の外と上空・10 分ごとの値・天気図（lookback-around.mjs）。取れなければ欠けに書き、この日のデータの欄にもわけを出す
  const failed = new Map();
  const look = async (id, what, f) => {
    const n = missing.length;
    const v = await maybe(what, f);
    if (v == null) failed.set(id, missing[n].why);
    return v;
  };
  const ten = await look("obs-10min", "高知の10分ごとの観測", async () => tenOf((await take("10分ごとの観測", `ten/${STATION}/${date}`, p.tableUrl(station, +date.slice(0, 4), +date.slice(5, 7), +date.slice(8)).replace("/hourly_s1", "/10min_s1"), JMA)).body, date, p));
  const eve = addDays(date, -1);
  const nearOf = async (n, d) => neighborOf((await take(`1時間ごとの観測 ${n.name}${d === date ? "" : ` ${d}`}`, `near/${n.block}/${d}`, neighborUrl(n, d), JMA)).body, n, d, p);
  const neighbors = [];
  const neighborDiffs = [];
  for (const n of NEIGHBORS) {
    const v = await look("neighbors", `周りの地点 ${n.name}`, () => nearOf(n, date));
    if (!v) continue;
    neighbors.push(v);
    // 前の日の分は比べるためだけ。取れなくても、この日の値は使える
    const w = await maybe(`周りの地点 ${n.name} の前の日`, () => nearOf(n, eve));
    if (w) neighborDiffs.push(p.neighborDiffOf({ name: n.name, station: n.block, date, rows: [...w.rows, ...v.rows] }));
  }
  const soundOf = async (u, d, hour) => upperOf((await take(`高層の観測 ${u.name} ${d === date ? "" : `${d} `}${hour}時`, `upper/${u.block}/${d}/${hour}`, upperUrl(u, d, hour), JMA)).body, u, d, hour, p);
  const upper = [];
  const upperDiffs = [];
  for (const u of UPPER) {
    const old = {};
    for (const hour of [9, 21]) old[hour] = await maybe(`高層の観測 ${u.name} 前の日の${hour}時`, () => soundOf(u, eve, hour));
    const now = {};
    for (const hour of [9, 21]) {
      now[hour] = await look("upper-air", `高層の観測 ${u.name} ${hour}時`, () => soundOf(u, date, hour));
      if (!now[hour]) continue;
      upper.push(now[hour]);
      upperDiffs.push(p.upperChangeOf({ name: u.name, hour, now: now[hour].levels, round: (hour === 9 ? old[21] : now[9])?.levels ?? null, day: old[hour]?.levels ?? null }));
    }
  }
  // 高知の沖の海面水温：行は毎回出し、使うかは書き手が決める（リストの topic）。表は毎日変わるので、残した物も「何日の分のために取ったか」まで名前に入れる
  const sea = await look("sea-temp", "海面水温", async () => {
    const [body, stat] = [await take("海面水温", `sea/${date}`, seaUrl(), SEA), await take("海面水温の平年値", `sea-stat/${date}`, seaUrl(true), SEA)].map((x) => x.body);
    return seaOf(body, stat, date, p);
  });
  // 倉庫の控え：極値の分までの時刻・概況の文・高知の真上の風。一覧にその日が無い物は、取りに行かない
  const today0 = jstOf(now).slice(0, 10);
  const stateOf = (id) => p.holdingOn(p.HOLDINGS.find((h) => h.id === id), date, today0).state;
  const kinds = [["overview", "forecast"], ["wind", "wind"], ["obs-10min", "amedas"], ["warning", "warning"], ["outlook", "outlook"], ["typhoon", "typhoon"]].filter(([id, kind]) => stateOf(id) !== "none" && (kind !== "amedas" || date >= "2026-11-14")).map(([, kind]) => kind);
  const files = (kinds.length ? await maybe("倉庫の控え", async () => {
    const x = await archive(date, kinds);
    sources.push({ what: "倉庫の控え（気象庁の電文・10分ごとの観測・上空の風）", fetchedAt: jstOf(now), credit: "出典：気象庁（防災情報XML・ホームページ）を加工" });
    return x;
  }) : null) ?? new Map();
  const times = files.size && kinds.includes("amedas") ? await maybe("一日の最高・最低・最大瞬間風速の、分までの時刻", async () => timesOf(files, day)) : null;
  const overviews = kinds.includes("forecast") ? await look("overview", "天気概況の文", async () => { const xs = overviewsOf(files); return xs.length ? xs : null; }) : null;
  const aloft = kinds.includes("wind")
    ? await look("wind", "高知の真上の風", async () => {
        const kept = [...files].find(([k]) => k.startsWith("miss/wind/"))?.[1];
        // きのうの分は、控えに入るのが次の夜。気象庁の頁に残る約 48 時間のうちなら、そこから
        return windAloftOf(JSON.parse(kept ?? (await take("高知の真上の風", `aloft/${STATION}/${date}`, WIND_URL, "出典：気象庁ホームページ（ウィンドプロファイラ）を加工")).body), date, p);
      })
    : null;
  // 出たときだけの物：その日に高知に出ていたかを、毎回かならず調べる（見るべき物のリスト shared/watchList.ts の check）
  const check = (id, what, f) =>
    kinds.includes(id)
      ? look(id, what, () => {
          // 予報の電文は毎日ある。それも無ければ、控えがまだそろっていない（「出ていない」と取り違えない）
          if (![...files.keys()].some((k) => /_VPF[A-Z]\d\d_/.test(k))) throw new Error("その日の控えが、まだ読めない");
          return f();
        })
      : null;
  let past = new Map();
  const warnings = await check("warning", "警報・注意報", async () => {
    // 注意報は出たまま何日も続くので、0時の状態が決まる電文まで、前の日へさかのぼる
    const from = p.HOLDINGS.find((h) => h.id === "warning").spans[0].from;
    for (let d = dayAdd(date, -1), n = 0; n < BACK_DAYS && d >= from && !hasStart(past, date, p); d = dayAdd(d, -1), n++) past = new Map([...past, ...(await archive(d, n ? ["warning"] : ["warning", "outlook"]))]);
    return warningsOf(new Map([...past, ...files]), date, p);
  });
  const outlook = await check("outlook", "警報の見通し", () => {
    const o = outlookOf(new Map([...past, ...files]), date);
    if (!o.count) throw new Error("早期注意情報の電文が無い");
    return o;
  });
  const { latitude, longitude } = p.coords(station);
  const typhoons = await check("typhoon", "台風の発表", () => typhoonsOf(files, date, p, { lat: +latitude, lon: +longitude }));
  const out = new Map(Object.entries({ warning: warnings, outlook, typhoon: typhoons }).filter(([, v]) => v).map(([id, v]) => [id, outNames[id](v)]));
  // 絵：見る所を渡したときだけ。同じ相手には間をあける（自分のアプリは別）
  const page = async (url) => {
    const { host, pathname } = new URL(url);
    // 残すときの名前は、相手の名前を入れず、道だけ（アプリの URL を残さない）
    const kept = cache.get(`page${pathname}`);
    if (kept) return Buffer.from(kept.base64, "base64");
    if (host === last && !(appUrl && host === new URL(appUrl).host)) await wait(GAP_MS);
    last = host;
    const body = await fetchPage(url, { get, wait, binary: true });
    cache.put(`page${pathname}`, { at: now, base64: body.toString("base64") });
    return body;
  };
  const pictures = {};
  let [radar, rain] = [null, null];
  const coast = () => JSON.parse(readFileSync(new URL("../public/data/coast-japan.json", import.meta.url), "utf8"));
  if (lookDir)
    for (const [id, what, f] of [
      ["chart", "実況の天気図の絵", () => chartsOf(date, lookDir, { p, appUrl, page, note: (why) => missing.push({ what: "天気図の印", why }) })],
      ["radar", "雨雲レーダーの絵", async () => {
        const got = await radarOf(date, lookDir, { p, appUrl, page, coast: coast(), note: (why) => missing.push({ what: "雨雲の絵の、一部の時刻", why }) });
        radar = got.read;
        return got.hours;
      }],
      ["rain", "解析雨量の絵", async () => {
        const got = await radarOf(date, lookDir, { p, appUrl, page, coast: coast(), kind: "rain", note: (why) => missing.push({ what: "解析雨量の絵の、一部の時刻", why }) });
        rain = got.read;
        return got.hours;
      }],
      // ひまわりは量が多いので、この日の控えを、ここで別に取り出す
      ["satellite", "ひまわりの雲の画像", async () => cloudsOf(await archive(date, ["satellite"]), date, lookDir, { p, coast: coast(), note: (why) => missing.push({ what: "ひまわりの雲の画像の、無い時刻", why }) })],
    ]) {
      if (stateOf(id) === "none") continue;
      const hours = await look(id, what, f);
      if (hours) {
        pictures[id] = hours;
        sources.push({ what: `${what} ${hours.length}枚`, fetchedAt: jstOf(now), credit: "出典：気象庁ホームページ（天気図・雨雲の動き・解析雨量・気象衛星ひまわり）を加工" });
      }
    }
  const read = { "obs-hourly": true, "obs-daily": true, "obs-10min": ten, records, neighbors: neighbors.length, "upper-air": upper.length, wind: aloft, overview: overviews, forecast, "forecast-3h": forecast?.threeHourly.weather.length, "model-prev": Object.values(models).some(Boolean), warning: warnings, outlook, typhoon: typhoons, rain, "sea-temp": sea };
  // リストで毎回見ると決めた物を、この道具が読んでいなければ止まる（天気図・雨雲・雲の画像は絵で、見て書いた行が「見た」になる）
  const forgot = p.MUST_READ.filter((id) => !(id in read) && !["chart", "radar", "satellite"].includes(id));
  if (forgot.length) throw new Error(`見るべき物のリスト（shared/watchList.ts）にあるのに、材料の道具が読んでいない：${forgot.join("・")}`);
  const got = new Set(Object.entries(read).filter(([, v]) => v).map(([k]) => k));
  const data = dataOf(date, today0, got, failed, p, out);

  // いちばん早く取った時刻で確かめる（取った時にはまだ終わっていなかった日を、終わった日として数えない）
  const facts = p.factsOf({ station: STATION, date, days: dayRows, hours: [...before.rows, ...today.rows], fetchedAt: Math.min(...taken), normals, history, ten: ten?.rows ?? null, times, threeHourly: forecast?.threeHourly ?? null });
  const peak = (xs, f) => (xs.some((v) => v == null) ? null : f(...xs));
  const h = today.values;
  return {
    v: 1,
    station: STATION,
    name: station.name,
    date,
    weekday: WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()],
    madeAt: jstOf(now),
    units: { temp: "℃", rain: "mm（その時刻までの1時間）", sun: "時間（同）", radiation: "W/㎡（同、MJ/㎡ から換算）", wind: "m/s", pressure: "hPa（海面）", humidity: "%", dew: "℃", vapor: "hPa", cloud: "%" },
    day,
    // 予報の最高は 9〜18 時・最低は 0〜9 時の値なので、同じ時間帯の観測も並べる（毎正時の値の中の極値。本当の極値とは少し違う）
    sameSpan: { max9to18: peak(h.temp.slice(8, 18), Math.max), min0to9: peak([before.values.temp[23], ...h.temp.slice(0, 9)], Math.min) },
    hours: h,
    prevHours: before.values,
    days,
    forecast,
    facts,
    records,
    models,
    after,
    nextForecast,
    ten: ten?.peaks ?? null,
    times,
    neighbors,
    neighborDiffs,
    upper,
    upperDiffs,
    aloft,
    sea,
    warnings,
    outlook,
    typhoons,
    issues,
    pictures,
    radar,
    rain,
    data,
    missing,
    sources,
    // 気象庁の原本の文と細かい表：役に見せる 1 枚（sheetOf）だけに使う。書き出す JSON には入れない
    raw: { overviews, ten: ten?.rows ?? null },
  };
}

const at = (v, digits) => (v == null ? "欠" : digits == null ? String(v) : v.toFixed(digits));
const mdOf = (d) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
const rainText = (v, mark) => ({ none: "--", trace: "0.0", unknown: "欠" })[mark] ?? v.toFixed(1);
const pick = (...keys) => (c) => Object.fromEntries(keys.filter((k) => c[k] !== undefined).map((k) => [k, c[k]]));
/** .txt に出す事実の欄（全部は JSON にある）。途中の計算の数まで出すと、検査の「数の照らし」が何でも通すようになる。 */
/** 続きの日数。most は上限（欠けのあるときだけ n と違う）なので、同じなら出さない。 */
const runOf = (c) => (c.most === c.n ? { n: c.n } : { n: c.n, most: c.most });
const BRIEF = {
  rainShapeOf: pick("state", "total", "wet", "runs"),
  skyFlowOf: pick("形", "並び"),
  sameSeasonOf: pick("順位", "上位"),
  rainRangeOf: pick("位置", "順位", "上位"),
  seasonSpreadOf: pick("位置", "順位", "上位"),
  seasonFirstOf: pick("言えること"),
  monthDaysOf: pick("言えること"),
  monthDryRunOf: pick("言えること"),
  northDryOf: pick("言えること"),
  nightFallOf: pick("言えること"),
  hourDiffOf: pick("言えること"),
  rainMarksOf: pick("言えること"),
  sunMarksOf: pick("言えること"),
  windRunsOf: pick("言えること"),
  edgeTimeOf: pick("言えること"),
  "run.": runOf,
  "streak.": (c) => ({ ...runOf(c), edge: c.edge }),
  "period.": pick("v", "t", "same", "unknownDays"),
  shareOf: pick("n", "expected", "unknownDays"),
  "standing.rank": pick("n", "high", "low", "same", "上位"),
  flowStateOf: (c) => c.state,
  usualOf: (c) => ({ word: c.word, step: c.step, 中心: c.scale.mid, ふつうの幅: c.scale.usual }),
  seasonTempClaimOf: pick("normal", "gap", "step", "like", "pick"),
  "series.features": pick("events", "hitH", "longest", "peak", "peakAt", "total", "maxRise", "maxRiseStart", "maxRiseEnd"),
  "temp.change": pick("maxRise", "maxRiseStart", "maxRiseEnd", "maxFall", "maxFallStart", "maxFallEnd"),
};
const briefOf = (x) => (Object.entries(BRIEF).find(([k]) => x.type.startsWith(k))?.[1] ?? ((c) => c))(x.claim);
/** 書く役と検査（scripts/lookback-check-lib.mjs）が読む .txt。chart は、人が天気図を読んで書いた行（残っていれば）。 */
export function textOf(m, chart = "") {
  const h = m.hours;
  const b = m.prevHours;
  const d = m.day;
  const y = m.days.find((x) => x.date === addDays(m.date, -1));
  const f = m.forecast;
  const line = (xs, sep = " ") => xs.join(sep);
  const three = f?.threeHourly;
  const by = (name, xs) => `${name} ${line(xs.map((x) => `${x.hour}時:${x.v}`))}`;
  const dayText = (x) => `最高${at(x.max, 1)} 最低${at(x.min, 1)} 雨${rainText(x.rain, x.rainMark)} 日照${at(x.sun, 1)}`;
  const counts = [...h.weather.reduce((a, w) => a.set(w ?? "欠", (a.get(w ?? "欠") ?? 0) + 1), new Map())];
  const L = [
    `# ${+m.date.slice(0, 4)}年${+m.date.slice(5, 7)}月${+m.date.slice(8)}日（${m.weekday}） ${m.name}`,
    f
      ? `予報(前日17時,気象庁)：天気「${at(f.weather)}」風「${at(f.wind)}」最低(0〜9時)${at(f.min)} 最高(9〜18時)${at(f.max)} 降水確率(6時間ごと,その時刻から) ${line(f.pop.map((x) => `${x.hour}時:${x.v}`))}`
      : "予報(前日17時,気象庁)：取れていない",
    ...(three ? [`3h予報(天気・風は『その時刻からの3時間』,気温はその時刻,風速は階級)：${line([by("天気", three.weather), by("風向", three.windDir), by("風速の階級", three.windClass), by("気温", three.temp)], " ／ ")}`] : []),
    `実際：${dayText(d)} 最大風${at(d.windMaxDir)}${at(d.windMax, 1)} 最大瞬間${at(d.gustDir)}${at(d.gust, 1)} 昼の概況「${at(d.dayWeather)}」夜「${at(d.nightWeather)}」 前日24時の気圧${at(m.prevHours.pressure[23], 1)}`,
    `予報と同じ時間帯の実際（毎正時の値の中で）：9〜18時の最高${at(m.sameSpan.max9to18, 1)} 0〜9時の最低${at(m.sameSpan.min0to9, 1)}`,
    y ? `前日：${dayText(y)}「${at(y.dayWeather)}」夜「${at(y.nightWeather)}」` : "前日：欠",
    "時 天気 気温 雨mm 日照h 日射W/㎡ 風向 風速 気圧 湿度 露点 水蒸気圧hPa（雨・日照・日射はその時刻までの1時間。雨の 0.0 は 0.5mm 未満の雨、-- は降っていない。夜の日照・日射は -）",
    ...h.hour.map((n, i) => {
      const night = (v, digits) => (v == null ? (h.marks.some((x) => x.hour === n && (x.key === "sun" || x.key === "radiation")) ? "欠" : "-") : v.toFixed(digits));
      return line([n, at(h.weather[i]), at(h.temp[i], 1), rainText(h.rain[i], h.rainMark[i]), night(h.sun[i], 1), night(h.radiation[i], 0), at(h.direction[i]), at(h.wind[i], 1), at(h.pressure[i], 1), at(h.humidity[i]), at(h.dew[i], 1), at(h.vapor[i], 1)]);
    }),
    `天気の回数（1時間ごと、全部で24回）：${line(counts.map(([w, n]) => `${w}${n}回`))}`,
    "前の日の毎時（1〜24時。前の日と比べて書くときは、同じ時刻の値をここで確かめる）",
    ...[["天気", b.weather.map((v) => at(v))], ["気温", b.temp.map((v) => at(v, 1))], ["雨mm", b.rain.map((v, i) => rainText(v, b.rainMark[i]))], ["風向", b.direction.map((v) => at(v))], ["風速", b.wind.map((v) => at(v, 1))], ["気圧", b.pressure.map((v) => at(v, 1))], ["湿度", b.humidity.map((v) => at(v))], ["露点", b.dew.map((v) => at(v, 1))]].map(([name, xs]) => `- ${name}：${line(xs)}`),
    `日ごと（日 最高/最低/雨/日照、その日まで）：${line(m.days.map((x) => `${mdOf(x.date)}:${at(x.max, 1)}/${at(x.min, 1)}/${rainText(x.rain, x.rainMark)}/${at(x.sun, 1)}`))}`,
    recordsText(m.records),
    "アプリの型が出した事実（WPE の型と言葉。値はその日までの観測。lower＝少なくとも・upper＝多くても。言葉の「今日」はこの日のこと。ok でない物は、分からないので言わない）",
    ...m.facts.map((x) => {
      const head = `- ${x.of}（${x.type}${x.from ? `、${mdOf(x.from)}から` : ""}）：`;
      if (!x.ok) return `${head}分からない（${x.why}）`;
      const side = [x.lower && `lower ${x.lower.join(",")}`, x.upper && `upper ${x.upper.join(",")}`, x.unknown && `分からない物 ${JSON.stringify(x.unknown)}`].filter(Boolean);
      return `${head}${x.said ? `言葉：${x.said.join("。")} ／ ` : ""}${JSON.stringify(briefOf(x))}${side.length ? `（${side.join("・")}）` : ""}`;
    }),
    "前の日の計算（モデル4つ、各時刻の24時間前の回。モデルの値で、観測でも気象庁の発表でもない）",
    ...[["temp", "気温℃"], ["rain", "雨mm"], ["cloud", "雲量%"], ["radiation", "日射W/㎡"]].flatMap(([k, name]) => Object.entries(m.models).map(([model, v]) => `${name} ${model} 1〜24時: ${v?.[k] ? `[${v[k].map((n) => at(n)).join(", ")}]` : "取れていない"}`)),
    ...(chart ? [chart] : []),
    ...aroundText(m, chart),
    `あとから足す一行（end）のための値。本文には使わない：次の日（${mdOf(addDays(m.date, 1))}） ${m.after ? `${dayText(m.after)} 昼の概況「${at(m.after.dayWeather)}」` : "まだ無い"}`,
    `次の朝の予報（「これからへ」に引くためだけの物。本文には使わない）：${m.nextForecast ? `${m.nextForecast.issued}の発表「${m.nextForecast.text}」` : "無い"}`,
    `欠け：${m.missing.length ? m.missing.map((x) => `${x.what}（${x.why}）`).join("／") : "なし"}`,
    `出どころ：${m.sources.map((s) => `${s.what} ${s.fetchedAt.slice(0, 16)}取得`).join("／")}。${[...new Set(m.sources.map((s) => s.credit))].join("／")}`,
    "気象庁の用語：昼過ぎ＝12〜15時頃、夕方＝15〜18時頃、夜のはじめ頃＝18〜21時頃、夜遅く＝21〜24時頃。",
  ];
  return `${L.join("\n")}\n`;
}

/** 前の .txt から、人か AI が書いた行（天気図・雨雲の絵を見て書いた物、概況と10分ごとの値の書き写し）だけを取り出す。 */
export const chartOf = (text) => (text.match(/^(?:天気図|雨雲|雲の画像|天気概況|10分ごと|見た)（[^\n]*/gm) ?? []).join("\n");

export async function main(args, { env = process.env, log = console.log, ...rest } = {}) {
  const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : "");
  const [date] = args;
  const out = opt("--out");
  if (!date || date.startsWith("--") || !out || out.startsWith("--")) throw new Error("使い方：npm run lookback:material -- <日付> --out <置き場> [--cache <所>] [--look <所>] [--again]");
  const base = join(out, date.slice(0, 4), date.slice(5, 7), date);
  const had = existsSync(`${base}.txt`) ? readFileSync(`${base}.txt`, "utf8") : "";
  if (had && !args.includes("--again")) throw new Error(`${date} の材料はもうある（作り直すときは --again）`);
  const prev = existsSync(`${base}.json`) ? JSON.parse(readFileSync(`${base}.json`, "utf8")) : null;
  const look = safeOut(opt("--look") || join(tmpdir(), "lookback-look", date));
  const { raw, ...m } = await materialOf(date, { appUrl: env.WN_APP_URL ?? "", cacheDir: opt("--cache"), lookDir: look, prev, ...rest });
  const kept = chartOf(had);
  const wrong = [...wrongCopies(kept, raw), ...checkRadar(kept, m.radar).wrong];
  if (wrong.length) throw new Error(`人か AI が書いた行が、取った物と合わない（材料は前のまま）：\n  ${wrong.join("\n  ")}`);
  mkdirSync(dirname(base), { recursive: true });
  // 記事は、材料の置き場の隣（articles/<年>/<月>/<日付>.json）。書いたあとに材料が変わったら、検査が読み直しを知らせる
  const article = join(out, "..", "articles", date.slice(0, 4), date.slice(5, 7), `${date}.json`);
  const changed = changedOf(prev, m, existsSync(article) ? readFileSync(article, "utf8") : null);
  writeFileSync(`${base}.json`, `${JSON.stringify(changed ? { ...m, changed } : m, null, 1)}\n`);
  writeFileSync(`${base}.txt`, textOf(m, kept));
  log(`${date}：書いた。欠け ${m.missing.length}${m.missing.map((x) => `\n  ${x.what}：${x.why}`).join("")}`);
  if (changed) log(`記事はもう書いてある。前の材料と変わった物：${changed.what.join("・")}。記事を読み直す`);
  mkdirSync(look, { recursive: true });
  writeFileSync(join(look, "miru.md"), sheetOf(m, raw));
  log(`見る物：${look}（miru.md と絵）。絵を見たら、.txt に「天気図（09時）：…」「雨雲（12時）：…」「雲の画像（12時）：…」の行を足す`);
  return m;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
