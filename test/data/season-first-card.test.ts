// 季節の始まりの札（shared/claims/seasonFirstCard.ts → shared/words/seasonFirst.ts）と、その札が読む過ぎた日の値（worker/src/cardFacts.ts の past）。
// 期待の日・年の数・文は手で書いた。ふだんの日は最高 20℃・最低 10℃（どの線にも当てはまらない）で、書いた日だけ別の値。
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import { clockOf, dayOf, type PastDay, stationIdOf } from "../../shared/facts";
import { readPlotted } from "../../shared/plotted";
import { readSaid } from "../../shared/said";
import type { SaidCard } from "../../worker/src/cards/card";
import { firstCold } from "../../worker/src/cards/firstCold";
import { firstWarm } from "../../worker/src/cards/firstWarm";
import { cardFacts } from "../../worker/src/cardFacts";
import { ensureDailyHistorySchema } from "../../worker/src/dailyHistory";
import { ensureDailyRecentSchema } from "../../worker/src/dailyRecent";
import { d1 } from "../d1";

const KOCHI = stationIdOf("47893")!;
type Over = Record<string, Partial<PastDay> | undefined>;
const until = (last: string, over: Over): PastDay[] => {
  const out: PastDay[] = [];
  for (let d = "1978-01-01"; d <= last; d = addDays(d, 1)) if (!(d in over) || over[d]) out.push({ date: d, max: 20, min: 10, rain: 0, sun: null, from: "table", ...over[d] });
  return out;
};
const facts = (today: string, over: Over, station = KOCHI) => ({ today: dayOf(today), station, now: clockOf(Date.parse(`${today}T09:00:00+09:00`)), recent: [], hours: [], nights: [], ten: [], ahead: [], past: until(addDays(today, -1), over) });
const seen = (c: SaidCard | null) => c && { card: c.card, main: readSaid(c.main) + c.more.map(readSaid).join(""), basis: c.basis.map(readSaid), points: c.figure && readPlotted(c.figure).points.map((p) => `${p.date} ${p.v}`) };
const cold = (min: number) => ({ min });

describe("季節の始まりの札", () => {
  it("FC1 はじめての冬日：文・根拠・図の点（年ごとのはじめての日と、最後に昨日）。無かった年は点にせず数で言う", () => {
    const over = { "2026-12-27": cold(-0.4), "1980-12-01": cold(-1), "1981-01-05": cold(-3), "2003-02-01": cold(-2) };
    expect(seen(firstCold(facts("2026-12-28", over)))).toEqual({
      card: "firstCold",
      main: "昨日は、今季はじめての冬日",
      // 1978〜2025 年の 48 の季節のうち、起きたのは 1980 年と 2002 年の季節の 2 つ
      basis: ["点＝1978年からの、年ごとのはじめての冬日（最低0℃未満）", "無かった年が46年"],
      points: ["1980-12-01 -1", "2003-02-01 -2", "2026-12-27 -0.4"],
    });
    expect(firstWarm(facts("2026-12-28", over)), "暖かい側の札は出ない").toBeNull();
  });
  it("FC2 はじめて 3 日続いた・14 日以上ぶり：図は無い。13 日ぶりは言わない", () => {
    const run = { "2026-12-10": cold(-1), "2026-12-11": cold(-1), "2026-12-12": cold(-1) };
    expect(seen(firstCold(facts("2026-12-13", run)))).toEqual({ card: "firstCold", main: "昨日で、今季はじめて冬日が3日続いた", basis: ["冬日は最低0℃未満の日・8月1日から数えた"], points: null });
    const ago = (last: string) => ({ "2026-12-27": cold(-1), [last]: cold(-1) });
    expect(seen(firstCold(facts("2026-12-28", ago("2026-12-13"))))).toEqual({ card: "firstCold", main: "昨日は、14日ぶりの冬日", basis: ["前の冬日（最低0℃未満）は12月13日"], points: null });
    expect(firstCold(facts("2026-12-28", ago("2026-12-14")))).toBeNull();
  });
  it("FC3 2 つ以上当たる日は、はじめてを先に、その中は極端な線を先に", () => {
    // 冬日は 20 日ぶり、最高 10℃ 未満ははじめて
    expect(seen(firstCold(facts("2026-12-28", { "2026-12-27": { min: -1, max: 9 }, "2026-12-07": cold(-1) })))?.main).toBe("昨日は、今季はじめての最高10℃未満の日");
    expect(seen(firstCold(facts("2026-12-28", { "2026-12-27": { min: -1, max: 9 } })))?.main).toBe("昨日は、今季はじめての冬日");
    expect(seen(firstWarm(facts("2026-07-02", { "2026-07-01": { max: 35, min: 25 } })))?.main).toBe("昨日は、今年はじめての猛暑日");
  });
  it("FC4 昨日が当たらない・昨日の値が無い・期間に欠けがある・表に無い日がある・ほかの地点は、札を出さない", () => {
    const first = { "2026-12-27": cold(-1) };
    expect(firstCold(facts("2026-12-28", {}))).toBeNull();
    expect(firstCold(facts("2026-12-29", first)), "おととい当たった").toBeNull();
    expect(firstCold(facts("2026-12-28", { "2026-12-27": { min: null } }))).toBeNull();
    expect(firstCold(facts("2026-12-28", { ...first, "2026-11-20": { min: null } })), "欠けた日に起きていたかもしれない").toBeNull();
    expect(firstCold(facts("2026-12-28", { ...first, "2026-11-20": undefined }))).toBeNull();
    expect(firstCold(facts("2026-12-28", { "2026-12-27": undefined }))).toBeNull();
    expect(firstCold(facts("2026-12-28", first, stationIdOf("47662")!))).toBeNull();
    expect(firstCold({ ...facts("2026-12-28", first), past: [] })).toBeNull();
  });
  it("FC5 昨日が速報・値の欠けた年：根拠の 2 行目に", () => {
    const over = { "2026-12-27": { min: -1, from: "quick" as const }, "1990-10-01": { min: null } };
    expect(seen(firstCold(facts("2026-12-28", over)))?.basis[1]).toBe("無かった年が47年・値が欠けて分からない年が1年・昨日の値は速報値");
  });
});

