// 倉庫の棚：調べや記事で何度も読む過去のデータを、取り直さずに済むように置く所（docs/archive.md 5章、2026-12-25 渡辺さん）。
// 毎晩の原本の控え（リリース archive-YYYY-MM、Worker が置く）とは別の、リリース `shelf-<棚>` に月ごとの tar で置く（`model-days` と `ensemble-spread` は1日ごと。`sea-temp` は、1つの tar に始まりからの全部）。
//
//   npm run shelf -- list                                                          何が何か月分あるか
//   npm run shelf -- csv obs-hourly --from 2021-11-01 --to 2026-11-30 --out /tmp/h.csv    表にする（観測の棚）
//   npm run shelf -- get model-prev --from 2024-02-01 --to 2024-02-29 --out /tmp/m         取ったままの形で取り出す
//   npm run shelf -- fill obs-hourly --from 2021-11 --to 2026-11                   取って置く（倉庫の Actions の中でだけ動く）
//
// 置く側の守り：書く先は `shelf-` で始まるリリースだけ。もうある月は取りに行かない。間をあけて1つずつ取り、だめなら止まる。
// 置いた物は消さない・上書きしない。送る途中で切れて中身の無い物だけは、名前を空けて置き直す（取り直すときは --again で `_r2` を足す。読むときは新しい方）。
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { filesOfTar, githubSource, safeOut } from "./archive.mjs";
import { DOCS } from "./shelf-docs.mjs";

/** アプリの部品（TypeScript）を1つに束ねて読む。入口は、倉庫の棚の物か、渡したファイル。 */
const parts = new Map();
export const load = (entry = new URL("shelf-parts.mjs", import.meta.url)) => {
  const path = fileURLToPath(entry);
  if (!parts.has(path)) parts.set(path, (async () => {
    const { rolldown } = await import("rolldown");
    const b = await rolldown({ input: path, platform: "node", logLevel: "silent" });
    const { output } = await b.generate({ format: "esm" });
    await b.close();
    return import(`data:text/javascript;base64,${Buffer.from(output[0].code).toString("base64")}`);
  })());
  return parts.get(path);
};

const STATION = "47893";
const pad = (n) => String(n).padStart(2, "0");
const daysIn = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
const JMA = { terms: "公共データ利用規約（第1.0版） https://www.jma.go.jp/jma/kishou/info/coment.html", credit: "出典：気象庁ホームページ（過去の気象データ）。加工したら、加工したことも書く" };
const text = (s) => s.replace(/<[^>]*>|&nbsp;/g, "").trim();

/** 10分ごとの表の列（気象台の頁）。 */
const TEN = ["pressureLocal", "pressure", "rain", "temp", "humidity", "wind", "direction", "gust", "gustDirection", "sunMin"];
const TEN_HEAD = ["時分", "気圧(hPa)", "降水量(mm)", "気温(℃)", "相対湿度(％)", "風向・風速(m/s)", "日照時間(分)", "現地", "海面", "平均", "風向", "最大瞬間", "風向"];
export function tenMinutes(html, { numericCell }) {
  const rows = [...html.slice(html.indexOf("data2_s")).matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => text(c[1])));
  if (rows.slice(0, 2).flat().join() !== TEN_HEAD.join()) throw new Error("10分ごとの表の見出しが変わった");
  return rows.filter((r) => /^\d\d:\d\d$/.test(r[0]) && r.length === 11).map((r) => {
    const row = { time: r[0], raw: {} };
    TEN.forEach((k, i) => {
      row.raw[k] = r[i + 1];
      // 日照の空欄は夜（値なし）。numericCell の欄の名前（rain・sun）で「--」を 0 と読む。
      row[k] = /irection/.test(k) ? r[i + 1] || null : numericCell(r[i + 1], k === "sunMin" ? "sun" : k).value;
    });
    return row;
  });
}

const DAILY = ["temp", "max", "min", "rain", "rainHour", "humidity", "humidityMin", "wind", "windMax", "gust", "sun", "pressure", "snow", "snowDepth", "dayWeather", "nightWeather"];
const HOURLY = ["weather", "temp", "dew", "humidity", "rain", "wind", "direction", "sun", "radiation", "pressure", "visibility"];
export const MODEL_FIELDS = ["temperature_2m", "relative_humidity_2m", "precipitation", "cloud_cover", "shortwave_radiation", "wind_speed_10m", "wind_direction_10m", "pressure_msl", "weather_code"];
const MODEL_DAYS = [1, 2, 3];

/** 表の1行。marks は、ただの数でないマス（--・×・) など）の元の字。 */
const cellsOf = (r, date, columns) => [
  date,
  ...columns.map((c) => r[c] ?? ""),
  Object.entries(r.raw).filter(([k, v]) => columns.includes(k) && v !== "" && !/^-?\d+(\.\d+)?$/.test(v) && !/eather|irection/.test(k)).map(([k, v]) => `${k}=${v}`).join(";"),
];
const observed = (kind, first, read, count, urlOf, columns) => ({
  ...JMA,
  first,
  pages: (month, p) =>
    Array.from({ length: daysIn(month) }, (_, i) => {
      const date = `${month}-${pad(i + 1)}`;
      return { key: `${kind}/${STATION}/${month}/${date}.html.gz`, date, url: urlOf(p, month, i + 1) };
    }),
  /** その日の頁で、全部の行がそろっているか。 */
  check(body, { date }, p) {
    const [y, m, d] = date.split("-").map(Number);
    if (!body.includes(`${y}年${m}月${d}日`)) throw new Error(`${date} の頁ではない`);
    const n = read(body, p).length;
    if (n !== count) throw new Error(`${date} の行が ${n}（${count} のはず）`);
  },
  columns: ["date", "time", ...columns, "marks"],
  rows: (body, date, p) =>
    read(body, p).map((r) => {
      const [day, ...rest] = cellsOf(r, date, columns);
      return [day, r.time ?? String(r.n), ...rest];
    }),
});
/** 途中で切れた PDF を置かない（終わりの印まであるか）。 */
const wholePdf = (body, { date }) => {
  if (body.subarray(0, 5).toString() !== "%PDF-" || !body.subarray(-1024).includes("%%EOF")) throw new Error(`${date} の PDF がそろっていない`);
};
const station = (p) => p.stations.find((s) => s.blockNo === STATION);
const nextDay = (d, n = 1) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** モデルの、1〜3日前の計算（Open-Meteo Previous Runs）。model-prev（月ごと）と model-days（1日ごと）で、頼む欄を同じにする。 */
const modelPages = (shelf, unit, from, to, p) =>
  p.FORECAST_MODELS.map((model) => ({
    key: `${shelf}/${STATION}/${unit}/${model}.json.gz`,
    date: unit,
    url: `https://previous-runs-api.open-meteo.com/v1/forecast?${new URLSearchParams({
      ...p.coords(station(p)),
      timezone: "Asia/Tokyo",
      start_date: from,
      end_date: to,
      models: model,
      hourly: MODEL_FIELDS.flatMap((f) => MODEL_DAYS.map((d) => `${f}_previous_day${d}`)).join(","),
    })}`,
  }));
