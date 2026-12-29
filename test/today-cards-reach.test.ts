// 札の一覧（worker/src/cards/today.ts）の全部の札が、元の観測から本物の道を通って 1 回は出ること（2026-12-29 潜在バグの外部レビュー B01）。
// わけ：湿りの札は、札の計算の試験は通っていたのに、実際の道では材料（露点）が届かず、永遠に出なかった。試験が、できあがった材料を手で渡していたため。
// 決まり：
//   - 手で書いてよいのは、外から来る物の形だけ：アメダスの 10 分ごとのファイル・気象庁の表の頁・気象庁の発表・1978 年からの日ごとの記録の表。
//     途中の形（daily_recent の行・CardFacts）は書かない。保存（saveRecentDays・collectComputedItems）→ 読み出し（cardFacts）→ 札 → 送る形（wiresOf）を本物で通す。
//   - 札を足したら SCENES に場面を足す（足さなければ型と試験で落ちる）。
// 文の中身・線の端は、札ごとの試験（test/data/*-card.test.ts）が見る。ここは「届くか」だけ。
import { beforeAll, describe, expect, it } from "vitest";
import { addDays, daysBetween } from "../shared/dates";
import { clockOf, stationIdOf } from "../shared/facts";
import type { Station } from "../shared/types";
import { AMEDAS_ARRIVAL_SCHEMA } from "../worker/src/amedasArrival";
import { cardFacts } from "../worker/src/cardFacts";
import { wiresOf } from "../worker/src/cardDoor";
import { todayCards } from "../worker/src/cards/today";
import { collectComputedItems } from "../worker/src/computedItems";
import { ensureDailyHistorySchema } from "../worker/src/dailyHistory";
import { saveRecentDays } from "../worker/src/dailyRecent";
import { d1 } from "./d1";
import { hourPage, tenPage } from "./support/jmaPages";

const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
const POINT = "74182";
const TODAY = "2026-12-14";
const d = (n: number) => addDays(TODAY, n);
const YESTERDAY = d(-1);
const p2 = (n: number) => String(n).padStart(2, "0");
const jst = (s: string) => Date.parse(`${s}:00+09:00`);

/** 1 日の観測。ふだんは 14 時に 15℃、5 時に 5℃、ほかは 10℃、雨なし、日照は 9〜15 時台に 1 日 5 時間ほど。 */
interface Obs {
  /** 時（0:10 からの時刻を小数で）→ 気温。 */
  temp: (h: number) => number;
  /** その 1 時間（1〜24 時）の雨と日照。 */
  rain: (h: number) => number;
  sun: (h: number) => number;
  /** 気象庁の表の 1 時間ごとの露点。 */
  dew: string;
}
/** ふだんの日。 */
const usual: Obs = { temp: (h) => (h === 14 ? 15 : h === 5 ? 5 : 10), rain: () => 0, sun: (h) => (h >= 10 && h <= 15 ? 0.8 : 0), dew: "3.0" };
/** 日ごとの記録の表の 1 日（1978 年から先月まで）。 */
type Past = { max: number; min: number; rain: number; sun: number };
interface Scene {
  obs?: (date: string) => Partial<Obs>;
  past?: (date: string) => Partial<Past>;
}
const only = (date: string, o: Partial<Obs>) => (x: string) => (x === date ? o : {});
const inside = (o: [low: number, high: number]) => ({ temp: (h: number) => (h === 14 ? o[1] : h === 5 ? o[0] : Math.min(Math.max(10, o[0]), o[1])) });

