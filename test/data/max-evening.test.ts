// 18 時からの最高気温の札（shared/claims/maxEvening.ts・shared/words/maxEvening.ts、12/27 渡辺さん「案の形で直す」）。
// 店の材料（日の行・時間の行・最新の 10 分の観測・気象庁の予報）から札（maxCardOf）まで通して見る。1 つ目は 12/27 高知の実際の値。
import { describe, expect, it } from "vitest";
import type { EveningWay, MaxEvening } from "../../shared/claims/maxEvening";
import type { WeatherRow } from "../../shared/types";
import { MAX_EVENING, MAX_EVENING_AGAINST, MAX_EVENING_BY_ID, MAX_EVENING_GAP, MAX_EVENING_POINT } from "../../shared/words/maxEvening";
import { sayOneOf, type WordRule } from "../../shared/words/rule";
import { maxCardOf } from "../../src/ui/todayAnswer/maxLines";
import { day, STATION } from "../support/stage2Examples";
import { fakeStore } from "../support/store";

const [D2, YDAY, TODAY, TMRW] = ["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"];
interface Scene {
  y?: number;
  /** 気象庁のその時点の最高（null なら最新の観測に無い）。 */
  seen?: number | null;
  fc?: number | null;
  next?: number;
  /** 正時の値の最大。 */
  hourly?: number;
  clock?: string;
  observedAt?: string;
  issued?: string;
  latestDate?: string;
  /** 昨日の最高が、0 時の締めの前の速報（下限）。 */
  yOpen?: true;
}
function card({ y = 9.7, seen = 8.8, fc = 8, next = 11, hourly = 8.4, clock = "18:20", observedAt = "18:10", issued = "17:00", latestDate = TODAY, yOpen }: Scene = {}) {
  const upTo = Number(observedAt.slice(0, 2));
  const hour = (date: string, n: number, temp: number) => ({ ...day(date, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
  const hours = (date: string, peak: number, to: number) => Array.from({ length: to }, (_, i) => hour(date, i + 1, i + 1 === 14 ? peak : peak - 3));
  const official = (date: string, v: number) => ({ date, weather: null, min: null, popDay: null, pop6: [], reliability: null, max: { v, from: { kind: "VPFW50", issuedAt: `${TODAY}T${issued}:00+09:00`, issueId: "x", place: "390010", placeName: "中部" } } });
  const store = fakeStore({
    days: { [D2]: day(D2, "actual", 17.6, 5, 0), [YDAY]: { ...day(YDAY, "actual", y, 1, 0), ...(yOpen ? { provider: "JMA-recent", quality: { max: "partial" } } : {}) } as WeatherRow, [TODAY]: day(TODAY, "forecast", fc ?? 8, 1, 0), [TMRW]: day(TMRW, "forecast", next, 1, 0) },
    other: "ready",
    kind: "fixed",
    fetchedAt: (d) => Date.parse(`${d}T00:00:00+09:00`) + 3 * 86_400_000,
    hours: { [TODAY]: hours(TODAY, hourly, upTo), [YDAY]: hours(YDAY, y, 24) },
    hoursAsked: [TODAY, YDAY],
    official: { ...(fc == null ? {} : { [TODAY]: official(TODAY, fc) }), [TMRW]: official(TMRW, next) },
    latest: { ...day(latestDate, "actual", 0, 0, 0), temp: 6, observedAt, soFar: { min: { v: 1, at: "06:20" }, ...(seen == null ? {} : { max: { v: seen, at: "14:50" } }) } } as unknown as WeatherRow,
  });
  return maxCardOf(store, STATION, TODAY, Date.parse(`${TODAY}T${clock}:00+09:00`));
}

describe("18 時の観測が届いたあと", () => {
  it("12/27 高知：今日の観測 8.8℃ で比べる（予報 8℃ との 3.0℃ を言わない）", () => {
    const c = card()!;
    expect(c.say).toBe("今日は昨日とほぼ同じで、明日は上がる予報");
    expect(c.basis).toEqual(["今日の最高気温は、昨日より 0.9℃ 低い（18時まで・速報値）", "明日は、今日の観測と比べた向き"]);
    expect(c.points).toEqual([
      { name: "昨日", v: 9.7, known: true },
      { name: "今日 〜18時", v: 8.8, known: true },
      { name: "明日 予報", v: 11, known: false },
    ]);
  });
  it("今日が予報ほど上がらなかった日：予報どうしなら下がるが、観測からは上がる", () => {
    expect(card({ y: 14, seen: 16, hourly: 15.8, fc: 19, next: 18 })!.say).toBe("今日は昨日より高く、明日も上がる予報");
  });
  it("今日が予報を越えた日も、明日を言う", () => {
    expect(card({ y: 12, seen: 10.2, hourly: 10, fc: 8, next: 11 })!.say).toBe("今日は昨日より低く、明日は今日とほぼ同じ予報");
  });
  it("今日の予報が無くても言う（比べに使わない）", () => {
    expect(card({ fc: null })!.say).toBe("今日は昨日とほぼ同じで、明日は上がる予報");
  });
  it("差がちょうど 1℃ は「ほぼ同じ」でない・差 0 は「昨日と同じ」・何時までかは観測の時刻", () => {
    expect(card({ y: 9.8 })!.say).toBe("今日は昨日より低く、明日は上がる予報");
    expect(card({ y: 8.8, clock: "21:05", observedAt: "20:50" })!.basis[0]).toBe("今日の最高気温は、昨日と同じ（20時まで・速報値）");
  });
});

describe("前からの札のまま", () => {
  const before = "今日は昨日より低く、明日は 3.0℃ 上がる予報";
  it.each<[string, Scene]>([
    ["18 時より前", { clock: "17:55", observedAt: "17:50" }],
    ["気象庁のその時点の最高が無い", { seen: null }],
    ["正時の値の方が高い（その時点の最高が追いついていない）", { seen: 8.2 }],
    ["最新の観測が別の日", { latestDate: YDAY }],
    ["17 時の発表が、猶予を過ぎても届いていない", { issued: "11:00" }],
  ])("%s", (_, s) => {
    const c = card(s)!;
    expect(c.say).toBe(before);
    expect(c.points![1]).toEqual({ name: "今日 予報", v: 8, known: false });
  });
  it("18 時を過ぎて 18 時の観測を待つ間は、今日の観測で比べない（前からの札は、18 時の値が要る流れを言わず昨日の行だけ）", () => {
    const c = card({ clock: "18:05", observedAt: "17:50" })!;
    expect(c).toMatchObject({ say: "昨日の最高気温は、一昨日より 7.9℃ 低かった", points: null, basis: [] });
  });
});

it("昨日の最高が下限（0 時の締めの前）なら、今日と比べない", () => {
  expect(card({ yOpen: true })!.points).toBeNull();
});

describe("言葉", () => {
  const state = (today: EveningWay, tomorrow: EveningWay): MaxEvening => ({ station: STATION, baseDate: TODAY, today, tomorrow, gap: { way: "lower", by: 0.9 }, upTo: 18, values: { yesterday: 9.7, today: 8.8, tomorrow: 11 } });
  const ids = MAX_EVENING.map((r) => r.id);
  const say = (i: MaxEvening, base = TODAY) => {
    const r = sayOneOf(ids, MAX_EVENING_BY_ID, i, { baseDate: base });
    return r.kind === "accepted" ? r.text : null;
  };
  it.each<[EveningWay, EveningWay, string]>([
    ["up", "up", "今日は昨日より高く、明日も上がる予報"],
    ["up", "down", "今日は昨日より高く、明日は下がる予報"],
    ["up", "same", "今日は昨日より高く、明日は今日とほぼ同じ予報"],
    ["down", "up", "今日は昨日より低く、明日は上がる予報"],
    ["down", "down", "今日は昨日より低く、明日も下がる予報"],
    ["down", "same", "今日は昨日より低く、明日は今日とほぼ同じ予報"],
    ["same", "up", "今日は昨日とほぼ同じで、明日は上がる予報"],
    ["same", "down", "今日は昨日とほぼ同じで、明日は下がる予報"],
    ["same", "same", "今日は昨日とほぼ同じで、明日もほぼ同じ予報"],
  ])("%s・%s", (a, b, want) => {
    const i = state(a, b);
    expect(say(i)).toBe(want);
    expect(ids.filter((id) => sayOneOf([id], MAX_EVENING_BY_ID, i, { baseDate: TODAY }).kind === "accepted")).toHaveLength(1);
  });
  it("条件を 1 つずつ外すと、その条件が止めていた文が通る", () => {
    const off = (r: WordRule<MaxEvening>, c: string) => new Map([[r.id, { ...r, conditions: r.conditions.map((x) => (x.id === c ? { ...x, evaluate: () => "satisfied" as const } : x)) }]]);
    const passes = (r: WordRule<MaxEvening>, rules: ReadonlyMap<string, WordRule<MaxEvening>>, i: MaxEvening, base = TODAY) => sayOneOf([r.id], rules, i, { baseDate: base }).kind === "accepted";
    const other = (w: EveningWay): EveningWay => (w === "up" ? "down" : "up");
    for (const r of MAX_EVENING) {
      const [a, b] = r.id.split(".").slice(-2) as [EveningWay, EveningWay];
      for (const [c, i, base] of [[`today.${a}`, state(other(a), b), TODAY], [`tomorrow.${b}`, state(a, other(b)), TODAY], ["day.base", state(a, b), TMRW]] as const) {
        expect(passes(r, MAX_EVENING_BY_ID, i, base), `${r.id} ${c}`).toBe(false);
        expect(passes(r, off(r, c), i, base), `${r.id} ${c}`).toBe(true);
      }
    }
    for (const r of [...MAX_EVENING_GAP, ...MAX_EVENING_AGAINST, ...MAX_EVENING_POINT]) expect(passes(r, MAX_EVENING_BY_ID, state("up", "up"), TMRW), r.id).toBe(false);
  });
});
