// 体感を比べる API（worker/src/answers/feelCompare.ts）と、今日の 1 時間ごとの決まり（shared/dayHours.ts）。設計書の 8 章の試験。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { feelFlowsOf } from "../shared/claims/feelFlow";
import { type FeelBand, FACTORS, FEEL_COMPARE_VERSION, FEEL_REASON_LINES, feelPairOf, feelReasonOf, feelStepsOf, type FeelToday, isGap } from "../shared/claims/feelReason";
import { versionOf } from "../shared/computedItems";
import { addDays } from "../shared/dates";
import { dayHoursOf } from "../shared/dayHours";
import type { WeatherRow } from "../shared/types";
import { feelAskOf, feelCompareAnswer, type FeelCompareBody, feelPairAnswer, feelPairAskOf, type FeelSources, feelTodayAnswer } from "../worker/src/answers/feelCompare";

const KOCHI = "47893";
const TODAY = "2026-11-26";
const YESTERDAY = addDays(TODAY, -1);
type Over = Partial<Record<string, unknown>>;
const rows = (date: string, over: (n: number) => Over = () => ({}), hours = Array.from({ length: 24 }, (_, i) => i + 1)): WeatherRow[] =>
  hours.map((n) => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 13, humidity: 50, wind: 3, rain: 0, sun: n > 7 && n < 17 ? 1 : null, ...over(n) }) as WeatherRow);
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const at = (h: number, m = 5) => Date.parse(`${TODAY}T00:00:00+09:00`) + h * 3_600_000 + m * 60_000;
const none = () => Promise.reject(new Error("読まないはず"));
const sources = (over: Partial<FeelSources> = {}): FeelSources => ({
  table: async (date) => ({ date, rows: rows(date), fixed: true }),
  recent: none,
  current: none,
  forecast: none,
  ...over,
});
const query = (base: string, target: string, station = KOCHI) => feelAskOf(new URLSearchParams({ station, base, target }), TODAY);
const ask = async (base: string, target: string, src: FeelSources, now = at(20)) => {
  const q = query(base, target);
  if (typeof q === "string") throw new Error(q);
  return feelCompareAnswer(q, src, TODAY, now);
};
const answered = (b: FeelCompareBody) => {
  if ("refused" in b) throw new Error(b.refused);
  return b;
};
const cloudy = (n: number) => (n > 7 && n < 17 ? { sun: 0, temp: 12, wind: 5, humidity: 60 } : { temp: 12, wind: 5, humidity: 60 });
const PAST: [string, string] = ["2026-11-10T11-15", "2026-11-11T11-15"];