/** 札ごとに、その札が出る日の観測。 */
const SCENES: Record<string, Scene> = {
  firstCold: { obs: only(YESTERDAY, inside([-1, 12])) },
  // 1 年を通して涼しい年に、昨日がはじめての夏日
  firstWarm: { obs: only(YESTERDAY, inside([12, 26])) , past: (x) => (x >= "2026-01-01" ? {} : { max: x.slice(5) === "06-01" ? 26 : 15 }) },
  edgeMax: { obs: only(YESTERDAY, { temp: (h) => (h === 1 ? 15 : h < 5 ? 12 : 9) }) },
  edgeMin: { obs: only(YESTERDAY, { temp: (h) => (h === 23 ? 4 : h === 14 ? 15 : 10) }) },
  nightFall: { obs: (x) => (x === YESTERDAY ? { temp: (h) => (h === 14 || h === 17 ? 15 : h === 5 ? 5 : 10) } : x === TODAY ? { temp: (h) => (h === 6 ? 1 : 8) } : {}) },
  spreadRange: { obs: only(YESTERDAY, inside([1, 17])) },
  spreadSun: { obs: only(YESTERDAY, { sun: (h) => (h >= 7 && h <= 17 ? 1 : 0) }) },
  spreadDew: { obs: only(YESTERDAY, { dew: "-9.0" }) },
  rainShape: { obs: only(YESTERDAY, { rain: (h) => [0, 0.5, 1.5, 3, 5, 6.5, 5.5, 2, 2.5, 1.5, 0, 0.5][h - 1] ?? 0 }) },
  sinceMax: { obs: only(YESTERDAY, inside([10, 24])) },
  sinceMin: { obs: only(YESTERDAY, inside([-4, 12])) },
  sinceRain: { obs: only(YESTERDAY, { rain: () => 5 }), past: (x) => ({ rain: +x.slice(8) % 3 ? 0 : 4 }) },
  maxFlow: { obs: (x) => ({ temp: (h) => (h === 14 ? (x < d(-5) ? 15 : 10.5 + (5 + (Date.parse(x) - Date.parse(TODAY)) / 86_400_000)) : h === 5 ? 5 : 8) }) },
  monthRainRank: { obs: (x) => ({ rain: (h) => (x >= "2026-12-01" && h === 3 ? 3 : 0) }), past: (x) => ({ rain: +x.slice(8) % 3 ? 0 : 4 }) },
};

/** アメダスの 3 時間のファイル（本物と同じ項目。露点は無い）。0:00 の記録は、前の日の締め（最高・最低と時刻は世界時、24 時間の雨）を持つ。 */
function amedasFile(obs: (date: string) => Obs, date: string, block: number, now: number) {
  const out: Record<string, unknown> = {};
  for (let i = 0; i < 18; i++) {
    const [h, m] = [block + Math.floor(i / 6), (i % 6) * 10];
    if (jst(`${date}T${p2(h)}:${p2(m)}`) > now) break;
    const mid = h === 0 && m === 0;
    const [of, hour] = mid ? [obs(addDays(date, -1)), 24] : [obs(date), h + m / 60];
    const list = Array.from({ length: 144 }, (_, k) => ({ v: of.temp((k + 1) / 6), k: k + 1 })).filter((x) => x.k / 6 <= hour + 1e-9);
    const edge = (pick: (a: number, b: number) => boolean) => list.reduce((a, b) => (pick(b.v, a.v) ? b : a), list[0]!);
    const [max, min] = [edge((a, b) => a > b), edge((a, b) => a < b)];
    const utc = (k: number) => ({ hour: (Math.floor(k / 6) + 15) % 24, minute: (k % 6) * 10 });
    const last = Math.floor(hour);
    out[`${date.replaceAll("-", "")}${p2(h)}${p2(m)}00`] = {
      prefNumber: 74, observationNumber: 182, pressure: [1014, 0], normalPressure: [1015, 0], humidity: [60, 0], visibility: [20000, 0], wind: [2, 0], windDirection: [16, 0],
      temp: [of.temp(hour), 0], maxTemp: [max.v, 0], maxTempTime: utc(max.k), minTemp: [min.v, 0], minTempTime: utc(min.k),
      precipitation1h: [last ? of.rain(last) : 0, 0], precipitation24h: [Array.from({ length: 24 }, (_, k) => of.rain(k + 1)).reduce((a, b) => a + b, 0), 0], sun1h: [last ? of.sun(last) : 0, 0],
    };
  }
  return out;
}