/** アンサンブルの平均と広がり（標準偏差）の、受け取れる最後の計算と1〜7日前の計算（Open-Meteo Ensemble Mean）。1本ずつの値は、アプリの控え `ensemble` にある。 */
export const SPREAD_MODELS = ["ecmwf_ifs025_ensemble_mean", "ncep_gefs025_ensemble_mean", "dwd_icon_eps_ensemble_mean_seamless"];
export const SPREAD_FIELDS = ["temperature_2m", "precipitation", "cloud_cover", "pressure_msl", "wind_speed_10m"];
const SPREAD_HOURLY = SPREAD_FIELDS.flatMap((f) => [f, `${f}_spread`]).flatMap((f) => [f, ...[1, 2, 3, 4, 5, 6, 7].map((d) => `${f}_previous_day${d}`)]);
const METEO = { terms: "無料の API は非営利だけ。1日1万回・1時間5,000回・1分600回まで。CC BY 4.0 https://open-meteo.com/en/terms", credit: "出典：Open-Meteo.com（CC BY 4.0、モデルの値）" };
/** 目録に残す：値が1つも無い欄（モデルが出していない物と、取れなかった物を、あとで見分けるため）。 */
const emptyFields = (body) => Object.entries(JSON.parse(body).hourly).filter(([k, v]) => k !== "time" && !v.some((x) => typeof x === "number")).map(([k]) => k);

/** 高知の沖の海域（気象庁「日本沿岸域の海面水温情報」の番号）。 */
export const SEA_AREAS = { 515: "高知県東部沿岸", 516: "土佐湾", 517: "高知県西部沿岸" };
const SEA_ROW = /^(\d{4}),(\d\d),(\d\d),(\d{3}),([PR]),\s*(-?\d+(?:\.\d+)?)\s*$/;
/** 海面水温の行（日付・海域の番号・水温・印）。平年値の表には、この形の行が無い。-9999 は欠測で、空にする。 */
export const seaRows = (body) => body.split("\n").map((l) => SEA_ROW.exec(l)).filter(Boolean).map((m) => [`${m[1]}-${m[2]}-${m[3]}`, m[4], +m[6] <= -999 ? "" : +m[6], m[5]]);

/** 高知の潮位の行（1日1行、固定幅）。毎時潮位は3字×24と年の下2桁、毎時潮位偏差は4字×24と年の4桁。空白は欠測。 */
const tideRows = (body) =>
  body.split("\n").filter((l) => l.trim()).flatMap((l) => {
    const dep = /^.{96}\d{4}[ \d]{4}[A-Z]/.test(l);
    const [w, y] = dep ? [4, 4] : [3, 2];
    const at = w * 24;
    const year = dep ? +l.slice(at, at + 4) : +l.slice(at, at + 2) + (+l.slice(at, at + 2) >= 97 ? 1900 : 2000);
    const date = `${year}-${pad(+l.slice(at + y, at + y + 2))}-${pad(+l.slice(at + y + 2, at + y + 4))}`;
    return Array.from({ length: 24 }, (_, h) => l.slice(h * w, (h + 1) * w).trim()).map((v, h) => [date, h, dep ? "departure" : "level", v === "" ? "" : +v]);
  });
const WAVE_ROW = /^J,\s*(\d+),(00|12),\s*(-?\d+),\s*(-?[\d.]+),\s*(-?\d+)\s*$/;
/** 土佐湾（J）の波の行。元の時刻は世界時の0時と12時＝日本時間の9時と21時（日は変わらない）。-9 は値なしで、空にする。 */
const waveRows = (body, month) =>
  body.split("\n").map((l) => WAVE_ROW.exec(l)).filter(Boolean).map((m) => [`${month}-${pad(+m[1])}`, +m[2] + 9, ...[m[3], m[4], m[5]].map((v) => (+v < 0 ? "" : +v))]);

