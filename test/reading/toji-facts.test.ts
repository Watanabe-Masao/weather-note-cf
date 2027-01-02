// 空の読みもの「冬至」の数の試験（守り①、12/21 10:23 渡辺さん「よろしく」）。第 8 版（S 段の書き直し）から、台帳の判定で照らす形。
// 本文の計算の文は、support に判定（述語）の名前を持つ。ここでは、その判定が「アプリの全地点 × 確かめる年のすべて」で成り立つかを見る。
// 値の写しを手で台帳に書かない（S05）：言葉の範囲（「11 月の終わり」＝11/21〜30 など）は TOJI_FACTS にあり、計算の最小と最大がそこに入るかを照らす。
// 地点の数は stations.json の長さで数え、計算できない地点（kind が ok でない）があれば落とす。
import { describe, expect, it, vi } from "vitest";
// 読みものは、読む日からその冬の年を選ぶ（src/reading/readingTerm.ts）。この試験の数（日付・時刻・図の位置）は 2026 年の冬の物なので、読む日を止める。
// 年が替わったときの形は、下の「見せる年」の試験と test/data/toji-years.test.ts で見る。
vi.hoisted(() => vi.setSystemTime(new Date("2027-01-02T03:00:00Z")));
import { STAGE_ORIGIN, shiftsOf, solsticeClaimOf, type SolsticeStage, type SunDay } from "../../shared/claims/solstice";
import { solarAltitude, solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import stationList from "../../shared/stations.json";
import { TOJI, TOJI_FACTS as F, TOJI_FIXED_NUMBERS, solsticeLine, keep, refsOf, sentencesOf, type Block, type Sentence, type WordRange } from "../../src/reading/toji";
import { READING_YEAR_STARTS, readingTerm, readingYearOf } from "../../src/reading/readingTerm";
import { SOLAR_TERM_SOURCES } from "../../shared/solarTerms";
import { TOJI_ENTRY_STAGES, TOJI_PUBLISHED, TOJI_TITLE } from "../../src/reading/catalog";
import { readSaid } from "../../shared/said";
import { shiftCells, sunSaid } from "../../shared/words/solstice";

type Ok = Extract<ReturnType<typeof solsticeClaimOf>, { kind: "ok" }>;
interface Row {
  year: number;
  name: string;
  lat: number;
  lon: number;
  c: Ok;
}

const stations = stationList as { blockNo: string; name: string }[];
const years: number[] = [];
for (let y = F.years.from; y <= F.years.to; y++) years.push(y);

const failed: string[] = [];
const rows: Row[] = [];
for (const y of years)
  for (const s of stations) {
    const c = solsticeClaimOf(`${y}-12-21`, s.blockNo);
    const at = stationLatLon(s.blockNo);
    if (c.kind !== "ok" || !at) failed.push(`${y} ${s.name}`);
    else rows.push({ year: y, name: s.name, lat: at.lat, lon: at.lon, c });
  }

const dn = (d: string) => Date.parse(`${d}T00:00:00Z`) / 864e5;
const addDays = (d: string, n: number) => new Date((dn(d) + n) * 864e5).toISOString().slice(0, 10);
const dayOf = (r: Row, d: string): SunDay => {
  const x = r.c.series.find((s) => s.date === d);
  if (!x) throw new Error(`${r.name} ${d} が series に無い`);
  return x;
};
const mid = (d: SunDay) => (d.rise + d.set) / 2;
/** d → d の翌日の差（秒）。 */
const step = (r: Row, d: string, f: (s: SunDay) => number) => (f(dayOf(r, addDays(d, 1))) - f(dayOf(r, d))) * 60;
const between = (r: Row, from: string, to: string) => r.c.series.filter((s) => s.date >= from && s.date <= to);
/** 月-日を、冬至の年の基準で並べられる数に（1 月は翌年）。 */
const monthKey = (m: number) => (m <= 6 ? m + 12 : m);
const mdKey = (d: string) => monthKey(+d.slice(5, 7)) * 100 + +d.slice(8, 10);
const rangeKey = (m: string) => monthKey(+m.slice(0, 2)) * 100 + +m.slice(3, 5);
const inRange = (d: string, w: WordRange) => mdKey(d) >= rangeKey(w.from) && mdKey(d) <= rangeKey(w.to);
const byYear = (y: number) => rows.filter((r) => r.year === y);
const corr = (xs: number[], ys: number[]) => {
  const mx = xs.reduce((a, b) => a + b) / xs.length;
  const my = ys.reduce((a, b) => a + b) / ys.length;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  xs.forEach((x, i) => {
    sxy += (x - mx) * (ys[i]! - my);
    sxx += (x - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  });
  return sxy / Math.sqrt(sxx * syy);
};
const argmin = (xs: SunDay[], f: (s: SunDay) => number) => xs.reduce((a, b) => (f(b) < f(a) ? b : a)).date;

/** 判定ごとの、成り立たない例（空なら成り立つ）。 */
const PREDICATES: Record<string, () => string[]> = {
  // 夕方の折り返しは冬至より前、そこから冬至まで日の入りは毎日遅くなる（U20）。
  set_before_solstice: () =>
    rows.flatMap((r) => {
      if (!(r.c.setTurn.date < r.c.solstice.date)) return [`${r.year} ${r.name} 夕方の折り返しが冬至より後`];
      const days = between(r, r.c.setTurn.date, r.c.solstice.date);
      return days.slice(1).flatMap((d, k) => (d.set > days[k]!.set ? [] : [`${r.year} ${r.name} ${d.date} 日の入りが遅くならない`]));
    }),
  rise_after_solstice: () =>
    rows.flatMap((r) => {
      if (!(r.c.solstice.date < r.c.riseTurn.date)) return [`${r.year} ${r.name} 朝の折り返しが冬至より前`];
      const days = between(r, r.c.solstice.date, r.c.riseTurn.date);
      return days.slice(1).flatMap((d, k) => (d.rise > days[k]!.rise ? [] : [`${r.year} ${r.name} ${d.date} 日の出が遅くならない`]));
    }),
  mid_near_noon: () =>
    rows.flatMap((r) =>
      between(r, r.c.setTurn.date, r.c.riseTurn.date).flatMap((d) => {
        const sec = Math.abs(mid(d) - solarNoon(d.date, r.lon)) * 60;
        return sec <= F.midNoon.max ? [] : [`${r.year} ${r.name} ${d.date} ${sec.toFixed(1)} 秒`];
      }),
    ),
  mid_speed_at_solstice: () =>
    rows.flatMap((r) => {
      const v = step(r, addDays(r.c.solstice.date, -1), mid);
      return Math.abs(v - F.midSpeed.sec) <= F.midSpeed.tolerance ? [] : [`${r.year} ${r.name} ${v.toFixed(2)} 秒`];
    }),
  mid_speed_same: () =>
    years.flatMap((y) => {
      const v = byYear(y).map((r) => step(r, addDays(r.c.solstice.date, -1), mid));
      const spread = Math.max(...v) - Math.min(...v);
      return spread <= F.midSpeed.spreadMax ? [] : [`${y} 地点の差 ${spread.toFixed(2)} 秒`];
    }),
  // 冬至の日をはさむ 2、3 日：前日→冬至の日と、冬至の日→翌日の 2 つ（U09）。
  daylight_small_at_solstice: () =>
    rows.flatMap((r) =>
      between(r, addDays(r.c.solstice.date, -1), r.c.solstice.date).flatMap((d) => {
        const v = Math.abs(step(r, d.date, (s) => s.daylight));
        return v <= F.daylightNear.max ? [] : [`${r.year} ${r.name} ${d.date} ${v.toFixed(2)} 秒`];
      }),
    ),
  mid_speed_early: () =>
    rows.flatMap((r) => {
      const v = step(r, `${r.year}-${F.midEarly.md}`, mid);
      return Math.abs(v - F.midEarly.sec) <= F.midEarly.tolerance ? [] : [`${r.year} ${r.name} ${v.toFixed(2)} 秒`];
    }),
  mid_speed_grows: () =>
    rows.flatMap((r) => {
      const days = between(r, r.c.setTurn.date, addDays(r.c.solstice.date, -1));
      const v = days.map((d) => step(r, d.date, mid));
      return v.slice(1).flatMap((x, k) => (x > v[k]! ? [] : [`${r.year} ${r.name} ${days[k + 1]!.date}`]));
    }),
  daylight_shrink_slows: () =>
    rows.flatMap((r) => {
      const days = between(r, r.c.setTurn.date, addDays(r.c.solstice.date, -1));
      const v = days.map((d) => -step(r, d.date, (s) => s.daylight));
      return v.slice(1).flatMap((x, k) => (x < v[k]! ? [] : [`${r.year} ${r.name} ${days[k + 1]!.date}`]));
    }),
  // 折り返しの日：中心の動きと、縮み方（のび方）の半分が釣り合う日。片側の端の 1 日の動きが 0 に近い（3 秒以内。中心の動き 25 秒ほどの 1 割余り）で照らす。
  set_turn_is_balance: () =>
    rows.flatMap((r) => {
      const v = step(r, r.c.setTurn.date, (s) => s.set);
      return Math.abs(v) <= 3 ? [] : [`${r.year} ${r.name} ${v.toFixed(2)} 秒`];
    }),
  rise_turn_is_balance: () =>
    rows.flatMap((r) => {
      const v = step(r, r.c.riseTurn.date, (s) => s.rise);
      return Math.abs(v) <= 3 ? [] : [`${r.year} ${r.name} ${v.toFixed(2)} 秒`];
    }),
  // 縮み方（冬至の前）とのび方（冬至の後）は北ほど大きい：前後の数日で緯度との相関を見る（U21）。
  north_shrinks_more: () =>
    years.flatMap((y) =>
      [`${y}-12-01`, `${y}-12-05`, `${y}-12-10`, `${y + 1}-01-05`, `${y + 1}-01-10`].flatMap((d) => {
        const rs = byYear(y);
        const k = corr(rs.map((r) => r.lat), rs.map((r) => Math.abs(step(r, d, (s) => s.daylight))));
        return k > 0.9 ? [] : [`${d} 相関 ${k.toFixed(2)}`];
      }),
    ),
  north_closer: () =>
    years.flatMap((y) => {
      const rs = byYear(y);
      const lat = rs.map((r) => r.lat);
      const set = corr(lat, rs.map((r) => dn(r.c.setTurn.date)));
      const rise = corr(lat, rs.map((r) => dn(r.c.riseTurn.date)));
      return set > 0.9 && rise < -0.9 ? [] : [`${y} 相関 夕方 ${set.toFixed(2)} 朝 ${rise.toFixed(2)}`];
    }),
  station_ends: () => {
    const rs = byYear(F.years.from);
    const s = rs.reduce((a, b) => (b.lat < a.lat ? b : a)).name;
    const n = rs.reduce((a, b) => (b.lat > a.lat ? b : a)).name;
    return s === F.ends.south && n === F.ends.north ? [] : [`南 ${s}・北 ${n}`];
  },
  // 四つの時期の図の帯（no-10）：端は、全地点・確かめる年の、いちばん早い日といちばん遅い日。図が計算より狭くも広くもならない。
  turn_band_all: () => {
    const ends = (f: (r: Row) => string) => {
      const d = rows.map(f).sort((x, y) => mdKey(x) - mdKey(y));
      return { from: d[0]!.slice(5), to: d.at(-1)!.slice(5) };
    };
    const bad: string[] = [];
    // 端が同じでも対象が替わることがある（113 → 112 地点など）。対象の地点の数・組の数・計算の条件の目印も照らす。
    const sc = F.turnBandScope;
    if (stations.length !== sc.stations) bad.push(`地点の数 ${stations.length}（書いてあるのは ${sc.stations}）`);
    if (rows.length !== sc.rows || sc.rows !== sc.stations * years.length) bad.push(`組の数 ${rows.length}（書いてあるのは ${sc.rows}）`);
    const probe = solarTimes(sc.probe.date, sc.probe.lat, sc.probe.lon).set;
    if (Math.abs(probe - sc.probe.setMin) > 0.01) bad.push(`計算の条件の目印 ${probe.toFixed(2)} 分（書いてあるのは ${sc.probe.setMin}）`);
    const st = ends((r) => r.c.setTurn.date), rt = ends((r) => r.c.riseTurn.date);
    if (st.from !== F.setTurn.all.from || st.to !== F.setTurn.all.to) bad.push(`夕方 ${st.from}〜${st.to}`);
    if (rt.from !== F.riseTurn.all.from || rt.to !== F.riseTurn.all.to) bad.push(`朝 ${rt.from}〜${rt.to}`);
    return bad;
  },
  set_turn_range: () =>
    years.flatMap((y) => {
      const d = byYear(y).map((r) => r.c.setTurn.date).sort();
      return [...(inRange(d[0]!, F.setTurn.south) ? [] : [`${y} いちばん早い ${d[0]}`]), ...(inRange(d.at(-1)!, F.setTurn.north) ? [] : [`${y} いちばん遅い ${d.at(-1)}`])];
    }),
  rise_turn_range: () =>
    years.flatMap((y) => {
      const d = byYear(y).map((r) => r.c.riseTurn.date).sort();
      return [...(inRange(d[0]!, F.riseTurn.north) ? [] : [`${y} いちばん早い ${d[0]}`]), ...(inRange(d.at(-1)!, F.riseTurn.south) ? [] : [`${y} いちばん遅い ${d.at(-1)}`])];
    }),
  // 「一年で」いちばん低い：冬至をはさむ 365 日を回す（U21）。
  noon_lowest_at_solstice: () =>
    rows.flatMap((r) => {
      const alt = (d: string) => solarAltitude(d, solarNoon(d, r.lon), r.lat, r.lon);
      let best = r.c.solstice.date;
      for (let k = -182; k <= 182; k++) {
        const d = addDays(r.c.solstice.date, k);
        if (alt(d) < alt(best)) best = d;
      }
      return Math.abs(dn(best) - dn(r.c.solstice.date)) <= 1 ? [] : [`${r.year} ${r.name} ${best}`];
    }),
  daylight_shortest_at_solstice: () =>
    rows.flatMap((r) => {
      const d = argmin([...r.c.series], (s) => s.daylight);
      return Math.abs(dn(d) - dn(r.c.solstice.date)) <= 1 ? [] : [`${r.year} ${r.name} ${d}`];
    }),
  // 分に丸めた日の入りのいちばん早い分が「何日も続くことがある」：どの年も、いちばん長く続く地点で 7 日以上。
  rounded_runs: () =>
    years.flatMap((y) => {
      const longest = Math.max(...byYear(y).map((r) => r.c.setTurn.shown.dates.length));
      return longest >= F.roundedRun.min ? [] : [`${y} いちばん長く続いて ${longest} 日`];
    }),
  // 寒さの底（平年値、資料の値）：どの地点も「1 月下旬から 2 月上旬」の範囲の中（U08）。
  normals_bottom_range: () =>
    Object.entries(F.normals.stations).flatMap(([name, [a, b]]) =>
      rangeKey(a) >= rangeKey(F.normals.bottom.from) && rangeKey(b) <= rangeKey(F.normals.bottom.to) ? [] : [`${name} ${a}〜${b}`],
    ),
  // 「そのあと」：朝の折り返しのいちばん遅い日（全地点・全年）より、平年値の底のいちばん早い日が後（U08）。
  cold_after_rise_turn: () => {
    const lastRise = Math.max(...rows.map((r) => mdKey(r.c.riseTurn.date)));
    const firstCold = Math.min(...Object.values(F.normals.stations).map(([a]) => rangeKey(a)));
    return lastRise < firstCold ? [] : [`朝の折り返し ${lastRise} ≥ 寒さの底 ${firstCold}`];
  },
};

const STAGES = Object.keys(STAGE_ORIGIN) as SolsticeStage[];
/** アプリの仕様の文が言うこと（札の側の作り）。 */
const SPECS: Record<string, () => string[]> = {
  // 札の分けの名前と、分けの数が「分に丸めた時刻の差」であること（U25）。
  札の分けは日の出と日の入り: () => {
    const bad = shiftCells(shiftsOf("setTurn", rows[0]!.c.split.fromSetTurn)).map((x) => `${x.key} ${readSaid(x.name)}`).join() === "morning 日の出,evening 日の入り,day 昼の長さ" ? [] : ["分けの名前が違う"];
    for (const r of rows.filter((x) => x.year === 2026)) {
      const s = r.c.split.fromSetTurn;
      const from = dayOf(r, s.from);
      const to = r.c.today;
      const want = { morning: from.riseShown - to.riseShown, evening: to.setShown - from.setShown, day: to.daylightShown - from.daylightShown };
      if (s.morning !== want.morning || s.evening !== want.evening || s.day !== want.day) bad.push(`${r.name} ${JSON.stringify(s)} ≠ ${JSON.stringify(want)}`);
    }
    return bad;
  },
  札は冬至をはさむ期間だけ: () =>
    rows.flatMap((r) => {
      const m = r.c.marks;
      const bad = [];
      if (!(m.from < r.c.solstice.date && r.c.solstice.date < m.to)) bad.push(`${r.year} ${r.name} 期間が冬至をはさまない`);
      const out = solsticeClaimOf(addDays(m.to, 1), stationsByName.get(r.name)!);
      if (out.kind === "ok") bad.push(`${r.year} ${r.name} 期間の外でも札が出る`);
      return bad;
    }),
  "札の起点は主文で変わり、札に書く": () => {
    const origins = new Set(Object.values(STAGE_ORIGIN));
    const r = rows.find((x) => x.name === "高知" && x.year === 2026)!;
    const leads = STAGES.map((stage) => { const origin = STAGE_ORIGIN[stage]; const split = { setTurn: r.c.split.fromSetTurn, solstice: r.c.split.fromSolstice, riseTurn: r.c.split.fromRiseTurn }[origin]; return readSaid(sunSaid({ ...r.c, now: { stage, away: 0, shifts: shiftsOf(origin, split) } })!.lead); });
    return origins.size === 3 && leads.every((l) => l.endsWith("から今日まで")) ? [] : [`起点 ${[...origins].join("・")}／${leads.join("／")}`];
  },
  // 入口の札（読みものへの入口がある主文）は、どれも夕方の折り返しから数える（「ごろ」の日＝夕方の折り返し、sc-29）。
  入口の札の起点は夕方の折り返し: () => {
    const bad = TOJI_ENTRY_STAGES.flatMap((s) => (STAGE_ORIGIN[s] === "setTurn" ? [] : [`${s} の起点 ${STAGE_ORIGIN[s]}`]));
    for (const r of rows.filter((x) => x.year === 2026)) if (r.c.split.fromSetTurn.from !== r.c.setTurn.date) bad.push(`${r.name} 起点 ${r.c.split.fromSetTurn.from} ≠ ${r.c.setTurn.date}`);
    return bad;
  },
  計算は水平な地平線: () =>
    rows.slice(0, 5).flatMap((r) => {
      const d = r.c.solsticeDay;
      const a = solarAltitude(d.date, d.rise, r.lat, r.lon);
      return Math.abs(a - -0.833) < 0.01 ? [] : [`${r.name} 日の出の高さ ${a.toFixed(3)}`];
    }),
  折り返しは丸める前の値: () =>
    rows.flatMap((r) => {
      const s = argmin([...r.c.series], (x) => x.set);
      const rise = r.c.series.reduce((a, b) => (b.rise > a.rise ? b : a)).date;
      return s === r.c.setTurn.date && rise === r.c.riseTurn.date ? [] : [`${r.year} ${r.name}`];
    }),
};
const stationsByName = new Map(stations.map((s) => [s.name, s.blockNo]));

const all = sentencesOf();
const md2 = (m: string) => [+m.slice(0, 2), +m.slice(3, 5)];
/** 数字を含む文と、その文に出てよい数（並びのまま）。 */
const NUMBERS_BY_SENTENCE: Record<string, number[]> = {
  "sc-12": [1],
  "sc-13": [1, F.midSpeed.sec],
  "sc-28": [1],
  "sc-15": [2, 3, 1],
  "sc-18": [...md2(F.midEarly.md), 1, F.midEarly.sec],
  "ko-06": [F.eclipticDeg],
  "ko-02": [24],
  "hi-01": [F.tenpo.from, 5, F.tenpo.to, 24, 24],
  "hi-03": [6, F.tenpo.meiji6],
  "hi-05": [F.yokoMonth],
  "hi-06": [F.solstice.year, +F.solstice.date.slice(5, 7), +F.solstice.date.slice(8, 10), +F.solstice.at.slice(0, 2), +F.solstice.at.slice(3, 5)],
  "se-01": [1, 2], // 町の数は漢数字（七つの町）。数は下の試験が平年値の町の数と照らす
  "se-02": [F.normals.from, F.normals.to, 30],
  "li-02": [11, 12, 10, 1, 1],
  "no-10": [F.years.from, F.years.to, F.solstice.year],
};
const supportsOf = (t: "資料" | "計算" | "仕様") => all.flatMap((s) => (s.support ?? []).filter((x) => x.type === t).map((x) => ({ s, x })));

describe("計算の判定（全地点 × 確かめる年）", () => {
  it(`アプリの全地点（${stations.length} 地点）が、どの年も計算できる`, () => {
    expect(failed).toEqual([]);
    expect(rows).toHaveLength(stations.length * years.length);
  });
  for (const [name, f] of Object.entries(PREDICATES)) it(`判定 ${name}`, () => expect(f()).toEqual([]));
  for (const [name, f] of Object.entries(SPECS)) it(`アプリの仕様 ${name}`, () => expect(f()).toEqual([]));
  it("本文の冬至の日時は、アプリの暦要項と同じ（N2）", () => {
    const r = rows.find((x) => x.year === F.solstice.year)!;
    expect(r.c.solstice).toMatchObject({ date: F.solstice.date, at: F.solstice.at, source: "naoj" });
  });
  // 確かめる対象：本文の節気の日時の取り出し口（readingTerm）と、読む日から年を選ぶ決め。
  // 想定する故障：字で書いた日時が暦とずれる・年が替わっても前の年のまま・出典が前の年のまま・暦要項に無い年の計算の値が正式な日時の顔で出る・日時を言えない年に読みもの全部が開けなくなる。
  // 期待値は暦要項の頁を開いて読んだ字（2026 年 12 月 22 日 05:50、2027 年 12 月 22 日 11:42）で、取り出し口と同じ表を通さない。
  it("見せる年は読む日から決まる：7 月〜翌年 6 月が 1 つの冬", () => {
    expect(["2026-07-01", "2026-12-22", "2026-12-31", "2027-01-01", "2027-06-30"].map((d) => readingYearOf("toji", d))).toEqual([2026, 2026, 2026, 2026, 2026]);
    expect(["2026-06-30", "2027-07-01", "2028-01-15"].map((d) => readingYearOf("toji", d))).toEqual([2025, 2027, 2027]);
    expect(() => readingYearOf("risshun", "2027-01-02")).toThrow(/区切りの月が決まっていない/);
  });
  it("年の選び方の式は、冬至のほかの節気でも合う（区切りの月が節気の月の前でも後でも）", () => {
    const starts = READING_YEAR_STARTS as Record<string, number>;
    const saved = { ...starts };
    try {
      // 立春（2 月）を 8 月で区切る：8 月から次の年の立春、立春を過ぎた 3 月〜7 月はその年の立春。
      starts.risshun = 8;
      expect(["2026-07-31", "2026-08-01", "2027-01-15", "2027-03-01", "2027-07-31"].map((d) => readingYearOf("risshun", d))).toEqual([2026, 2027, 2027, 2027, 2027]);
      // 夏至（6 月）を 1 月で区切る：その年の夏至。秋分（9 月）を 4 月で区切る：1〜3 月は前の年の秋分。
      starts.geshi = 1;
      starts.shubun = 4;
      expect(["2027-01-01", "2027-12-31"].map((d) => readingYearOf("geshi", d))).toEqual([2027, 2027]);
      expect(["2027-03-31", "2027-04-01", "2027-05-10"].map((d) => readingYearOf("shubun", d))).toEqual([2026, 2027, 2027]);
    } finally {
      for (const k of Object.keys(starts)) delete starts[k];
      Object.assign(starts, saved);
    }
  });
  it("暦要項にある年は正式な日時と、その年の出典", () => {
    expect(readingTerm("toji", "2027-01-02")).toMatchObject({
      kind: "naoj", year: 2026, date: "2026-12-22", at: "05:50", quote: "冬至 12月22日 05:50",
      sourceName: "国立天文台 暦計算室「令和8年（2026）暦要項 二十四節気および雑節」",
      sourceUrl: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2026/rekiyou262.html",
    });
    expect(readingTerm("toji", "2027-07-01")).toMatchObject({ kind: "naoj", date: "2027-12-22", at: "11:42", sourceUrl: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html" });
    expect(solsticeLine(readingTerm("toji", "2027-07-01")).map((x) => x.text.replace(/\s/g, ""))).toEqual(["2027年の冬至は、12月22日の11時42分（日本時間）です。"]);
  });
  it("暦要項にまだ無い年は、計算の値を「アプリの計算では…ごろ」と断り、出典を暦要項にしない", () => {
    const t = readingTerm("toji", "2028-07-01");
    expect(t).toMatchObject({ kind: "computed", year: 2028, date: "2028-12-21", sourceUrl: null, yoko: { year: 2027 } });
    const [line] = solsticeLine(t);
    expect(line!.text.replace(/\s/g, "")).toMatch(/^2028年の冬至は、アプリの計算では12月21日の\d+時\d+分ごろ（日本時間）です。$/);
    expect(line!.support).toEqual([expect.objectContaining({ id: "N12" })]);
  });
  it("計算でも日を決められない年は、日時の文を出さず、図は暦要項のいちばん新しい年で描く（止まらない）", () => {
    const noDay = { table: SOLAR_TERM_SOURCES.table, compute: () => null };
    const t = readingTerm("toji", "2028-07-01", noDay);
    expect(t).toMatchObject({ kind: "none", year: 2028, yoko: { year: 2027, date: "2027-12-22" } });
    expect(solsticeLine(t)).toEqual([]);
  });
  it("いまの本文（この試験は読む日を 2027-01-02 に止めている）は、2026 年の冬至と令和 8 年の暦要項", () => {
    const hi06 = all.find((x) => x.id === "hi-06")!.text;
    expect(hi06.replace(/\s/g, "")).toBe("2026年の冬至は、12月22日の5時50分（日本時間）です。");
    expect(TOJI.sources.find((x) => x.id === "N2")).toMatchObject({ url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2026/rekiyou262.html" });
    expect(TOJI.sources.some((x) => x.id === "N12")).toBe(false);
  });
});

describe("主張の台帳", () => {
  it("文の ID は重ならない", () => {
    const ids = all.map((s) => s.id);
    expect(ids.length).toBe(new Set(ids).size);
  });
  it("計算の文の判定は、どれも試験にある。試験の判定は、どれも本文で使う", () => {
    const used = new Set(supportsOf("計算").map(({ x }) => x.id));
    expect([...used].filter((id) => !(id in PREDICATES))).toEqual([]);
    expect(Object.keys(PREDICATES).filter((id) => !used.has(id))).toEqual([]);
    const specs = new Set(supportsOf("仕様").map(({ x }) => x.id));
    expect([...specs].filter((id) => !(id in SPECS))).toEqual([]);
    expect(Object.keys(SPECS).filter((id) => !specs.has(id))).toEqual([]);
  });
  it("kind と支えが合う（資料の文は資料だけ、計算の文は計算だけ、資料＋計算は両方、仕様は仕様だけ）", () => {
    const bad = all.filter((s) => {
      const t = new Set((s.support ?? []).map((x) => x.type));
      switch (s.kind) {
        case "資料":
          return !(t.size === 1 && t.has("資料"));
        case "計算":
          return !(t.size === 1 && t.has("計算"));
        case "資料＋計算":
          return !(t.size === 2 && t.has("資料") && t.has("計算"));
        case "アプリの仕様":
          return !(t.size === 1 && t.has("仕様"));
        default:
          return t.size > 0;
      }
    });
    expect(bad.map((s) => s.id)).toEqual([]);
  });
  it("資料の支えは、原文のまま（quote）か言い換え（gist）のどちらか 1 つを持つ（U18）", () => {
    const bad = supportsOf("資料").filter(({ x }) => x.type === "資料" && !!x.quote === !!x.gist);
    expect(bad.map(({ s, x }) => `${s.id} ${x.type === "資料" ? x.id : ""}`)).toEqual([]);
  });
  it("程度の言葉は TOJI_FACTS の言葉のまま（判定の線と組、U11）", () => {
    const text = (id: string) => all.find((s) => s.id === id)?.text ?? "";
    const want: Record<string, string[]> = {
      "sc-15": [F.daylightNear.days, F.daylightNear.words],
      "sc-14": [F.midSpeed.same, F.ends.south, F.ends.north],
      "li-02": [F.setTurn.south.words, F.setTurn.north.words, F.riseTurn.north.words, F.riseTurn.south.words],
      "se-01": [F.normals.bottom.words],
      "no-05": [F.midNoon.words],
      "no-08": [F.roundedRun.words],
    };
    const miss = Object.entries(want).flatMap(([id, ws]) => ws.filter((w) => !text(id).includes(keep(w))).map((w) => `${id}「${w}」`));
    expect(miss).toEqual([]);
  });
  it("文ごとに、出てよい数だけが出る（数をほかの文へ写しても落ちる、U11）", () => {
    const nums = (t: string) => (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
    const got = Object.fromEntries(all.filter((s) => /\d/.test(s.text)).map((s) => [s.id, nums(s.text)]));
    expect(got).toEqual(NUMBERS_BY_SENTENCE);
  });
  it("「七つの町」の七は、平年値の町の数と同じ", () => {
    expect(Object.keys(F.normals.stations)).toHaveLength(7);
    expect(all.find((x) => x.id === "se-01")!.text).toContain("七つの町の平年値");
  });
  it("程度の言葉は、意味の表（試験の側）の線の中。FACTS の線は表と同じか、より厳しい（V02）", () => {
    // 言葉が指す範囲は、FACTS と別にここで持つ。FACTS の言葉や線だけを変えても、ここで落ちる。
    const DATE_WORDS: Record<string, [string, string]> = {
      "11 月の終わり": ["11-21", "11-30"],
      "12 月 10 日": ["12-08", "12-12"],
      "1 月の初め": ["01-01", "01-10"],
      "1 月の半ば": ["01-11", "01-20"],
      "1 月下旬から 2 月上旬": ["01-21", "02-10"],
    };
    const SEC_WORDS: Record<string, number> = { 数秒: 9, "大きくても数秒ほど": 9 };
    const bad: string[] = [];
    const date = (w: { words: string; from: string; to: string }) => {
      const line = DATE_WORDS[w.words];
      if (!line) return bad.push(`表に無い言葉「${w.words}」`);
      if (rangeKey(w.from) < rangeKey(line[0]) || rangeKey(w.to) > rangeKey(line[1])) bad.push(`「${w.words}」の線 ${w.from}〜${w.to} が表 ${line.join("〜")} より広い`);
    };
    [F.setTurn.south, F.setTurn.north, F.riseTurn.north, F.riseTurn.south, F.normals.bottom].forEach(date);
    for (const [w, max] of [[F.daylightNear.words, F.daylightNear.max], [F.midNoon.words, F.midNoon.max]] as const) {
      if (!(w in SEC_WORDS)) bad.push(`表に無い言葉「${w}」`);
      else if (max > SEC_WORDS[w]!) bad.push(`「${w}」の線 ${max} 秒が表 ${SEC_WORDS[w]} 秒より広い`);
    }
    if (F.daylightNear.days !== "2、3 日") bad.push(`「${F.daylightNear.days}」は表に無い（判定は前日→当日と当日→翌日の 2 つ）`);
    if (F.roundedRun.words !== "何日も" || F.roundedRun.min < 3) bad.push(`「${F.roundedRun.words}」${F.roundedRun.min} 日`);
    if (F.midSpeed.same !== "ほとんど変わりません" || F.midSpeed.spreadMax / F.midSpeed.sec > 0.05) bad.push(`「${F.midSpeed.same}」の差 ${F.midSpeed.spreadMax} 秒`);
    expect(bad).toEqual([]);
  });
  it("文末は資料の言い方（voice）より強くしない（V09）", () => {
    const END: Partial<Record<NonNullable<Sentence["voice"]>, RegExp>> = { 言い伝え: /((いわれて|言われて)います|言い伝えもあります)。$/, 考え方: /考えられていました。$/, かつての事実: /ました。$/ };
    const bad = all.filter((s) => s.voice && END[s.voice] && !END[s.voice]!.test(s.text));
    expect(bad.map((s) => `${s.id}（${s.voice}）`)).toEqual([]);
  });
  it("資料を支えにする文は、資料の言い方（voice）を持つ", () => {
    expect(all.filter((s) => s.support?.some((x) => x.type === "資料") && !s.voice).map((s) => s.id)).toEqual([]);
  });
  it("説明・受け取り・アプリの仕様の文は、出典の印も数字も持たない", () => {
    const bad = all.filter((s) => (s.kind === "説明" || s.kind === "情景" || s.kind === "受け取り" || s.kind === "アプリの仕様") && (refsOf(s).length > 0 || /\d/.test(s.text)));
    expect(bad.map((s) => s.id)).toEqual([]);
  });
  it("受け取りの文は 1 節に 1 つまで", () => {
    for (const sec of TOJI.sections) {
      const n = sec.blocks.flatMap((b) => (b.k === "p" ? b.s : b.k === "lead" ? [b.s] : [])).filter((s) => s.kind === "受け取り").length;
      expect(n, sec.id).toBeLessThanOrEqual(1);
    }
  });
  it("出典の印は、どれも出典の一覧にあり、一覧の出典はどれも使う", () => {
    const ids = new Set(TOJI.sources.map((s) => s.id));
    const refs = new Set(all.flatMap(refsOf));
    expect([...refs].filter((r) => !ids.has(r))).toEqual([]);
    expect([...ids].filter((id) => !refs.has(id))).toEqual([]);
  });
  it("問いの答えは、本文の文を言い換えたもの（answers が本文にある）", () => {
    const ids = new Set(all.map((s) => s.id));
    for (const q of TOJI.questions) {
      expect(q.answers.length, q.id).toBeGreaterThan(0);
      for (const a of q.answers) expect(ids.has(a), `${q.id} → ${a}`).toBe(true);
    }
  });
  it("2026 年の冬至の日時は、本文の 1 か所だけ（S18）", () => {
    const at = `${+F.solstice.at.slice(0, 2)}\u00a0時`;
    expect(all.filter((s) => s.text.includes(at)).map((s) => s.id)).toEqual(["hi-06"]);
  });
});

/** 読者に見える字の全部。 */
function textsOf(): string[] {
  const out: string[] = [TOJI.title, TOJI.series, TOJI.themes, String(TOJI.minutes)];
  for (const s of all) out.push(s.text);
  for (const s of TOJI.sections) {
    out.push(s.title);
    for (const b of s.blocks) {
      if (b.k === "h3" || b.k === "caption") out.push(b.text);
      if (b.k === "band") out.push(b.label, b.speech);
      if (b.k === "art") out.push(b.alt, b.credit);
    }
  }
  for (const q of TOJI.questions) out.push(q.q, q.a);
  for (const s of TOJI.sources) out.push(s.name.replace(/[（「].*$/, ""));
  return out;
}

describe("本文に出る数は、照らした数か、決まった数", () => {
  const allowed = new Set<number>(TOJI_FIXED_NUMBERS);
  const walk = (v: unknown): void => {
    if (typeof v === "number") allowed.add(v);
    else if (typeof v === "string") for (const m of v.match(/\d+(?:\.\d+)?/g) ?? []) allowed.add(Number(m));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "turnBandScope") walk(x); // 図の帯の対象（地点の数・目印）は本文に出る数ではない
  };
  walk(F);
  it("知らない数が無い（①〜④ の図の番号は除く）", () => {
    const unknown: string[] = [];
    for (const t of textsOf()) for (const m of t.replace(/[①②③④]/g, "").match(/\d+(?:\.\d+)?/g) ?? []) if (!allowed.has(Number(m))) unknown.push(`${m}（${t.slice(0, 24)}…）`);
    expect(unknown).toEqual([]);
  });
  // 本文の長さ。確かめる対象：要らない文が黙って増えること（今の原稿の字数を固定するための試験ではない）。
  // 目安（guide）は制作上の目安で、こえてよい。こえた分は、どの文で・なぜ・何字かを over に書く（書かずに増えると落ちる）。stop は、わけがあっても立ち止まる線。
  const BODY = {
    guide: 2700,
    stop: 2800,
    over: [
      { id: "li-02", chars: 8, why: "四つの時期の図と合わせて「〜から〜まで」に（1/2 の見直し 段 1）" },
      { id: "in-04・sc-30・li-03", chars: 13, why: "「日本では」2 か所と「平年の」（言える範囲。段 2）" },
      { id: "sc-29", chars: 25, why: "「入口の札」を札の名前に。冬至より前の日、と指す先を 1 つに（どこから・いつ開いても合う。段 3）" },
      { id: "se-12", chars: 40, why: "冬至のあとも寒さが深まるわけ（熱の出入り。段 4）" },
    ],
  };
  it("本文（前書き〜くらし）は目安 2,700 字。こえた分は文ごとのわけを書いてあり、2,800 字で止まる。季節は 400 字ほどまで（S37）", () => {
    const len = (ss: Sentence[]) => ss.map((s) => s.text).join("").length;
    const secS = (id: string) => TOJI.sections.find((s) => s.id === id)!.blocks.flatMap((b) => (b.k === "p" ? b.s : b.k === "lead" ? [b.s] : []));
    const body = len(TOJI.intro.flat()) + TOJI.sections.reduce((n, s) => n + len(secS(s.id)), 0);
    expect(body).toBeLessThanOrEqual(BODY.stop);
    expect(body - BODY.guide, "目安をこえた分のわけ（BODY.over）が足りない").toBeLessThanOrEqual(BODY.over.reduce((n, o) => n + o.chars, 0));
    expect(len(secS("season"))).toBeLessThanOrEqual(420);
    expect(len([...TOJI.notes])).toBeLessThanOrEqual(500);
  });
});

describe("帯の模式図", () => {
  const bands = TOJI.sections.flatMap((s) => s.blocks).filter((b): b is Extract<Block, { k: "band" }> => b.k === "band");
  const m = (r: readonly [number, number]) => (r[0] + r[1]) / 2;
  const len = (r: readonly [number, number]) => r[1] - r[0];
  it("4 つ、どれも 0–100 の中", () => {
    expect(bands).toHaveLength(4);
    for (const b of bands) for (const v of [...b.band.before, ...b.band.after]) expect(v >= 0 && v <= 100).toBe(true);
  });
  it("① 中心は同じで長さだけ短く ② 長さは同じで中心が遅く ③ 短く、中心は遅く、両端とも遅く ④ 長く、中心は遅く、両端とも遅く", () => {
    const [one, two, three, four] = bands.map((b) => b.band);
    expect(m(one!.after)).toBe(m(one!.before));
    expect(len(one!.after)).toBeLessThan(len(one!.before));
    expect(len(two!.after)).toBe(len(two!.before));
    expect(m(two!.after)).toBeGreaterThan(m(two!.before));
    expect(len(three!.after)).toBeLessThan(len(three!.before));
    expect(len(four!.after)).toBeGreaterThan(len(four!.before));
    for (const b of [three!, four!]) {
      expect(m(b.after)).toBeGreaterThan(m(b.before));
      expect(b.after[0]).toBeGreaterThan(b.before[0]);
      expect(b.after[1]).toBeGreaterThan(b.before[1]);
    }
    // ③ は朝の端の遅れが大きく、④ は夕方の端の遅れが大きい
    expect(three!.after[0] - three!.before[0]).toBeGreaterThan(three!.after[1] - three!.before[1]);
    expect(four!.after[1] - four!.before[1]).toBeGreaterThan(four!.after[0] - four!.before[0]);
  });
});

describe("入口と公開の印", () => {
  it("入口の段は、冬至の札の段の中にある", () => {
    for (const s of TOJI_ENTRY_STAGES) expect(STAGES).toContain(s);
  });
  it("記事の題は catalog の題（入口と同じ字）", () => {
    expect(TOJI.title).toBe(TOJI_TITLE);
  });
  it("いまは公開（2026-12-21 渡辺さん「公開へ進めましょう」）", () => {
    expect(TOJI_PUBLISHED).toBe(true);
  });
});