describe("答え", () => {
  it("4 つの数の合計が、体感の差に一致する。同じ値どうしは、日差しのほかは 0", async () => {
    const src = sources({ table: async (date) => ({ date, rows: rows(date, date === "2026-11-11" ? cloudy : undefined), fixed: true }) });
    const { body, fixed } = await ask(...PAST, src);
    const b = answered(body);
    for (const side of [b.open, b.shade]) expect(FACTORS.reduce((s, f) => s + side.parts[f], 0)).toBeCloseTo(side.total, 9);
    expect(b.used).toEqual([12, 13, 14, 15]);
    expect(b.values.sunHours).toEqual([4, 0]);
    expect(b.values.temp).toEqual([13, 12]);
    expect([fixed, b.forecast, b.usedForecast]).toEqual([true, false, false]);
    const same = answered((await ask(...PAST, sources())).body);
    expect([same.shade.parts.temp, same.shade.parts.wind, same.shade.parts.humidity]).toEqual([0, 0, 0]);
    expect(same.open.say).toEqual({ kind: "same" });
  });
  it("札が画面で計算した答えと、どの時間帯も同じ（観測だけの時間も、予報の入る時間も）", async () => {
    const seen = rows(TODAY, cloudy, upTo(13));
    const coming = rows(TODAY, (n) => ({ ...cloudy(n), type: "forecast", temp: 18 }));
    const src = sources({ current: async () => seen, forecast: async () => coming });
    const card = feelReasonOf(KOCHI, TODAY, rows(YESTERDAY), [...seen, ...coming.filter((r) => r.n > 13)])!;
    const bands = card.bands.filter((b): b is FeelBand => !isGap(b));
    expect(bands).toHaveLength(7);
    expect(new Set(bands.map((b) => b.forecast))).toEqual(new Set([true, false]));
    for (const b of bands) {
      const { open, shade, forecast } = answered((await ask(`${YESTERDAY}T${b.from}-${b.to}`, `${TODAY}T${b.from}-${b.to}`, src, at(13))).body);
      const of = ({ total, parts, say }: FeelBand["sun"]) => ({ total, parts, say });
      expect({ open, shade, forecast }).toEqual({ open: of(b.sun), shade: of(b.shade), forecast: b.forecast });
    }
  });
  it("札 1 枚分の答えは、昨日との比べも 1 つ前の時間との比べも、同じ行から画面で作っていた物と同じ。過ぎて届いていない時刻を予報で埋めない", async () => {
    const seen = rows(TODAY, cloudy, upTo(12));
    const coming = rows(TODAY, (n) => ({ ...cloudy(n), type: "forecast", temp: 18 }));
    const src = sources({ current: async () => seen, forecast: async () => coming });
    const joined = [...seen, ...coming.filter((r) => r.n > 13)];
    const yesterday = feelReasonOf(KOCHI, TODAY, rows(YESTERDAY), joined)!;
    const flow = feelFlowsOf({ station: KOCHI, base: YESTERDAY, target: TODAY, before: rows(YESTERDAY), after: joined }, yesterday);
    expect(await feelTodayAnswer(src, TODAY, at(13))).toEqual({ version: FEEL_COMPARE_VERSION, station: KOCHI, today: TODAY, yesterday, flow, cozy: null, previous: feelStepsOf(KOCHI, TODAY, rows(YESTERDAY), joined) });
    await expect(feelTodayAnswer(sources({ current: async () => seen, forecast: () => Promise.reject(new Error("予報を取れない")) }), TODAY, at(13))).rejects.toThrow("予報を取れない");
  });
  it("値の欠けた時刻は使わず、使った時刻の一覧に出る", async () => {
    const src = sources({ table: async (date) => ({ date, rows: rows(date, (n) => (n === 13 && date === "2026-11-11" ? { wind: null } : {})), fixed: true }) });
    expect(answered((await ask(...PAST, src)).body).used).toEqual([12, 14, 15]);
  });
  it("値の欠けた予報の時刻があっても、予報が入ることは消えない。要因は言わない", async () => {
    const coming = rows(TODAY, (n) => ({ type: "forecast", temp: n === 15 ? null : 5 }));
    const src = sources({ current: async () => rows(TODAY, () => ({ temp: 5 }), upTo(14)), forecast: async () => coming });
    const b = answered((await ask(`${YESTERDAY}T11-15`, `${TODAY}T11-15`, src, at(14))).body);
    expect([b.used, b.forecast, b.usedForecast]).toEqual([[12, 13, 14], true, false]);
    expect(b.open.say.kind).toBe("change");
  });
});