const POLLEN_ROW = /^39201,(\d{4}-\d\d-\d\d)T(\d\d):00:00\+09:00,(-?\d+)$/;
/** 花粉の行（日付・時・個数）。-9999 は欠測で、0（飛んでいない）と混ぜないように空にする。 */
const pollenRows = (body) => body.trim().split(/\r?\n/).slice(1).map((l) => POLLEN_ROW.exec(l)).filter(Boolean).map((m) => [m[1], +m[2], +m[3] === -9999 ? "" : +m[3]]);
/** 花粉の飛ぶ時期に、出どころが値を持つ月。2022〜2024年は案内にある範囲だけ（2026-12-27 に取れるのを確かめた）。 */
const pollenMonth = (month) => {
  const [y, m] = month.split("-").map(Number);
  if (y === 2022) return m >= 2 && m <= 7;
  if (y === 2023) return (m >= 2 && m <= 7) || m === 10 || m === 11;
  return y === 2024 ? m <= 7 : m <= 8;
};
const POLLEN = {
  terms: "無料。インターネットを通じた成果物の公開と、営利・商用は、先に問い合わせる。過度なアクセスは制限されることがある https://wxtech.weathernews.com/products/data/services/opendata-pollen/",
  credit: "出典：ウェザーニューズのポールンロボで観測されたデータ（案内の原文は「ウェザーニュースのポールンロボ」）。加工したら、加工したことも書く",
  about: "高知市（39201）の1時間ごとの花粉飛散数。単位は個/cm²。市区町村ごとの解析値で、1台の実測ではない。-9999 は欠測で、0 ではない。環境省の自動観測（個/m³、2021年で終了）とは測り方も単位も違い、1本につなげない",
  gap: 10_000,
  sparse: true,
  /** まだ始まっていない日・月には、出どころが 404 でこう答える（2026-12-27 に見た形そのまま）。ほかの 404（頁が動いた、など）では止まる。 */
  notYet(said) {
    try {
      const { errors } = JSON.parse(said);
      return errors.length === 1 && errors[0].message === "data does not exist";
    } catch {
      return false;
    }
  },
  check(body, { date, days }) {
    const rows = pollenRows(body);
    if (!/^citycode,date,pollen\r?\n/.test(body) || rows.length !== days * 24 || body.trim().split("\n").length !== rows.length + 1) throw new Error(`${date} の花粉の行が ${rows.length}（${days * 24} のはず）`);
    if (rows.some((r, i) => r[0] !== nextDay(date.length === 7 ? `${date}-01` : date, Math.floor(i / 24)) || r[1] !== i % 24)) throw new Error(`${date} の花粉の時刻が続いていない`);
    if (rows.some((r) => r[2] < 0)) throw new Error(`${date} の花粉に、-9999 でないマイナスの値がある`);
  },
  columns: ["date", "time", "pollen"],
  rows: pollenRows,
};
const pollenPage = (shelf, unit, from, to, days) => ({ key: `${shelf}/39201/${unit}/${unit}.csv.gz`, date: unit, days, url: `https://wxtech.weathernews.com/opendata/v1/pollen?citycode=39201&start=${from.replaceAll("-", "")}&end=${to.replaceAll("-", "")}` });

/** 1日ごとの棚：その日と次の日の、48時間分か。 */
const twoDays = (body, { date }) => {
  const h = JSON.parse(body).hourly;
  if (h?.time?.length !== 48 || h.time[0] !== `${date}T00:00`) throw new Error(`${date} の時刻が ${h?.time?.length}（48 のはず）`);
};