describe("過ぎた日の値（cardFacts の past）", () => {
  afterEach(() => void vi.useRealTimers());
  const row = (o: object) => JSON.stringify(o);
  async function world() {
    const db = d1();
    await ensureDailyHistorySchema(db as never);
    await ensureDailyRecentSchema(db as never);
    const old = db.raw.prepare("INSERT INTO daily_history (station, date, max, min, rain, row, fixed, parser, fetched_at) VALUES ('47893', ?, ?, ?, ?, ?, 1, 2, 'x')");
    old.run("2026-11-29", 18, 7, 1.5, row({ quality: { max: "normal", min: "insufficient" } }));
    old.run("2026-11-30", 17, 6, 0, row({ quality: {} }));
    const put = db.raw.prepare("INSERT INTO daily_recent (station, date, provider, row, fetched_at) VALUES ('47893', ?, ?, ?, 'x')");
    const table = (max: number) => row({ max, min: 5, rain: 0, quality: { max: "normal", min: "insufficient", rain: "normal" } });
    const quick = (of: string) => row({ max: 15, min: 4, rain: 2, quality: { max: "normal", min: "normal", rain: "normal" }, coverage: { max: { of }, min: { of } } });
    put.run("2026-11-30", "JMA", table(99)); // 記録の表にある日は、そちらを採る
    put.run("2026-12-01", "JMA", table(16));
    put.run("2026-12-01", "JMA-recent", quick("day"));
    put.run("2026-12-02", "JMA-recent", quick("day"));
    put.run("2026-12-03", "JMA-recent", quick("running"));
    put.run("2026-12-04", "JMA-recent", quick("day")); // 今日
    return db;
  }
  const read = async (db: unknown, at = "2026-12-04T09:00:00+09:00") => {
    const failed: string[] = [];
    const f = await cardFacts(db as never, KOCHI, clockOf(Date.parse(at)), (why) => failed.push(why));
    return { past: f.past, failed };
  };
  it("FC6 記録の表 → 気象庁の表の行 → 締まった速報の順に採る。資料不足と、締まっていない値は null。今日は入らない", async () => {
    expect(await read(await world())).toEqual({
      failed: [],
      past: [
        { date: "2026-11-29", max: 18, min: null, rain: 1.5, sun: null, from: "table" },
        { date: "2026-11-30", max: 17, min: 6, rain: 0, sun: null, from: "table" },
        { date: "2026-12-01", max: 16, min: null, rain: 0, sun: null, from: "table" },
        { date: "2026-12-02", max: 15, min: 4, rain: 2, sun: null, from: "quick" },
        { date: "2026-12-03", max: null, min: null, rain: 2, sun: null, from: "quick" },
      ],
    });
  });
  it("FC7 記録の表は 30 分だけ使い回し、そのあと読み直す。新しい日の行は毎回読む", async () => {
    const db = await world();
    await read(db);
    db.raw.exec("UPDATE daily_history SET max = 1");
    db.raw.exec("DELETE FROM daily_recent WHERE date = '2026-12-03'");
    const again = await read(db, "2026-12-04T09:29:00+09:00");
    expect([again.past[0]!.max, again.past.length]).toEqual([18, 4]);
    expect((await read(db, "2026-12-04T09:30:00+09:00")).past[0]!.max).toBe(1);
  });
});