describe("断る", () => {
  it("入口：地点・日付・時間の範囲・許した比べ方", () => {
    const ok = `${YESTERDAY}T11-15`;
    expect(query(ok, `${TODAY}T11-15`)).toMatchObject({ base: { date: YESTERDAY, from: 11, to: 15 } });
    expect(query(ok, `${TODAY}T11-15`, "47662")).toContain("高知");
    for (const bad of ["2026-02-30T11-15", "2026-11-26T15-11", "2026-11-26T11-25", "2026-11-26T11-11", "2026-11-26", ""]) expect(query(ok, bad), bad).toContain("指定が正しくありません");
    expect(query(ok, "2027-11-26T11-15")).toContain("範囲の外");
    expect(query(ok, `${YESTERDAY}T11-15`)).toContain("違う日の同じ時間だけ");
    expect(query(ok, `${TODAY}T11-16`)).toContain("違う日の同じ時間だけ");
  });
  it("風速計の移設をまたぐ日は、値が欠けていても先に断る。比べる時間が全部予報なら比べる", async () => {
    const before = "2023-03-01T11-15";
    const empty = sources({ table: async (date) => ({ date, rows: rows(date, () => ({ temp: null })), fixed: true }) });
    expect((await ask(before, "2023-03-02T11-15", empty)).body).toMatchObject({ refused: "gauge" });
    const src = sources({ forecast: async () => rows(addDays(TODAY, 1), () => ({ type: "forecast" })) });
    expect(answered((await ask(before, `${addDays(TODAY, 1)}T11-15`, src)).body).usedForecast).toBe(true);
  });
  it("元の時間に予報が入れば、予報の値が無くても断る", async () => {
    const src = sources({ current: async () => rows(TODAY, undefined, upTo(14)), forecast: async () => rows(addDays(TODAY, 1), () => ({ type: "forecast" })) });
    expect((await ask(`${TODAY}T11-15`, `${addDays(TODAY, 1)}T11-15`, src, at(14))).body).toMatchObject({ refused: "baseForecast" });
  });
  it("そろう時刻が半分に満たなければ「値が足りない」。取れなかったときは、足りないと言わずに投げる", async () => {
    const thin = sources({ table: async (date) => ({ date, rows: rows(date, (n) => (n > 12 ? { humidity: null } : {})), fixed: true }) });
    expect((await ask(...PAST, thin)).body).toMatchObject({ refused: "few" });
    await expect(ask(...PAST, sources({ table: async (date) => ({ date, rows: [], fixed: false, error: "取得に失敗しました。" }) }))).rejects.toThrow("取得に失敗しました。");
  });
  it("別の日の行と、2 つある時刻は使わない", async () => {
    const other = sources({ table: async (date) => ({ date, rows: rows("2026-11-01"), fixed: true }) });
    expect((await ask(...PAST, other)).body).toMatchObject({ refused: "few" });
    const twice = sources({ table: async (date) => ({ date, rows: [...rows(date), ...rows(date, undefined, [12])], fixed: true }) });
    expect(answered((await ask(...PAST, twice)).body).used).toEqual([13, 14, 15]);
  });
});