export const SHELVES = {
  "sea-temp": {
    name: "高知の沖の海面水温（日ごと。高知県東部沿岸・土佐湾・高知県西部沿岸の海域の平均と、平年値）",
    terms: JMA.terms,
    credit: "出典：気象庁ホームページ（日本沿岸域の海面水温情報）。加工したら、加工したことも書く",
    first: "1982-01",
    /** 出どころのファイルに始まりからの全部が入っているので、月に1回、丸ごと置く（読むのはいちばん新しい tar だけ）。 */
    whole: true,
    pages: (month) =>
      Object.keys(SEA_AREAS).flatMap((area) =>
        [`area${area}.txt`, `area${area}-stat.txt`].map((f) => ({ key: `sea-temp/${month}/${f}.gz`, date: month, area, stat: f.includes("stat"), url: `https://www.data.jma.go.jp/kaiyou/data/db/kaikyo/series/engan/txt/${f}` })),
      ),
    check(body, { date, area, stat }) {
      if (stat) {
        const n = body.split("\n").filter((l) => l.startsWith("0000,") && l.split(",")[3] === area).length;
        if (n !== 366) throw new Error(`海域 ${area} の平年値の行が ${n}（366 のはず）`);
        return;
      }
      const rows = seaRows(body);
      const last = rows.at(-1)?.[0];
      if (rows[0]?.[0] !== "1982-01-01" || rows.some((r) => r[1] !== area)) throw new Error(`海域 ${area} の、始まりからの表ではない`);
      if (last < `${date}-${daysIn(date)}`) throw new Error(`海域 ${area} の値が ${last} まで（${date} の終わりまであるはず）`);
      if (rows.some((r, i) => i > 0 && r[0] !== nextDay(rows[i - 1][0]))) throw new Error(`海域 ${area} の日付が続いていない`);
    },
    columns: ["date", "area", "temp", "flag"],
    rows: seaRows,
  },
  "tide-kochi": {
    name: "高知の潮位（浦戸の検潮所。1時間ごとの潮位・満潮と干潮・予測からの差、確定値）",
    terms: JMA.terms,
    credit: "出典：気象庁ホームページ（潮汐観測資料）。加工したら、加工したことも書く",
    first: "1997-04",
    /** 確定値が出るのは翌月の20日ごろ。 */
    settle: 25,
    pages: (month) => {
      const ym = month.replace("-", "");
      return ["hry", "dep"].map((k) => ({ key: `tide-kochi/${month}/${k}${ym}KC.txt.gz`, date: month, url: `https://www.data.jma.go.jp/kaiyou/data/db/tide/genbo/${month.slice(0, 4)}/${ym}/${k}${ym}KC.txt` }));
    },
    check(body, { date }) {
      const days = [...new Set(tideRows(body).map((r) => r[0]))];
      if (days.length !== daysIn(date) || days.some((d, i) => d !== `${date}-${pad(i + 1)}`) || !/KC/.test(body)) throw new Error(`${date} の潮位の日がそろっていない`);
    },
    columns: ["date", "time", "item", "cm"],
    rows: tideRows,
  },
  "wave-tosa": {
    name: "土佐湾の波（周期・高さ・向き、1日2回。気象庁の沿岸波浪図からの推算値で、観測ではない）",
    terms: JMA.terms,
    credit: "出典：気象庁ホームページ（沿岸代表点の波浪推算値）。加工したら、加工したことも書く",
    first: "2006-01",
    pages: (month) => [{ key: `wave-tosa/${month}/${month}.csv.gz`, date: month, url: `https://www.data.jma.go.jp/kaiyou/data/db/wave/chart/wavepoint/txt/${month.slice(0, 4)}/gmdf${month.slice(2).replace("-", "")}.csv` }],
    /** 出どころは全国の代表点が入った Shift_JIS の表。字の符号だけを UTF-8 に替えて、丸ごと置く。 */
    take: (body) => new TextDecoder("shift_jis").decode(body),
    check(body, { date }) {
      const n = waveRows(body, date).length;
      if (n !== daysIn(date) * 2) throw new Error(`${date} の土佐湾の行が ${n}（${daysIn(date) * 2} のはず）`);
    },
    columns: ["date", "time", "period", "height", "direction"],
    rows: waveRows,
  },
  pollen: {
    name: "高知市の花粉の飛散数（1時間ごと、個/cm²。ポールンロボの、市区町村ごとの解析値。月ごと、飛ぶ時期だけ）",
    ...POLLEN,
    first: "2022-02",
    pages: (month) => (pollenMonth(month) ? [pollenPage("pollen", month, `${month}-01`, `${month}-${daysIn(month)}`, daysIn(month))] : []),
  },
  "pollen-days": {
    name: "高知市の花粉の飛散数の、1日ごとの分（月の棚 pollen がそろうまでの、新しい日）",
    ...POLLEN,
    first: "2026-12-27",
    daily: true,
    /** 新しい日から順に、この日数だけ見る。その年の分がまだ1つも無いうちは、値の無い日に当たったらそこで終わる（シーズンが始まるまで、1日1回の要求で済む）。始まったあとは、値の無い日があっても、その先の日を見る。 */
    recent: 7,
    pages: (day) => (day.slice(5) >= "01-10" && day.slice(5) <= "08-15" ? [pollenPage("pollen-days", day, day, day, 1)] : []),
    /** 1日が全部欠測か。始まる前なら置かない。始まったあとなら、ほかのそろわない日と同じに待ち、過ぎたら欠けの記録として置く。 */
    blank: (body) => pollenRows(body).every((r) => r[2] === ""),
    /** 24時間の全部に値があるか。欠けがあれば、遅れて入るかもしれないので待つ。 */
    ready: (body) => pollenRows(body).every((r) => r[2] !== ""),
    /** 欠けたまま置いた時刻（目録に残す）。 */
    empty: (body) => pollenRows(body).filter((r) => r[2] === "").map((r) => `${pad(r[1])}時`),
  },
  "obs-daily": {
    name: "高知の日ごとの観測（気温・雨・湿度・風・日照・気圧・雪・昼と夜の天気概況）",
    ...JMA,
    first: "1977-01",
    pages: (month, p) => [{ key: `obs-daily/${STATION}/${month}/${month}.html.gz`, date: month, url: p.tableUrl(station(p), +month.slice(0, 4), +month.slice(5)) }],
    check(body, { date }, p) {
      const [y, m] = date.split("-").map(Number);
      if (!body.includes(`${y}年${m}月（日ごとの値）`)) throw new Error(`${date} の頁ではない`);
      const n = p.parseTable(body).length;
      if (n !== daysIn(date)) throw new Error(`${date} の行が ${n}（${daysIn(date)} のはず）`);
    },
    columns: ["date", ...DAILY, "marks"],
    rows: (body, month, p) => p.parseTable(body).map((r) => cellsOf(r, `${month}-${pad(r.n)}`, DAILY)),
  },
  "obs-hourly": {
    name: "高知の1時間ごとの観測（天気・気温・露点・湿度・雨・風・日照・日射・気圧・視程）",
    ...observed("obs-hourly", "2016-01", (html, p) => p.parseTable(html, true), 24, (p, month, d) => p.tableUrl(station(p), +month.slice(0, 4), +month.slice(5), d), HOURLY),
  },
  "obs-10min": {
    name: "高知の10分ごとの観測（雨・気温・湿度・風・日照・気圧）",
    ...observed("obs-10min", "2021-11", tenMinutes, 144, (p, month, d) => p.tableUrl(station(p), +month.slice(0, 4), +month.slice(5), d).replace("/hourly_s1", "/10min_s1"), TEN),
  },
  charts: {
    name: "気象庁「日々の天気図」（毎日9時の天気図とその日の概況、月ごとの PDF）",
    terms: JMA.terms,
    credit: "出典：気象庁ホームページ（日々の天気図）。加工したら、加工したことも書く",
    first: "2021-11",
    binary: true,
    pages: (month) => [{ key: `charts/${month}/${month}.pdf`, date: month, url: `https://www.data.jma.go.jp/yoho/data/hibiten/${month.slice(0, 4)}/${month.replace("-", "")}.pdf` }],
    check: wholePdf,
  },
  "kochi-geppo": {
    name: "高知地方気象台「高知県の気象」（月報。毎日の気象概況と、月・旬の天候のまとめ、月ごとの PDF）",
    terms: JMA.terms,
    credit: "出典：高知地方気象台ホームページ（高知県の気象）。加工したら、加工したことも書く",
    first: "2022-04",
    binary: true,
    pages: (month) => [{ key: `kochi-geppo/${month}/${month}.pdf`, date: month, url: `https://www.data.jma.go.jp/kochi/kochinokishou/${month.replace("-", "")}.pdf` }],
    check: wholePdf,
  },
  "yohoshi-shiryo": {
    name: "予報の考え方を学ぶ資料（気象庁の教科書・研修の教材、高知地方気象台の年報と、高知で起きた現象の資料）",
    terms: `${JMA.terms}。教科書の中の、ほかの著作物から引いた図は、元の著者のもの`,
    credit: "出典：気象庁ホームページ・高知地方気象台ホームページ（資料の名前は目録の title）。加工したら、加工したことも書く",
    first: "1970-08",
    binary: true,
    /** 月ごとにそろう物ではない（資料の無い月は、置かないし、無いとも言わない）。 */
    sparse: true,
    pages: (month) => DOCS.filter((d) => d.month === month).map((d) => ({ key: `yohoshi-shiryo/${month}/${new URL(d.url).pathname.split("/").slice(-2).join("_")}`, date: month, url: d.url, title: d.title, group: d.group })),
    check(body, page) {
      if (page.url.endsWith(".pdf")) return wholePdf(body, { date: page.title });
      if (!/<\/html>\s*$/i.test(body.subarray(-200).toString())) throw new Error(`${page.title} の頁がそろっていない`);
    },
  },
  "forecast-past": {
    name: "気象庁の過去の予報（高知県。天気と風の言葉・最高と最低・降水確率・週間予報。公開の記録 shiromatz から）",
    terms: "CC BY-SA 4.0 https://github.com/shiromatz/Japan-Meteorological-Agency-Weather-Forecast",
    credit: "出典：気象庁の予報（shiromatz の記録、CC BY-SA 4.0）。加工したら、加工したことも書く",
    first: "2021-11",
    pages: (month, p) => [{ key: `forecast-past/390000/${month}/${month}.csv.gz`, date: month, url: `https://raw.githubusercontent.com/${p.SHIROMATZ_REPO}/main/forecast/forecast_${month.replace("-", "")}.zip` }],
    /** 出どころは全国の zip。高知県の CSV だけを、字を変えずに置く。 */
    async take(zip, { date }, p) {
      const [csv] = (await p.unzip(new Uint8Array(zip).buffer, (n) => n.endsWith("_390000.csv"))).values();
      if (!csv) throw new Error(`${date} の zip に高知県の CSV が無い`);
      return csv;
    },
    check(body, { date }, p) {
      // 前の月の最後の発表が頭に入っていることがある（出どころの切り方）。その月の発表が1つも無いときだけ断る。
      if (!p.parseShiromatzCsv(body, "390000").some((i) => i.issuedAt.startsWith(date))) throw new Error(`${date} の発表が1つも無い`);
    },
    /** 目録に残す：府県天気予報の記録が1つも無い日（記録が取れていない日で、発表が無かったのではない）。 */
    empty(body, { date }, p) {
      const days = new Set(p.parseShiromatzCsv(body, "390000").filter((i) => i.kind === "VPFD51").map((i) => i.issuedAt.slice(0, 10)));
      return Array.from({ length: daysIn(date) }, (_, i) => `${date}-${pad(i + 1)}`).filter((d) => !days.has(d));
    },
  },
  "model-prev": {
    name: "モデル4つの、1〜3日前の計算（1時間ごと。モデルの値で、観測ではない）",
    ...METEO,
    first: "2024-02",
    pages: (month, p) => modelPages("model-prev", month, `${month}-01`, `${month}-${daysIn(month)}`, p),
    check(body, { date }) {
      const h = JSON.parse(body).hourly;
      const want = daysIn(date) * 24;
      if (h?.time?.length !== want) throw new Error(`${date} の時刻が ${h?.time?.length}（${want} のはず）`);
      if (!h.temperature_2m_previous_day1?.some((v) => typeof v === "number")) throw new Error(`${date} の気温が1つも無い`);
    },
    empty: emptyFields,
  },
  "model-days": {
    name: "モデル4つの、1〜3日前の計算の、1日ごとの分（月の棚 model-prev がそろうまでの、新しい日。モデルの値で、観測ではない）",
    ...METEO,
    first: "2026-11-30",
    /** 1日ごとの tar（名前は 2026-12-26.tar）。終わった日を、次の朝に置く。 */
    daily: true,
    // 24時の値は次の日の0時にあるので、2日分を頼む
    pages: (day, p) => modelPages("model-days", day, day, nextDay(day), p),
    check: twoDays,
    /** その日の1〜24時の気温（前の日の計算）がそろっているか。 */
    ready: (body) => JSON.parse(body).hourly.temperature_2m_previous_day1?.slice(1, 25).filter((v) => typeof v === "number").length === 24,
    empty: emptyFields,
  },
  "ensemble-spread": {
    name: "アンサンブルの平均と広がり（標準偏差）の、当日と1〜7日前の計算、1日ごと（ECMWF・GEFS・ICON。モデルの値で、観測ではない）",
    ...METEO,
    // 出どころに残るのは約3か月（2026-12-27 に頼めたのは 09-25 から）
    first: "2026-09-26",
    daily: true,
    // model-days と同じく、24時の値のために2日分を頼む
    pages: (day, p) =>
      SPREAD_MODELS.map((models) => ({
        key: `ensemble-spread/${STATION}/${day}/${models}.json.gz`,
        date: day,
        url: `https://ensemble-api.open-meteo.com/v1/ensemble?${new URLSearchParams({ ...p.coords(station(p)), timezone: "Asia/Tokyo", start_date: day, end_date: nextDay(day), models, hourly: SPREAD_HOURLY.join(",") })}`,
      })),
    check: twoDays,
    /** その日の1〜24時の気温の広がり（前の日の計算）がそろっているか。 */
    ready: (body) => JSON.parse(body).hourly.temperature_2m_spread_previous_day1?.slice(1, 25).filter((v) => typeof v === "number").length === 24,
    empty: emptyFields,
  },
};