/** 場面の観測を、31 日前から今朝 9 時まで本物の道で貯め、札を 1 枚ずつ作る。 */
async function reached(scene: Scene): Promise<string[]> {
  const db = d1();
  const obs = (date: string): Obs => ({ ...usual, ...scene.obs?.(date) });
  await ensureDailyHistorySchema(db);
  for (const q of AMEDAS_ARRIVAL_SCHEMA) await db.prepare(q).run();
  const put = db.raw.prepare("INSERT INTO daily_history (station, date, max, min, rain, sun, row, fixed, parser, fetched_at) VALUES ('47893', ?, ?, ?, ?, ?, '{\"quality\":{}}', 1, 2, 'x')");
  db.raw.exec("BEGIN");
  // 11 月 12 日までは記録の表。そのあとは、下で貯める観測
  for (const date of daysBetween("1978-01-01", d(-32))) {
    const off = (+date.slice(0, 4) % 9) - 4; // 年ごとに −4〜+4℃ ずらす（どの年も同じ値だと、ふだんの日が「いちばん高い」になる）
    const v = { max: 15 + off, min: 5 + off, rain: 0, sun: 5, ...scene.past?.(date) };
    put.run(date, v.max, v.min, v.rain, v.sun);
  }
  db.raw.exec("COMMIT");
  const seen = async (at: string) => {
    const now = jst(at) + 10 * 60_000;
    await db.prepare("INSERT INTO amedas_arrival (point, obs_at, first_seen_at, checks) VALUES (?, ?, ?, 1)").bind(POINT, new Date(jst(at)).toISOString(), new Date(now).toISOString()).run();
    await saveRecentDays(db, null, now, async (url) => {
      const [, day, block] = /\/(\d{8})_(\d\d)\.json$/.exec(url)!;
      const text = JSON.stringify(amedasFile(obs, `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`, +block, jst(at)));
      return { ok: true, status: 200, text: async () => text };
    });
  };
  for (const date of daysBetween(d(-30), TODAY)) await seen(`${date}T00:00`);
  await seen(`${TODAY}T09:00`);
  await collectComputedItems(db, {}, [KOCHI], jst(`${TODAY}T06:00`), async (url) => {
    const q = new URL(url).searchParams;
    const date = `${q.get("year")}-${p2(+q.get("month")!)}-${p2(+q.get("day")!)}`;
    const cells = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [i + 1, { dew: obs(date).dew }]));
    return { ok: true, status: 200, text: async () => (url.includes("10min") ? tenPage(date) : hourPage(date, cells)) };
  });
  const failed: string[] = [];
  const facts = await cardFacts(db, stationIdOf("47893")!, clockOf(jst(`${TODAY}T09:20`)), (why) => failed.push(why));
  // 1 枚ずつ送る形にする（一緒に選ぶと、上限の 2 枚で落ちる。並びと上限は test/words/today-select.test.ts）
  const cards = todayCards.flatMap((make) => wiresOf(facts, [make], (why) => failed.push(why)).map((c) => c.card));
  expect(failed).toEqual([]);
  return cards;
}

describe("札の一覧の全部の札が、元の観測から端末へ送る形まで届く", () => {
  it("CR1 一覧の札の数だけ、場面がある（札を足したら、ここに場面を足す）", () => {
    expect(todayCards.map((c) => c.name).sort()).toEqual(Object.keys(SCENES).sort());
  });
  let quiet: string[];
  beforeAll(async () => {
    quiet = await reached({});
  });
  it("CR2 何もない日には、どの札も出ない（場面の札が、いつも出ている札ではないことの確かめ）", () => {
    expect(quiet).toEqual([]);
  });
  it("CR3 どの札も、その場面で届く（届かない札の名前を出す）", async () => {
    const lost: string[] = [];
    for (const [id, scene] of Object.entries(SCENES)) if (!(await reached(scene)).includes(id)) lost.push(id);
    expect(lost.map((id) => `${id} が届かない`).join("、")).toBe("");
  });
});