describe("選んだ 2 日の札の答え（/api/feel-pair）", () => {
  const windy = (n: number) => ({ temp: 15, wind: 9, sun: n > 7 && n < 17 ? 1 : null });
  const pair = (base: string, target: string, src: FeelSources, now = at(20)) => feelPairAnswer({ base, target }, src, TODAY, now);
  it("前年の同じ日と：どの時間帯も /api/feel-compare と同じ答えで、昨日を選べば今日のページの札と同じ", async () => {
    const [base, target] = ["2025-11-10", "2026-11-10"];
    const src = sources({ table: async (date) => ({ date, rows: rows(date, date === target ? windy : undefined), fixed: true }) });
    const { body, fixed } = await pair(base, target, src);
    expect([body.base, body.target, body.refused, fixed]).toEqual([base, target, null, true]);
    const bands = body.reason!.bands.filter((b): b is FeelBand => !isGap(b));
    expect(bands).toHaveLength(7);
    for (const b of bands) {
      const one = answered((await ask(`${base}T${b.from}-${b.to}`, `${target}T${b.from}-${b.to}`, src)).body);
      expect([b.sun.total, b.sun.say, b.shade.total]).toEqual([one.open.total, one.open.say, one.shade.total]);
      expect(b.over).toBe(true);
    }
    const noon = bands.find((b) => b.id === "noon")!;
    expect(noon.sun.say).toMatchObject({ kind: "against", way: "colder", by: "wind" });
    const now = sources({ current: async () => rows(TODAY, windy) });
    // 前の日との比べ（「日ごと」）だけ、1 つ前の時間との比べも付き、どちらも今日のページの札と同じ
    const card = await feelTodayAnswer(now, TODAY, at(24));
    expect((await pair(YESTERDAY, TODAY, now, at(24))).body).toMatchObject({ reason: card.yesterday, previous: card.previous, flow: card.flow });
    expect(card.previous).not.toBeNull();
    expect(card.flow).not.toBeNull();
    expect([body.previous, body.flow]).toEqual([null, null]);
  });
  it("比べられないときは、わけを返す。読めなかったときは、わけにせず投げる", async () => {
    expect((await pair("2023-03-01", "2026-11-10", sources())).body).toMatchObject({ reason: null, refused: "gauge" });
    const ahead = addDays(TODAY, 1);
    const coming = sources({ current: async () => rows(TODAY), forecast: async () => rows(ahead, () => ({ type: "forecast" })) });
    expect((await pair(ahead, TODAY, coming, at(24))).body).toMatchObject({ reason: null, refused: "baseForecast" });
    const thin = sources({ table: async (date) => ({ date, rows: rows(date, () => ({ humidity: null })), fixed: true }) });
    expect((await pair("2025-11-10", "2026-11-10", thin)).body).toMatchObject({ reason: null, refused: "few" });
    await expect(pair("2025-11-10", "2026-11-10", sources({ table: async (date) => ({ date, rows: [], fixed: false, error: "取得に失敗しました。" }) }))).rejects.toThrow("取得に失敗しました。");
  });
  it("一部の時間帯だけ比べられないときは、その行だけ空ける", () => {
    const [base, target] = ["2026-11-10", "2026-11-11"];
    const r = feelPairOf(KOCHI, base, target, rows(base), rows(target, (n) => (n > 11 && n < 16 ? { wind: null } : {})));
    if ("refused" in r) throw new Error(r.refused);
    expect(r.bands.filter(isGap)).toEqual([{ id: "noon", from: 11, to: 15, gap: true }]);
  });
  it("入口：地点・実在する日・違う日だけ", () => {
    const q = (base: string, target: string, station = KOCHI) => feelPairAskOf(new URLSearchParams({ station, base, target }), TODAY);
    expect(q("2025-11-10", "2026-11-10")).toEqual({ base: "2025-11-10", target: "2026-11-10" });
    expect(q("2025-11-10", "2026-11-10", "47662")).toContain("高知");
    for (const bad of ["2026-02-30", "2026-11-10T1-2", ""]) expect(q(bad, "2026-11-10"), bad).toContain("指定が正しくありません");
    expect(q("2026-11-10", "2026-11-10")).toContain("違う日");
    expect(q("2025-11-10", "2027-11-10")).toContain("範囲の外");
  });
});

describe("元の観測", () => {
  it("昨日の表がまだ出ていない時刻だけ、速報で読む。その答えは端に置かない", async () => {
    const src = sources({
      table: async (date) => ({ date, rows: rows(date, (n) => (n > 13 ? { temp: null, unpublished: ["temp"] } : {})), fixed: true }),
      recent: async (date) => rows(date, () => ({ temp: 20 })),
      current: async () => rows(TODAY),
    });
    const { body, fixed } = await ask(`${YESTERDAY}T11-15`, `${TODAY}T11-15`, src);
    expect(answered(body).values.temp[0]).toBe((13 + 13 + 20 + 20) / 4);
    expect(fixed).toBe(false);
  });
});

describe("e2e の作りものの答え", () => {
  it("版と、欄の名前が、今の答えと同じ", async () => {
    const made = JSON.parse(readFileSync("e2e/feel-today.json", "utf8")) as FeelToday;
    const real = await feelTodayAnswer(sources({ current: async () => rows(TODAY) }), TODAY, at(24));
    const names = (v: unknown): string[] => (v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [k, ...names(x)]) : []);
    const band = (a: FeelToday, of: "yesterday" | "previous") => {
      const b = a[of]!.bands.find((x): x is FeelBand => !isGap(x))!;
      return [...new Set(names({ ...b, sun: { ...b.sun, say: null }, shade: { ...b.shade, say: null } }))].sort();
    };
    expect(made.version).toBe(real.version);
    expect(Object.keys(made).sort()).toEqual(Object.keys(real).sort());
    for (const of of ["yesterday", "previous"] as const) {
      expect(Object.keys(made[of]!).sort()).toEqual(Object.keys(real[of]!).sort());
      expect(band(made, of)).toEqual(band(real, of));
    }
  });
});