// ---- 倉庫 ----
const UNIT = /^(\d{4}-\d\d(?:-\d\d)?)(?:_r(\d+))?\.tar$/;
/** その棚の tar の名前か（月ごとの棚に1日の名前、1日ごとの棚に月の名前を置かない）。 */
const isUnit = (shelf, name) => UNIT.exec(name)?.[1].length === (SHELVES[shelf].daily ? 10 : 7);
/** 棚の月ごと（1日ごとの棚は日ごと）の tar（取り直した物は新しい方だけ）。month は月か日。 */
export function newest(assets) {
  const by = new Map();
  for (const a of assets) {
    const m = UNIT.exec(a.name);
    if (!m) continue;
    const rev = +(m[2] ?? 1);
    if (rev > (by.get(m[1])?.rev ?? 0)) by.set(m[1], { ...a, month: m[1], rev });
  }
  return [...by.values()].sort((a, b) => (a.month < b.month ? -1 : 1));
}
export const tagOf = (shelf) => {
  if (!Object.hasOwn(SHELVES, shelf)) throw new Error(`棚は次から：${Object.keys(SHELVES).join(" ")}`);
  return `shelf-${shelf}`;
};
const gh = (args) =>
  new Promise((ok, no) => execFile("gh", args, { maxBuffer: 1 << 26 }, (e, out, err) => (e ? no(new Error(`倉庫に置けない：${String(err).trim().slice(0, 200)}`)) : ok(out))));
