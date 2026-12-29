// 本物の札が、事実（D1 の観測の行と気象庁の発表）から端末の受け口まで届くこと（worker/src/cardFacts.ts → cards/maxFlow.ts → cardDoor.ts → src/data/todayCards.ts）。
// 日付は 2026-12-14 に固定。場面は渡辺さんに見せた見本 1（12/24「見本の形でつなぐ」）と同じ値で、期待の文と点は手で書く。
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays } from "../shared/dates";
import { FLOW_LOOKBACK } from "../shared/claims/dayFlow";
import { readPlotted } from "../shared/plotted";
import { readSaid } from "../shared/said";
import type { SeenDay } from "../shared/facts";
import type { WeatherRow } from "../shared/types";
import { fillFrom } from "../src/data/authority";
import { todayCards } from "../src/data/todayCards";
import type { Db } from "../worker/src/accounts/types";
import { aggregateRecentDay, type PointData } from "../worker/src/amedas";
import { maxRowOf, RECENT_DAYS } from "../worker/src/cardFacts";
import { ensureDailyRecentSchema } from "../worker/src/dailyRecent";
import { ensureForecastSchema } from "../worker/src/forecastArchive";
import { FORECAST_PARSE_SCHEMA } from "../worker/src/forecastParse";
import worker from "../worker/src/index";
import { d1 } from "./d1";

const B = "2026-12-14";
const KOCHI = "47893";
const d = (n: number) => addDays(B, n);
const p2 = (n: number) => String(n).padStart(2, "0");
/** 6 日前から昨日まで：1 度下がってから 4 回上がる。 */
const RUN = [11.5, 10, 11, 12, 13, 14];

const page = (date: string, max: number | null, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: +date.slice(8), type: "actual", provider: "JMA", raw: { max: String(max ?? "") }, quality: { max: max == null ? "missing" : "normal" }, max, ...o });
/** 1 日の 0:10 から hour 時までの 10 分ごとの観測。running が false なら、その時点の最高（maxTemp）の無い記録。 */
function points(date: string, hour: number, max: number, running = true): PointData {
  const out: PointData = {};
  for (let m = 10; m <= hour * 60; m += 10) {
    const [day, h] = m === 1440 ? [addDays(date, 1), 0] : [date, Math.floor(m / 60)];
    out[`${day.replaceAll("-", "")}${p2(h)}${p2(m % 60)}00`] = { temp: [m === 840 ? max - 0.3 : 8, 0], ...(running ? { maxTemp: [m >= 840 ? max : 8, 0], minTemp: [5, 0] } : {}) } as PointData[string];
  }
  return out;
}
type D1 = Db & ReturnType<typeof d1>;
interface Scene {
  hour: number;
  past?: number[];
  /** 今日の観測（何時まで・最高・その時点の最高を持つか）。無ければ今日の行なし。 */
  seen?: { upTo: number; max: number; running?: boolean };
  /** 発表（時刻と、日ごとの最高）。 */
  issues?: { at: string; max: Record<string, number> }[];
}
async function world(s: Scene): Promise<D1> {
  const db = d1() as D1;
  await ensureDailyRecentSchema(db);
  await ensureForecastSchema(db);
  for (const q of FORECAST_PARSE_SCHEMA) await db.prepare(q).run();
  const put = db.raw.prepare("INSERT INTO daily_recent (station, date, provider, max, row, observed_to, fetched_at) VALUES (?, ?, ?, ?, ?, ?, 'x')");
  const past = s.past ?? RUN;
  past.forEach((v, i) => put.run(KOCHI, d(i - past.length), "JMA", v, JSON.stringify(page(d(i - past.length), v)), null));
  if (s.seen) {
    const { daily } = aggregateRecentDay(points(B, s.seen.upTo, s.seen.max, s.seen.running), B);
    put.run(KOCHI, B, "JMA-recent", s.seen.max, JSON.stringify(daily), new Date(Date.parse(`${B}T${p2(s.seen.upTo)}:00:00+09:00`)).toISOString());
  }
  for (const { at, max } of s.issues ?? []) {
    db.raw.prepare("INSERT INTO forecast_issues (issue_id, source, office, kind, issued_at, info_type, preferred, parser, entries) VALUES (?, 'jma-xml', '390000', 'VPFD51', ?, '発表', 1, 2, 1)").run(at, at);
    for (const [date, v] of Object.entries(max))
      db.raw
        .prepare("INSERT INTO forecast_entries (issue_id, place, place_name, place_type, element, valid_from, valid_to, period, value, unit, jma_type) VALUES (?, '74182', '高知', 't', 'temp_max', ?, ?, 'PT9H', ?, '度', '日中の最高気温')")
        .run(at, `${date}T09:00:00+09:00`, `${date}T18:00:00+09:00`, String(v));
  }
  return db;
}
const issue = (hour: string, today: number | null, tomorrow: number, day = B) => ({ at: `${day}T${hour}:00:00+09:00`, max: { ...(today == null ? {} : { [B]: today }), [d(1)]: tomorrow } });

