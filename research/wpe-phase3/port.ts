// wpe-30：WPE Phase 3 の気温の2つ（下がり A・上がり D）を shared/wpe に移すための、研究の側の道具。
//   baseline … いつもの変化の表（上がり D の w1。調整の期間 2016〜2022 だけ）を、研究と同じ作り方（lib の buildBaseline）で出す。
//   parity   … 2016〜2025 の全部の日で、研究の判定（lib）と本体の判定（shared/wpe の patternsOf）が同じかを照らし合わせる。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildBaseline, mayUse, type Obs, obsOf, tempChange } from "./lib";

const mode = process.argv[2];
const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const dataDir = arg("data", "research/wpe-phase3/data");

type Raw = Record<string, string | null>;
interface File {
  year: number;
  hourly: Record<string, { n: number; raw: Raw }[] | null>;
}
const files = readdirSync(dataDir)
  .filter((f) => /^kochi-\d{4}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dataDir, f), "utf-8")) as File)
  .sort((a, b) => a.year - b.year);
export const rowsOf = new Map<string, { n: number; raw: Raw }[] | null>();
for (const f of files) for (const [d, rows] of Object.entries(f.hourly)) if (Number(d.slice(0, 4)) === f.year || !rowsOf.has(d)) rowsOf.set(d, rows);
const addDay = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const all = [...rowsOf.keys()].sort();
export const dates: string[] = [];
for (let d = all[0]; d <= all[all.length - 1]; d = addDay(d, 1)) dates.push(d);
// 気温だけ（風は使わない）。気温を使ってよい期間（調整・評価）だけ。
export const obs: Obs[] = dates.flatMap((date) => {
  const rows = rowsOf.get(date);
  return Array.from({ length: 24 }, (_, i) => {
    const o = obsOf(date, i + 1, rows?.find((r) => r.n === i + 1)?.raw);
    if (!mayUse("temp", date, true)) o.temp = null;
    return { ...o, wind: null, dir: null };
  });
});

if (mode === "baseline") {
  const tune = obs.filter((o) => Number(o.date.slice(0, 4)) >= 2016 && Number(o.date.slice(0, 4)) <= 2022);
  const b = buildBaseline(tune, [1], [2016, 2017, 2018, 2019, 2020, 2021, 2022], tempChange);
  const rows = Array.from({ length: 12 }, (_, m) => Array.from({ length: 24 }, (_, h) => b.table.get(`${String(m + 1).padStart(2, "0")}-${h + 1}-1`) ?? null));
  console.log("=====BASELINE=====");
  console.log(JSON.stringify(rows));
  console.log("=====END=====");
  console.log(`かぎ ${b.table.size}、数が足りない ${[...b.table.values()].filter((v) => v == null).length}`);
}

if (mode === "parity") {
  // 本体の入力は、アプリと同じ読み方（worker/src/jma-tables.ts の parseTable）で元の文字から作る：
  //   ] は資料不足、) は準正常、-- は現象なし、×・///・空欄は値なし、それ以外の数は正常（# は印にならない＝本体と研究が違いうる所）。
  const { patternsOf } = await import("../../shared/wpe/patterns");
  const H = 3_600_000;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
  const valOf = (raw: string | null | undefined) => {
    const r = (raw ?? "").trim();
    if (/^(|×|\/\/\/|--)$/u.test(r)) return { none: "absent" } as const;
    const v = parseFloat(r);
    if (!Number.isFinite(v)) return { none: "absent" } as const;
    const q = r.includes("]") ? "insufficient" : r.includes(")") ? "partial" : "normal";
    return { v, unit: "℃", q, src: "JMA" } as const;
  };
  const rawAt = (date: string, n: number) => (mayUse("temp", date, true) ? rowsOf.get(date)?.find((x) => x.n === n)?.raw?.temp : null);
  const series = (date: string, w: number) => {
    const d0 = Date.parse(`${date}T00:00:00Z`);
    const from = d0 - w * H;
    return {
      var: "hour.temp",
      key: "temp",
      unit: "℃",
      grain: "1h" as const,
      where: "47893",
      origin: "obs" as const,
      frame: { from: iso(from), to: iso(d0 + 24 * H) },
      points: Array.from({ length: 24 + w }, (_, i) => {
        const end = from + (i + 1) * H;
        const hh = new Date(end).getUTCHours();
        const d = hh === 0 ? new Date(end - H).toISOString().slice(0, 10) : new Date(end).toISOString().slice(0, 10);
        return { t: iso(end), val: valOf(rawAt(d, hh === 0 ? 24 : hh)) };
      }),
    };
  };
  const lib = await import("./lib");
  const base = lib.buildBaseline(
    obs.filter((o) => Number(o.date.slice(0, 4)) >= 2016 && Number(o.date.slice(0, 4)) <= 2022),
    [1],
    [2016, 2017, 2018, 2019, 2020, 2021, 2022],
    tempChange,
  );
  const days = new Set(dates.filter((d) => d >= "2016-01-01" && d <= "2025-12-31"));
  const research = {
    "temp.fallSharp": lib.tempType(obs, { def: "A", dir: "drop", w: 2, X: 3.5, Y: 0 }, undefined, days),
    "temp.riseUnusual": lib.tempType(obs, { def: "D", dir: "rise", w: 1, X: 2, Y: 2 }, base, days),
  } as const;
  const W = { "temp.fallSharp": 2, "temp.riseUnusual": 1 } as const;
  const toState = (t: boolean | null | undefined) => (t === true ? "match" : t === false ? "no" : "unknown");
  console.log("=====PARITY=====");
  for (const id of Object.keys(W) as (keyof typeof W)[]) {
    const tally: Record<string, number> = {};
    const diffs: string[] = [];
    for (const d of days) {
      const mine = patternsOf(series(d, W[id]) as never).find((r) => r.pattern.startsWith(`${id}@`))!.state;
      const theirs = toState(research[id].get(d));
      tally[`${theirs}→${mine}`] = (tally[`${theirs}→${mine}`] ?? 0) + 1;
      if (mine !== theirs) diffs.push(`${d} 研究 ${theirs} 本体 ${mine}（${Array.from({ length: 24 }, (_, i) => rawAt(d, i + 1)).join(" ")}）`);
    }
    console.log(`${id}：日 ${days.size}、違い ${diffs.length}。${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join("、")}`);
    for (const x of diffs.slice(0, 20)) console.log(`  ${x}`);
  }
  console.log("=====END=====");
}
