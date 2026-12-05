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

// 研究と同じ「いつもの上がり」の表と、かぎごとの数（調整の期間 2016〜2022 だけ）。
const tune = obs.filter((o) => Number(o.date.slice(0, 4)) >= 2016 && Number(o.date.slice(0, 4)) <= 2022);
const base = buildBaseline(tune, [1], [2016, 2017, 2018, 2019, 2020, 2021, 2022], tempChange);
const keyOf = (m: number, h: number) => `${String(m + 1).padStart(2, "0")}-${h + 1}-1`;
const table = Array.from({ length: 12 }, (_, m) => Array.from({ length: 24 }, (_, h) => base.table.get(keyOf(m, h)) ?? null));
const counts = (() => {
  const c = new Map<string, number>();
  tune.forEach((o, i) => {
    if (i < 1 || tempChange(tune[i - 1], o) == null) return;
    const k = `${o.date.slice(5, 7)}-${o.n}-1`;
    c.set(k, (c.get(k) ?? 0) + 1);
  });
  return Array.from({ length: 12 }, (_, m) => Array.from({ length: 24 }, (_, h) => c.get(keyOf(m, h)) ?? 0));
})();

if (mode === "baseline") {
  console.log("=====BASELINE=====");
  console.log(JSON.stringify({ table, counts }));
  console.log("=====END=====");
}

if (mode === "parity" || mode === "fixture") {
  // 本体の入力は、アプリと同じ読み方の関数（worker/src/jma-tables.ts の numericCell → shared/wpe/series.ts の valOf）で、元の文字から作る（R3-06）。
  const { patternsOfDay } = await import("../../shared/wpe/patterns");
  const { numericCell } = await import("../../worker/src/jma-tables");
  const { valOf } = await import("../../shared/wpe/series");
  const { TEMP_RISE_NORMAL_W1 } = await import("../../shared/wpe/tempNormals");
  const lib = await import("./lib");
  const H = 3_600_000;
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
  const rawAt = (date: string, n: number) => (mayUse("temp", date, true) ? (rowsOf.get(date)?.find((x) => x.n === n)?.raw?.temp ?? null) : null);
  const valAt = (date: string, n: number) => {
    const raw = rawAt(date, n);
    if (raw == null) return { none: "absent" as const };
    const c = numericCell(raw, "temp");
    return valOf({ temp: c.value, quality: { temp: c.quality }, raw: { temp: raw }, provider: "JMA" } as never, "temp", "℃");
  };
  // その日を判定する系列（前日の 2時間を含む。型ごとの切り方は patternsOfDay が決める）
  const series = (date: string) => {
    const d0 = Date.parse(`${date}T00:00:00Z`);
    const from = d0 - 2 * H;
    return {
      var: "hour.temp",
      key: "temp",
      unit: "℃",
      grain: "1h" as const,
      where: "47893",
      origin: "obs" as const,
      frame: { from: iso(from), to: iso(d0 + 24 * H) },
      points: Array.from({ length: 26 }, (_, i) => {
        const end = from + (i + 1) * H;
        const hh = new Date(end).getUTCHours();
        const d = hh === 0 ? new Date(end - H).toISOString().slice(0, 10) : new Date(end).toISOString().slice(0, 10);
        return { t: iso(end), val: valAt(d, hh === 0 ? 24 : hh) };
      }),
    };
  };
  const EXPECTED_DAYS = 3653; // 2016-01-01〜2025-12-31
  const days = new Set(dates.filter((d) => d >= "2016-01-01" && d <= "2025-12-31"));
  if (days.size !== EXPECTED_DAYS) throw new Error(`対象の日数が ${days.size}（${EXPECTED_DAYS} のはず）`);
  const research = {
    "temp.fallSharp": lib.tempType(obs, { def: "A", dir: "drop", w: 2, X: 3.5, Y: 0 }, undefined, days),
    "temp.riseUnusual": lib.tempType(obs, { def: "D", dir: "rise", w: 1, X: 2, Y: 2 }, base, days),
  } as const;
  const toState = (t: boolean | null | undefined) => (t === true ? "match" : t === false ? "no" : "unknown");
  const states = new Map<string, Record<string, string>>();
  let mismatch = 0;
  console.log("=====PARITY=====");
  // 本体の表と、研究が今作った表が、数まで同じか
  const tableSame = JSON.stringify(TEMP_RISE_NORMAL_W1) === JSON.stringify(table.map((r) => r.map((v) => (v == null ? null : lib.round2(v)))));
  console.log(`いつもの上がりの表：本体と研究で ${tableSame ? "同じ" : "違う"}`);
  for (const id of Object.keys(research) as (keyof typeof research)[]) {
    const tally: Record<string, number> = {};
    const byPeriod: Record<string, number> = {};
    const diffs: string[] = [];
    for (const d of days) {
      const mine = patternsOfDay(series(d) as never, d).find((r) => r.pattern.startsWith(`${id}@`))!.state;
      const theirs = toState(research[id].get(d));
      (states.get(d) ?? (states.set(d, {}), states.get(d)!))[id] = theirs;
      tally[`${theirs}→${mine}`] = (tally[`${theirs}→${mine}`] ?? 0) + 1;
      if (theirs === "match") byPeriod[d <= "2022-12-31" ? "調整" : "評価"] = (byPeriod[d <= "2022-12-31" ? "調整" : "評価"] ?? 0) + 1;
      if (mine !== theirs) diffs.push(`${d} 研究 ${theirs} 本体 ${mine}（${Array.from({ length: 24 }, (_, i) => rawAt(d, i + 1)).join(" ")}）`);
    }
    mismatch += diffs.length;
    console.log(`${id}：日 ${days.size}、違い ${diffs.length}。${Object.entries(tally).map(([k, v]) => `${k} ${v}`).join("、")}。成り立つ日：調整 ${byPeriod["調整"] ?? 0}・評価 ${byPeriod["評価"] ?? 0}`);
    for (const x of diffs.slice(0, 20)) console.log(`  ${x}`);
  }
  console.log("=====END=====");
  if (mode === "fixture") {
    // CI で毎回照らし合わせる代表の日（R3-06）：判定できない日は全部、成り立つ日・成り立たない日はそれぞれ型ごとに等間隔で 40 日ずつ。
    const pick = new Set<string>();
    for (const id of Object.keys(research)) {
      for (const st of ["match", "no"]) {
        const ds = [...states].filter(([, v]) => v[id] === st).map(([d]) => d);
        for (let i = 0; i < 40; i++) pick.add(ds[Math.floor((i * ds.length) / 40)]);
      }
      for (const [d, v] of states) if (v[id] === "unknown") pick.add(d);
    }
    const out = Object.fromEntries(
      [...pick].sort().map((d) => {
        const prev = new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
        return [d, [rawAt(prev, 23), rawAt(prev, 24), ...Array.from({ length: 24 }, (_, i) => rawAt(d, i + 1))]];
      }),
    );
    console.log("=====FIXTURE=====");
    console.log(JSON.stringify(out));
    console.log("=====END=====");
  }
  if (!tableSame) throw new Error("いつもの上がりの表が、本体と研究で違う");
  if (mismatch > 0) throw new Error(`研究と本体の判定が ${mismatch} 日違う`);
}