/** その時刻の端末が、本物の Worker から受け取る札（文字と点に戻したもの）。 */
async function heard(db: Db | undefined, hour: number, station = KOCHI) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${B}T${p2(hour)}:20:00+09:00`));
  const waits: Promise<unknown>[] = [];
  const real = (async (path: string) => worker.fetch(new Request(`https://x.test${path}`), { DB: db } as never, { waitUntil: (p: Promise<unknown>) => void waits.push(p) } as never)) as unknown as typeof fetch;
  const cards = await todayCards(B, station, real);
  await Promise.all(waits);
  return cards.map((c) => ({
    card: c.card,
    main: readSaid(c.main),
    more: c.more.map(readSaid),
    basis: c.basis.map(readSaid),
    points: c.figure && readPlotted(c.figure).points.map((p) => `${+p.date.slice(8)}${p.how === "observed" ? "観" : "予"}${p.v}${p.upTo ? `〜${p.upTo}` : ""}`).join(" "),
  }));
}
const of = async (s: Scene) => heard(await world(s), s.hour);
afterEach(() => void vi.useRealTimers());

describe("続きが言える日の札（見本 1 の場面）", () => {
  it("1. 朝 9 時：昨日まで数え、今日の見込み。図は今日と明日の予報まで", async () => {
    expect(await of({ hour: 9, seen: { upTo: 9, max: 13 }, issues: [issue("05", 15, 18)] })).toEqual([
      { card: "maxFlow", main: "昨日まで5日間連続で最高気温が上がりました", more: ["今日も上がる見込みです"], basis: ["数えたのは12/9〜昨日の観測"], points: "9観10 10観11 11観12 12観13 13観14 14予15 15予18" },
    ]);
  });
  it("2・3. 夕方 20 時：今日の観測まで数え、明日は今日の観測と比べる。観測が今日の予報を越えていても同じで、今日の予報の点は置かない", async () => {
    for (const today of [16, 15])
      expect(await of({ hour: 20, seen: { upTo: 20, max: 16 }, issues: [issue("11", today, 17), issue("17", null, 18)] })).toEqual([
        { card: "maxFlow", main: "6日間連続で最高気温が上がりました", more: ["明日も上がる見込みです"], basis: ["数えたのは12/9〜今日の観測（今日は速報値）", "明日は、今日の観測と比べた向き"], points: "9観10 10観11 11観12 12観13 13観14 14観16〜20 15予18" },
      ]);
  });
  it("4. 向きが替わる日：16 時は今日の予報 19℃ と比べて「下がる」、18 時は今日の観測 16℃ と比べて「上がる」。16 時の図は今日の予報も置く", async () => {
    const issues = [issue("11", 19, 18)];
    expect(await of({ hour: 16, seen: { upTo: 16, max: 16 }, issues })).toMatchObject([
      { more: ["明日は下がる見込みです"], basis: ["数えたのは12/9〜今日の観測（今日は速報値）", "明日は、今日の予報と比べた向き"], points: "9観10 10観11 11観12 12観13 13観14 14観16〜16 14予19 15予18" },
    ]);
    expect(await of({ hour: 18, seen: { upTo: 18, max: 16 }, issues: [...issues, issue("17", null, 18)] })).toMatchObject([{ more: ["明日も上がる見込みです"], points: "9観10 10観11 11観12 12観13 13観14 14観16〜18 15予18" }]);
  });
  it("17 時の発表が届いてから 18 時まで：今日と明日の予報の発表が違うので、明日を言わない。図にも置かない", async () => {
    expect(await of({ hour: 17, seen: { upTo: 17, max: 16 }, issues: [issue("11", 19, 18), issue("17", null, 18)] })).toEqual([
      { card: "maxFlow", main: "6日間連続で最高気温が上がりました", more: [], basis: ["数えたのは12/9〜今日の観測（今日は速報値）", "明日は、18時の観測がそろってから比べます"], points: "9観10 10観11 11観12 12観13 13観14 14観16〜17" },
    ]);
  });
  it("18 時すぎ、18 時の観測を待つ間：続きの札のまま（前からの札に戻って向きが逆に見えることが無い）。明日は 18 時の観測から", async () => {
    const issues = [issue("11", 19, 18), issue("17", null, 18)];
    expect(await of({ hour: 18, seen: { upTo: 17, max: 16 }, issues })).toEqual([
      { card: "maxFlow", main: "6日間連続で最高気温が上がりました", more: [], basis: ["数えたのは12/9〜今日の観測（今日は速報値）", "明日は、18時の観測がそろってから比べます"], points: "9観10 10観11 11観12 12観13 13観14 14観16〜17" },
    ]);
    expect(await of({ hour: 18, seen: { upTo: 18, max: 16 }, issues })).toMatchObject([{ more: ["明日も上がる見込みです"] }]);
  });
  it("昼すぎに今日の予報を観測が越えた日：明日を言わないわけを根拠の行に", async () => {
    expect(await of({ hour: 15, seen: { upTo: 15, max: 17 }, issues: [issue("11", 16, 18)] })).toMatchObject([{ more: [], basis: ["数えたのは12/9〜今日の観測（今日は速報値）", "明日は、18時の観測がそろってから比べます"] }]);
  });
  it("6. 予報が古い夕方：観測の部品だけにして、わけを根拠の行に", async () => {
    expect(await of({ hour: 20, seen: { upTo: 20, max: 16 }, issues: [issue("11", 16, 18)] })).toMatchObject([{ more: [], basis: ["数えたのは12/9〜今日の観測（今日は速報値）", "明日の予報は、新しい発表がまだ届いていません"], points: "9観10 10観11 11観12 12観13 13観14 14観16〜20" }]);
  });
});