/** 置く側（gh release。--clobber を付けないので、同じ名前があれば断られる）。 */
export function shelfWriter(repo, call = gh) {
  return {
    create: (shelf) => call(["release", "create", tagOf(shelf), "--repo", repo, "--latest=false", "--title", `棚：${SHELVES[shelf].name}`, "--notes", `${SHELVES[shelf].credit}。決まり：${SHELVES[shelf].terms}。使い方は weather-note-cf の docs/archive.md。毎晩の控え（archive-YYYY-MM）とは別の物。`]),
    async upload(shelf, name, data) {
      if (!isUnit(shelf, name)) throw new Error(`置く名前がおかしい：${name}`);
      const dir = mkdtempSync(join(tmpdir(), "shelf-"));
      try {
        writeFileSync(join(dir, name), data);
        await call(["release", "upload", tagOf(shelf), join(dir, name), "--repo", repo]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    /** 送る途中で切れた物の名前を空ける（同じ名前で置き直せるように）。読める物は reader.halves に入らないので、消えない。 */
    discard: (half) => call(["api", "-X", "DELETE", `repos/${repo}/releases/assets/${half.id}`]),
  };
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** 1つ取る。混んでいる・落ちているときだけ、長めに待って2回までやり直す。断られた（4xx）ら、すぐ止まる。 */
export async function fetchPage(url, { get = fetch, wait = sleep, binary = false } = {}) {
  for (let n = 0; ; n++) {
    let why;
    let said = "";
    let status = 0;
    try {
      const r = await get(url, { headers: { "user-agent": "research" }, signal: AbortSignal.timeout(60_000) });
      if (r.ok) return binary ? Buffer.from(await r.arrayBuffer()) : await r.text();
      status = r.status;
      why = `HTTP ${status}`;
      if (r.status < 500) n = 2;
      if (r.status === 404) said = await r.text();
    } catch (e) {
      why = e.name === "TimeoutError" ? "時間切れ" : e.message;
    }
    if (n >= 2) throw Object.assign(new Error(`取れない（${why}）：${new URL(url).pathname}`), { said, status });
    await wait([15_000, 60_000][n]);
  }
}

const LIMIT_WAIT_MS = 10 * 60_000;
/** GitHub の1時間の回数の上限に当たったら、10分ずつ、1時間すこし待って続ける（12/26 に、ここで取得が止まった）。ほかの失敗はそのまま投げる。 */
export async function patient(call, wait = sleep, log = console.log) {
  for (let n = 0; ; n++)
    try {
      return await call();
    } catch (e) {
      if (n >= 7 || !/rate limit/i.test(e.message)) throw e;
      log("GitHub の回数の上限に当たった。10分待って続ける。");
      await wait(LIMIT_WAIT_MS);
    }
}

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** 1日ごとの棚で、そろわない日を次の朝まで待つ日数。過ぎたら、ある分だけで置く（無い欄は目録の empty に残る）。 */
const WAIT_DAYS = 3;
export function daysBetween(from, to) {
  const out = [];
  for (let d = from; d <= to; d = nextDay(d)) out.push(d);
  return out;
}
/** 形が合い、暦にある日か（2月30日などを通さない）。 */
const isDay = (d) => DAY.test(d ?? "") && nextDay(d, 0) === d;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
/** 終わって7日たった月まで（気象庁の値は、あとから数日で書き直されることがある）。 */
export const lastMonth = (now, settle = 7) => new Date(now + 9 * 3_600_000 - settle * 86_400_000).toISOString().slice(0, 7);
const monthBefore = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 2, 1)).toISOString().slice(0, 7);
export function monthsBetween(from, to) {
  const out = [];
  for (let m = from; m <= to; m = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 1)).toISOString().slice(0, 7)) out.push(m);
  return out;
}