describe("過ぎた時間帯か（一言が「感じられたはず」になる）", () => {
  it("終わりの時刻か、その後の観測が届いていれば過ぎた。予報が入る・まだ観測の無い時間帯は過ぎていない", async () => {
    const coming = rows(TODAY, () => ({ type: "forecast" }));
    const over = async (now: number, seen = rows(TODAY, () => ({}), upTo(now))) => {
      const a = await feelTodayAnswer(sources({ current: async () => seen, forecast: async () => coming }), TODAY, at(now));
      return (["yesterday", "previous"] as const).map((k) => a[k]!.bands.flatMap((b) => (!isGap(b) && b.over ? [b.id] : [])).join(" "));
    };
    expect(await over(11)).toEqual(["predawn morning forenoon", "predawn morning forenoon"]);
    expect(await over(12)).toEqual(["predawn morning forenoon", "predawn morning forenoon"]);
    // 終わりの 11 時が抜けても、12 時の観測があれば過ぎている
    expect((await over(12, rows(TODAY, () => ({}), upTo(12).filter((n) => n !== 11))))[0]).toBe("predawn morning forenoon");
  });
});

describe("版", () => {
  // 落ちたら：shared/claims/feelReason.ts の FEEL_COMPARE_VERSION を 1 つ上げてから、ここを新しい版の値に書き替える。
  // 版だけが、端末と端に残った前の答えを使わせない（上げ忘れると、前の形の答えを新しい札が描いて落ちる）。
  it("答えの欄・式・言えるかの線が変わったら、版も上げる", async () => {
    const mixed = sources({ current: async () => rows(TODAY, cloudy, upTo(13)), forecast: async () => rows(TODAY, (n) => ({ ...cloudy(n), type: "forecast", temp: n > 16 && n < 21 ? null : 18 })) });
    const answer = await feelTodayAnswer(mixed, TODAY, at(13));
    const names = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) names.add(k), walk(x);
    };
    walk(answer);
    expect({ version: FEEL_COMPARE_VERSION, formula: versionOf("utci.open"), lines: FEEL_REASON_LINES, names: [...names].sort().join(" ") }).toEqual({
      version: 6,
      formula: "utci.1 wind10.1 sunwarm.1",
      lines: { same: 2, slight: 3, margin: 1, other: 0.5, flatTemp: 1, hours: 0.5, hot: 25, cool: 20, eased: 9 },
      names: "after band bands base before by contrast cozy felt flatTemp flow forecast from gap head humidity id kind lead noBeam only over parts previous reach say shade slight station sun temp to today total values version way wind yesterday",
    });
  });
});

describe("今日の 1 時間ごと", () => {
  it("5 つの状態のどれか 1 つに決める", () => {
    const seen = rows(TODAY, (n) => (n === 2 ? { temp: null } : {}), [1, 2]);
    const coming = rows(TODAY, () => ({ type: "forecast" }), [1, 2, 3, 4]);
    const hours = dayHoursOf(TODAY, seen, coming, at(3), (r) => r.temp != null);
    expect(hours.slice(0, 5).map((h) => h.state)).toEqual(["observed", "missing", "waiting", "forecast", "none"]);
    expect(hours.slice(0, 5).map((h) => h.row?.type ?? null)).toEqual(["actual", "actual", null, "forecast", "forecast"]);
    expect(hours[4]!.row!.temp).toBeUndefined();
  });
  it("時刻ちょうどからは過ぎた時刻で、1 ミリ秒前まではこれから", () => {
    const state = (now: number) => dayHoursOf(TODAY, [], rows(TODAY, () => ({ type: "forecast" })), now, () => true)[2]!.state;
    expect([state(at(3, 0) - 1), state(at(3, 0))]).toEqual(["forecast", "waiting"]);
  });
});