describe("続きを言わない日は、札を返さない（端末は前からの札を出す）", () => {
  it("5. 夕方の今日の最高が 10 分ごとの値の極値だけ・下がりで 18 時までの観測がまだ・続きが無い・観測が無い", async () => {
    const issues = [issue("11", 16, 18), issue("17", null, 18)];
    expect(await of({ hour: 20, seen: { upTo: 20, max: 16, running: false }, issues })).toEqual([]);
    expect(await of({ hour: 18, past: [15, 18, 17, 16, 15, 14], seen: { upTo: 17, max: 12 }, issues })).toEqual([]);
    expect(await of({ hour: 20, past: [11.5, 13, 12, 13, 14, 12], seen: { upTo: 20, max: 13.5 }, issues })).toEqual([]);
    expect(await of({ hour: 9, past: [], issues })).toEqual([]);
  });
  it("D1 が無い・残していない地点は空。表が読めなくても返事は落ちず、わけがエラーの記録に残る", async () => {
    expect(await heard(undefined, 9)).toEqual([]);
    const s: Scene = { hour: 9, issues: [issue("05", 15, 18)] };
    expect(await heard(await world(s), 9, "47662")).toEqual([]);
    const db = await world(s);
    db.raw.exec("UPDATE daily_recent SET row = 'こわれた'");
    expect(await heard(db, 9)).toEqual([]);
    expect(db.raw.prepare("SELECT place FROM app_errors").all()).toEqual([{ place: "card:today" }, { place: "card:today" }]); // 今日までの行と、過ぎた日の行の 2 つの読み出し
  });
});

describe("雨の降り方の札：1 時間ごとの観測が、D1 から端末まで届く", () => {
  const RAIN = [0, 0.5, 1.5, 3, 5, 6.5, 5.5, 2, 2.5, 1.5, 0, 0.5];
  /** 毎正時だけの観測。h 時の記録が、その前の 1 時間の量を持つ（24 時は次の日の 0 時の記録）。 */
  const rainy = (date: string, vs: number[], upTo = 24): PointData =>
    Object.fromEntries(Array.from({ length: upTo }, (_, i) => [`${(i === 23 ? addDays(date, 1) : date).replaceAll("-", "")}${p2((i + 1) % 24)}0000`, { temp: [8, 0], precipitation1h: [vs[i] ?? 0, 0] }])) as unknown as PointData;
  const wet = async (lastHour: number) => {
    const db = await world({ hour: 9, past: [] });
    for (const [date, vs, upTo] of [[d(-2), [], 24], [d(-1), RAIN, lastHour], [B, [], 9]] as const) {
      const { daily, hourly } = aggregateRecentDay(rainy(date, [...vs], upTo), date);
      db.raw.prepare("INSERT INTO daily_recent (station, date, provider, row, hours, observed_to, fetched_at) VALUES (?, ?, 'JMA-recent', ?, ?, ?, 'x')").run(KOCHI, date, JSON.stringify(daily), JSON.stringify(hourly), `${date}T09:00:00.000Z`);
    }
    return heard(db, 9);
  };
  it("昨日の 24 時間がそろえば札が届き、24 時の記録がまだなら出ない", async () => {
    expect(await wet(24)).toMatchObject([{ card: "rainShape", main: "昨日の雨28.5mmは、", more: ["4時から7時がピーク"], basis: ["1時から12時まで雨で、10時台にいったん弱まった（速報値を含む）", "棒＝1時間ごとの雨の量"] }]);
    expect(await wet(23)).toEqual([]);
  });
});