/** 出どころの持ち主（www.data.jma.go.jp と www.jma.go.jp、open-meteo.com の下の名前どうしは、同じ相手）。 */
const ownerOf = (url) => new URL(url).hostname.split(".").slice(/\.[a-z]+\.jp$/.test(new URL(url).hostname) ? -3 : -2).join(".");
export const GAP_MS = 1500;
/** 棚を埋める：無い月だけを、古い順に。1か月そろったら置き、読み戻して確かめてから次へ。refused は、この回に断られた出どころ（もう頼まない）。 */
export async function fill(shelf, { from, to, again = false }, { reader, writer, now = Date.now(), wait = sleep, get, log = console.log, refused = new Set() }) {
  const s = SHELVES[shelf];
  tagOf(shelf);
  const yesterday = new Date(now + 9 * 3_600_000 - 86_400_000).toISOString().slice(0, 10);
  // いま取ってよい、いちばん新しい月（毎月、自動で足す棚のため）
  const moving = to === (s.daily ? "yesterday" : "latest");
  if (moving) to = s.daily ? yesterday : monthBefore(lastMonth(now, s.settle));
  // 始めたばかりの棚では、動く終わり（yesterday・latest）が、まだ始まりに届いていないことがある。まちがいではないので、待つ（12/27 に、ここで止まった）。
  // 1か月より先の始まりは、書きまちがいかもしれないので、下で止める。
  const soon = new Date(now + 31 * 86_400_000).toISOString().slice(0, from?.length);
  if (moving && (s.daily ? isDay(from) : MONTH.test(from ?? "")) && from >= s.first && from > to && from <= soon) {
    log(`${shelf}：始まりの ${from} がまだ終わっていないので、待つ。取りに行ったのは 0回。`);
    return { put: 0, took: 0 };
  }
  if (s.daily) {
    if (!isDay(from) || !isDay(to) || from > to) throw new Error("--from・--to は 2026-12-01 の形で（--to は yesterday でもよい）");
    if (to > yesterday) throw new Error(`${to} はまだ終わっていない`);
  } else if (!MONTH.test(from ?? "") || !MONTH.test(to ?? "") || from > to) throw new Error("--from・--to は 2021-11 の形で（--to は latest でもよい）");
  if (from < s.first) throw new Error(`この棚は ${s.first} から`);
  if (!s.daily && to >= lastMonth(now, s.settle)) throw new Error(`${to} はまだ早い（月が終わって${s.settle ?? 7}日たってから）`);
  const p = await load();
  const calm = (call) => patient(call, wait, log);
  let there = await calm(() => reader.assets(tagOf(shelf)));
  if (there === null) {
    await calm(() => writer.create(shelf));
    there = [];
  }
  const clean = async () => {
    for (const h of await reader.halves(tagOf(shelf))) {
      await writer.discard(h);
      log(`${h.name}：前に送る途中で切れていたので、置き直す`);
    }
  };
  await calm(clean);
  const have = new Map(newest(there).map((a) => [a.month, a.rev]));
  let took = 0;
  let put = 0;
  let count = there.length;
  const newDays = () => daysBetween(again ? from : [from, nextDay(to, 1 - s.recent)].sort().at(-1), to).reverse();
  /** その年の分が、もう始まっているか。 */
  const begun = (day) => again || put > 0 || [...have.keys()].some((d) => d.slice(0, 4) === day.slice(0, 4));
  units: for (const month of s.whole ? [to] : s.recent ? newDays() : s.daily ? daysBetween(from, to) : monthsBetween(from, to)) {
    if (have.has(month) && !again) continue;
    const files = [];
    let ready = true;
    const pages = s.pages(month, p);
    if (s.sparse && !pages.length) continue;
    for (const page of pages) {
      const owner = ownerOf(page.url);
      if (refused.has(owner)) throw new Error(`${owner} には、この回に断られたので、もう頼まない`);
      if (took++) await wait(s.gap ?? GAP_MS);
      let got;
      try {
        got = await fetchPage(page.url, { get, wait, binary: s.binary || !!s.take });
      } catch (e) {
        if (e.status !== 404) refused.add(owner);
        if (!s.notYet?.(e.said)) throw e;
        log(`${month}：出どころに、まだ値が無い`);
        if (s.recent && !begun(month)) break units;
        continue units;
      }
      const body = s.take ? await s.take(got, page, p) : got;
      s.check(body, page, p);
      if (s.blank?.(body) && !begun(month)) {
        log(`${month}：全部が欠測。まだ始まっていない`);
        break units;
      }
      if (s.ready && !s.ready(body)) ready = false;
      const raw = Buffer.from(body);
      const data = s.binary ? raw : gzipSync(raw, { level: 9 });
      const empty = s.empty?.(body, page, p);
      files.push({ data, row: { key: page.key, url: page.url, ...(page.title ? { title: page.title, group: page.group } : {}), takenAt: new Date().toISOString(), bytes: data.length, sha256: createHash("sha256").update(raw).digest("hex"), ...(empty?.length ? { empty } : {}) } });
    }
    if (!ready && month > nextDay(yesterday, -WAIT_DAYS)) {
      log(`${month}：まだそろっていない。次の回で取り直す`);
      continue;
    }
    const manifest = { v: 1, shelf, day: month, part: 1, parts: 1, terms: s.terms, credit: s.credit, ...(s.about ? { about: s.about } : {}), note: "sha256 は、.gz はほどいた中身の、ほかはファイルそのものの値", files: files.map((f) => f.row), missing: [] };
    const tar = Buffer.from(p.tar([{ name: "manifest.json", data: Buffer.from(JSON.stringify(manifest, null, 1)) }, ...files.map((f) => ({ name: f.row.key, data: f.data }))], now));
    const name = have.has(month) ? `${month}_r${have.get(month) + 1}.tar` : `${month}.tar`;
    let retry = false;
    await calm(async () => {
      if (retry) await clean();
      retry = true;
      await writer.upload(shelf, name, tar);
    });
    count++;
    // 置くたびに一覧を頭から読むと、月の数だけ頁が増えて回数の上限に当たる。最後の頁だけを読む。
    const kept = await calm(() => reader.added(tagOf(shelf), name, count));
    if (!kept || !tar.equals(await calm(() => reader.whole(kept)))) throw new Error(`${name}：置いた物が読み戻せない`);
    put++;
    log(`${name} を置いた（${files.length}件・${Math.round(tar.length / 1024)}KB）`);
  }
  log(`${shelf}：${put}${s.daily ? "日" : "か月"}を置いた。取りに行ったのは ${took}回。`);
  return { put, took };
}

/**
 * shelf.txt の棚を、上から順に全部埋める。1つが止まっても、ほかの棚は続ける（12/27 までは、後ろの棚が全部止まった）。
 * 断られた出どころにはこの回はもう頼まず、GitHub の回数の上限を待っても戻らないときだけ、そこで終わる。
 * 1つでも止まったら、最後に、止まった棚とわけを出して失敗にする。
 */