describe("いつもと違う時間に出た日の札：10 分ごとの気温が、D1 から端末まで届く", () => {
  it("昨日の最低が夜に出た日。10 分ごとの気温を残していない前からの行では出ない", async () => {
    const db = await world({ hour: 9, past: [] });
    const day = d(-1);
    const temps = Array.from({ length: 144 }, (_, i) => (i < 60 ? 13 : 15));
    db.raw.prepare("INSERT INTO daily_recent (station, date, provider, row, ten, fetched_at) VALUES (?, ?, 'JMA-recent', '{}', ?, 'x')").run(KOCHI, day, JSON.stringify({ date: day, temps, max: { v: 15, at: "13:05" }, min: { v: 8, at: "23:38" } }));
    expect(await heard(db, 9)).toMatchObject([{ card: "edgeMin", main: "昨日の最低8.0℃は、朝ではなく", more: ["23時38分ごろに出た"] }]);
    db.raw.exec("UPDATE daily_recent SET ten = NULL");
    expect(await heard(db, 9)).toEqual([]);
  });
});

describe("同じ日の、気象庁の表の行と速報の行", () => {
  const at = (row: WeatherRow): SeenDay => ({ row, observed_to: null });
  const quick = aggregateRecentDay(points(d(-1), 24, 14.2), d(-1)).daily;
  it("最高は、画面の正本の決まり（src/data/authority.ts）と同じ行から採る", () => {
    for (const p of [page(d(-1), 14), page(d(-1), null), page(d(-1), null, { raw: { max: "×" } }), page(d(-1), null, { unpublished: ["max"] }), page(d(-1), 13.8, { quality: { max: "insufficient" } })])
      expect(maxRowOf(at(p), at(quick))!.row.max, JSON.stringify(p)).toBe(fillFrom(p, "jma", quick, "amedas").max);
    expect(maxRowOf(undefined, at(quick))!.row).toBe(quick);
    expect(maxRowOf(at(page(d(-1), null)), undefined)!.row.max).toBeNull();
  });
  it("昨日が速報の行だけの朝：0 時の締めが入っていれば数え、根拠の行に「速報値を含む」。締めの前は、昨日を数えない", async () => {
    const morning = async (hour: number) => {
      const db = await world({ hour: 9, issues: [issue("05", 15, 18)] });
      db.raw.prepare("DELETE FROM daily_recent WHERE date = ?").run(d(-1));
      db.raw.prepare("INSERT INTO daily_recent (station, date, provider, row, observed_to, fetched_at) VALUES (?, ?, 'JMA-recent', ?, ?, 'x')").run(KOCHI, d(-1), JSON.stringify(aggregateRecentDay(points(d(-1), hour, 14), d(-1)).daily), `${B}T00:00:00.000Z`);
      return heard(db, 9);
    };
    expect(await morning(24)).toMatchObject([{ main: "昨日まで5日間連続で最高気温が上がりました", basis: ["数えたのは12/9〜昨日の観測（速報値を含む）"] }]);
    expect(await morning(23)).toEqual([]);
  });
  it("読む日の数は、続きをさかのぼる長さに足りる", () => {
    expect(RECENT_DAYS).toBeGreaterThan(FLOW_LOOKBACK + 1);
  });
});

describe("夜の冷え方の札：夕方から朝までの気温が、D1 から端末まで届く", () => {
  it("今朝の下がりが前の 30 夜より大きい日に届き、残した夜が 30 に足りなければ出ない", async () => {
    const db = await world({ hour: 9, past: [] });
    const hoursOf = (low: number, upTo: number) => Array.from({ length: upTo }, (_, i) => ({ date: "x", n: i + 1, type: "actual", temp: i + 1 === 6 ? low : 15, rain: 0, quality: { temp: "normal" } }));
    for (let ago = 31; ago >= 0; ago--)
      db.raw.prepare("INSERT OR REPLACE INTO daily_recent (station, date, provider, row, hours, fetched_at) VALUES (?, ?, 'JMA-recent', '{}', ?, 'x')").run(KOCHI, d(-ago), JSON.stringify(ago ? hoursOf(10, 24) : hoursOf(4, 9)));
    expect(await heard(db, 9)).toMatchObject([{ card: "nightFall", main: "昨日17時から今朝6時までの下がりは11.0℃で、", more: ["前の30日のどの夜よりも大きい"] }]);
    db.raw.prepare("DELETE FROM daily_recent WHERE date = ?").run(d(-31));
    expect(await heard(db, 9)).toEqual([]);
  });
});