export async function fillAll(text, { now = Date.now(), log = console.log, ...deps }) {
  const refused = new Set();
  const stopped = [];
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (!rows.length) throw new Error("棚が1つも書かれていない");
  for (const [i, row] of rows.entries()) {
    const [shelf, from, to, ...more] = row.split(/\s+/);
    try {
      if (!to || more.length) throw new Error("「棚 始まり 終わり」の形で");
      await fill(shelf, { from, to }, { ...deps, now, log, refused });
    } catch (e) {
      stopped.push(`止まった棚：${shelf}（${e.message}）`);
      log(stopped.at(-1));
      if (!/rate limit/i.test(e.message)) continue;
      const rest = rows.slice(i + 1).map((r) => r.split(/\s+/)[0]);
      if (rest.length) stopped.push(`見ていない棚：${rest.join(" ")}`);
      break;
    }
  }
  return stopped;
}

const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
export async function run(argv, { reader = shelfReader(), writer, log = console.log, env = process.env, ...rest } = {}) {
  const [cmd, ...words] = argv;
  const o = {};
  let shelf = null;
  for (let i = 0; i < words.length; i++) {
    const m = /^--(from|to|out)$/.exec(words[i]);
    if (m) o[m[1]] = words[++i];
    else if (words[i] === "--again") o.again = true;
    else if (cmd === "all" && !o.list) o.list = words[i];
    else if (cmd !== "all" && shelf === null) tagOf((shelf = words[i]));
    else throw new Error(`分からない指定：${words[i]}`);
  }
  if (cmd === "list") {
    for (const id of Object.keys(SHELVES)) {
      const got = newest((await reader.assets(tagOf(id))) ?? []);
      const range = SHELVES[id].whole ? `${SHELVES[id].first} からの全部を、${got.at(-1)?.month} の分まで。控え` : `${got[0]?.month}〜${got.at(-1)?.month} の `;
      log(`${id}  ${SHELVES[id].name}  ${got.length ? `${range}${got.length}${SHELVES[id].whole ? "個" : SHELVES[id].daily ? "日" : "か月"}・${(got.reduce((n, a) => n + a.size, 0) / 1_048_576).toFixed(1)}MB・1つあたり最大${Math.max(...got.map((a) => a.downloads))}回読まれた` : "まだ無い"}`);
    }
    return;
  }
  if (cmd === "all" ? !o.list : !["fill", "csv", "get"].includes(cmd) || !shelf) throw new Error("使い方：list / csv <棚> / get <棚> / fill <棚> / all <shelf.txt>（docs/archive.md 5章）");
  if (cmd === "fill" || cmd === "all") {
    // 手元からは置かない：取得の記録が倉庫の Actions に残る道だけにする。
    if (env.GITHUB_ACTIONS !== "true" || !env.GITHUB_REPOSITORY) throw new Error("置くのは、倉庫の Actions からだけ（手元からは置かない）");
    const deps = { reader, writer: writer ?? shelfWriter(env.GITHUB_REPOSITORY), log, ...rest };
    if (cmd === "fill") return fill(shelf, o, deps);
    const stopped = await fillAll(readFileSync(o.list, "utf8"), deps);
    await run(["list"], { reader, log });
    if (stopped.length) throw new Error(stopped.join("\n"));
    return;
  }
  for (const k of ["from", "to"]) if (!/^\d{4}-\d\d-\d\d$/.test(o[k] ?? "")) throw new Error(`--${k} は 2026-11-01 の形で`);
  if (!o.out) throw new Error("--out に取り出す先を");
  const s = SHELVES[shelf];
  if (cmd === "csv" && !s.rows) throw new Error("この棚は表にできない。get で取り出す");
  const out = safeOut(o.out);
  const months = s.daily ? daysBetween(o.from, o.to) : monthsBetween(o.from.slice(0, 7), o.to.slice(0, 7));
  const all = newest((await reader.assets(tagOf(shelf))) ?? []);
  const got = s.whole ? all.slice(-1) : all.filter((a) => months.includes(a.month));
  const p = await load();
  const lines = [];
  let files = 0;
  for (const a of got)
    for (const f of filesOfTar(await reader.whole(a))) {
      const date = /(\d{4}-\d\d(?:-\d\d)?)\.(?:html|csv)\.gz$/.exec(f.key)?.[1];
      if (date?.length === 10 && (date < o.from || date > o.to)) continue;
      files++;
      if (cmd === "csv") lines.push(...s.rows(gunzipSync(f.data).toString("utf8"), date, p).filter((r) => r[0] >= o.from && r[0] <= o.to).map((r) => r.map(cell).join(",")));
      else {
        mkdirSync(dirname(join(out, f.key)), { recursive: true });
        writeFileSync(join(out, f.key), f.data);
      }
    }
  if (cmd === "csv") {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${[s.columns.join(","), ...lines].join("\n")}\n`);
  }
  log(`${files}件を ${out} に取り出した。${s.credit}`);
  if (s.whole) {
    log(got.length ? `${got[0].month} の分として置いた、始まりからの全部（置いた日の前の日ごろまで）。それより新しい日は、出どころの頁から` : "まだ無い");
    return;
  }
  const none = months.filter((m) => !got.some((a) => a.month === m) && !(s.sparse && !s.pages(m, p).length));
  if (none.length) log(`棚に無い${s.daily ? "日" : "月"}：${none.join(" ")}`);
}

/** 読む側（GET だけ）。リリースがまだ無ければ null。 */
export function shelfReader(source = githubSource()) {
  return { assets: (tag) => source.assetsOf(tag), added: (tag, name, count) => source.added(tag, name, count), halves: (tag) => source.halves(tag), whole: (a) => source.whole(a) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  run(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
