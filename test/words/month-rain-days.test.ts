// 今月の雨の日の札の言葉（shared/words/monthRainDays.ts、12/19 外部設計レビュー 第 2 版）：組の差の答えから主文を 1 つ選ぶ。
// 入力は本物の入口 pairDiffOf で作る（手で書いた答えを信じない）。答えの数は手で数えた（雨の日の並びを書き、その数を期待に書く）。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { PREV_SAME_WEEKDAY } from "../../shared/prevYear";
import type { WeatherRow } from "../../shared/types";
import { judgeWord, sayOneOf } from "../../shared/words/rule";
import { MONTH_RAIN_BY_ID, MONTH_RAIN_MAIN, MONTH_RAIN_MIN_DIFF, MONTH_RAIN_MIN_PAIRS, MONTH_RAIN_WORDS, type MonthRainInput, SAME_WEEKDAY_DAYS } from "../../shared/words/monthRainDays";
import { type AggDay, pairDiffOf } from "../../shared/wpe/publicPeriod";

const ST = "47893";
const row = (date: string, rain: number | null, q: Record<string, string> = {}) => ({ date, n: +date.slice(8), type: "actual", provider: "JMA", raw: {}, quality: q, temp: 10, max: 15, min: 5, rain, sun: 5 }) as unknown as WeatherRow;
/** 今月の 1 日〜昨日（today の前の日まで）。 */
const daysTo = (today: string) => {
  const out: string[] = [];
  for (let d = `${today.slice(0, 8)}01`; d < today; d = addDays(d, 1)) out.push(d);
  return out;
};
const back = (d: string) => addDays(d, -SAME_WEEKDAY_DAYS);
const after = (d: string) => Date.parse(`${addDays(d, 3)}T00:00:00+09:00`);
type Cell = number | null | "ins";
/** 雨の量の並び（今年・前年）から入力を作る。null は値が無い日、"ins" は資料不足。 */
function inputOf(today: string, a: Cell[], b: Cell[], o: { provisional?: string[]; fetched?: (d: string) => number; partner?: string; bShift?: number } = {}): MonthRainInput {
  const da = daysTo(today);
  const db = da.map((d) => addDays(d, -(o.bShift ?? SAME_WEEKDAY_DAYS)));
  const day = (d: string, v: Cell): AggDay => ({ date: d, row: v === "ins" ? row(d, 3, { rain: "insufficient" }) : row(d, v), fixed: !(o.provisional ?? []).includes(d), fetchedAt: (o.fetched ?? after)(d) });
  const A = da.map((d, i) => day(d, i < a.length ? a[i]! : 0));
  const B = db.map((d, i) => day(d, i < b.length ? b[i]! : 0));
  const fr = (ds: string[]) => ({ from: ds[0]!, to: addDays(ds[ds.length - 1]!, 1) });
  const r = pairDiffOf("period.rainDays", ST, { a: A, b: B }, { a: fr(da), b: fr(db) }, { now: `${addDays(today, 3)}T12:00:00+09:00` });
  if (!r.result || !("d" in r.result)) throw new Error(JSON.stringify(r));
  const partial = [...r.result.used.a, ...r.result.used.b].filter((d) => ((o.fetched ?? after)(d) ?? 0) < Date.parse(`${addDays(d, 1)}T00:00:00+09:00`));
  return { meaning: "period.rainDays", where: ST, plan: { partner: o.partner ?? "sameWeekday", a: da, b: db }, pair: r.result, partial };
}
const say = (i: MonthRainInput, base = "2026-12-19") => sayOneOf(MONTH_RAIN_MAIN, MONTH_RAIN_BY_ID, i, { baseDate: base });
const textOf = (i: MonthRainInput, base?: string) => {
  const r = say(i, base);
  return r.kind === "accepted" ? r.text : null;
};
/** 18 日の並び。1 が雨の日（1 mm 以上）。 */
const pat = (s: string): Cell[] => [...s].map((ch) => (ch === "1" ? 5 : ch === "h" ? 0.5 : ch === "x" ? null : ch === "i" ? "ins" : 0));
const FEW_A = "001000001000000100"; // 3 日
const FEW_B = "100110010010100110"; // 8 日
const MANY_A = "110010110010100110"; // 9 日
const MANY_B = "001000100001000100"; // 4 日

describe("主文（欠けの無いとき）", () => {
  it("T1 少ない：3 日と 8 日", () => {
    expect(textOf(inputOf("2026-12-19", pat(FEW_A), pat(FEW_B)))).toBe("今月、雨が降ったのはまだ 3 日。前年の同じころは 8 日でした");
  });
  it("T1 多い：9 日と 4 日", () => {
    expect(textOf(inputOf("2026-12-19", pat(MANY_A), pat(MANY_B)))).toBe("今月はもう 9 日雨が降りました。前年の同じころは 4 日でした");
  });
  it("T2 境目：差 ±3 で出て、±2 で出ない", () => {
    expect(textOf(inputOf("2026-12-19", pat("111000000000000000"), pat("000000000000000000")))).not.toBeNull();
    expect(textOf(inputOf("2026-12-19", pat("110000000000000000"), pat("000000000000000000")))).toBeNull();
    expect(textOf(inputOf("2026-12-19", pat("000000000000000000"), pat("111000000000000000")))).not.toBeNull();
    expect(textOf(inputOf("2026-12-19", pat("000000000000000000"), pat("110000000000000000")))).toBeNull();
    expect(MONTH_RAIN_MIN_DIFF).toBe(3);
  });
  it("T2・T27 月の初め：比べられた日が 5 日なら差 3 でも出ず、6 日なら出る", () => {
    expect(textOf(inputOf("2026-12-06", pat("11100"), pat("00000")), "2026-12-06")).toBeNull();
    expect(textOf(inputOf("2026-12-07", pat("111000"), pat("000000")), "2026-12-07")).not.toBeNull();
    expect(MONTH_RAIN_MIN_PAIRS).toBe(6);
  });
  it("T15 0・0.5 mm は数えず、1.0 mm だけ数える", () => {
    const i = inputOf("2026-12-19", [1.0, 0.5, 0, 0.9, 1.0, 1.0, ...Array(12).fill(0)], Array(18).fill(0.5));
    expect([i.pair.a, i.pair.b]).toEqual([3, 0]);
    expect(i.pair.counted!.a).toEqual(["2026-12-01", "2026-12-05", "2026-12-06"]);
  });
});

describe("欠けのあるとき（MR-01）", () => {
  it("T11・T12 前年の側だけ欠けた日は、今年が雨でも両側から外れ、主文は比べられた日に限る", () => {
    const a = pat("101000001000000100"); // 12/3 が雨、合わせて 4 日
    const b = pat("10x110010010100110"); // 前年の 3 つ目（12/3 の相手）が欠け、ほかで 8 日
    const i = inputOf("2026-12-19", a, b);
    expect([i.pair.pairs, i.pair.expected, i.pair.a, i.pair.b]).toEqual([17, 18, 3, 8]);
    expect(i.pair.counted!.a).not.toContain("2026-12-03");
    const r = say(i);
    expect(r.kind === "accepted" && r.text).toBe("比べられた 17 日では、雨の日は今年 3 日、前年 8 日でした");
    expect(r.kind === "accepted" && r.bindings.note).toBe("12/1〜12/18 のうち 1 日は記録を比べられないので外しました");
    expect(r.kind === "accepted" && String(r.bindings.speech)).toContain("比べられない日：12/3");
  });
  it("資料不足の日も比べられない日（両側から外す）", () => {
    const i = inputOf("2026-12-19", pat("i01000001000000100"), pat(FEW_B));
    expect(i.pair.pairs).toBe(17);
  });
  it("T13 9 組中 1 組の欠けは出ない（10% の線で組が足りない）", () => {
    const da = daysTo("2026-12-10");
    expect(da.length).toBe(9);
    expect(() => inputOf("2026-12-10", pat("x11100000"), pat("000000000"))).toThrow();
  });
  it("T14 10 組中 1 組の欠けは、ほかの条件を満たせば出る", () => {
    const i = inputOf("2026-12-11", pat("x111000000"), pat("0000000000"));
    expect([i.pair.pairs, i.pair.expected]).toEqual([9, 10]);
    expect(textOf(i, "2026-12-11")).toBe("比べられた 9 日では、雨の日は今年 3 日、前年 0 日でした");
  });
  it("T25 比べられない組の値だけ変えても a・b・d は変わらない", () => {
    const x = inputOf("2026-12-19", pat("101000001000000100"), pat("10x110010010100110"));
    const y = inputOf("2026-12-19", pat("10h000001000000100"), pat("10x110010010100110"));
    expect([x.pair.a, x.pair.b, x.pair.d]).toEqual([y.pair.a, y.pair.b, y.pair.d]);
  });
});

describe("速報と途中の値（MR-04）", () => {
  it("T6 速報の日を使えば（速報値を含む）", () => {
    const i = inputOf("2026-12-19", pat(FEW_A), pat(FEW_B), { provisional: ["2026-12-18"] });
    expect(textOf(i)).toBe("今月、雨が降ったのはまだ 3 日。前年の同じころは 8 日でした（速報値を含む）");
  });
  it("T17 その日の途中で受け取った行を使ったら札にしない", () => {
    const i = inputOf("2026-12-19", pat(FEW_A), pat(FEW_B), { fetched: (d) => (d === "2026-12-18" ? Date.parse("2026-12-18T15:00:00+09:00") : after(d)) });
    expect(i.partial).toEqual(["2026-12-18"]);
    expect(textOf(i)).toBeNull();
  });
  it("T16 速報の 0.5 mm が 1.0 mm に直ると、数・文・数えた日が同じ答えから一緒に変わる", () => {
    const a0 = pat(FEW_A);
    const a1 = [...a0];
    a1[17] = 1.0;
    const [x, y] = [inputOf("2026-12-19", a0, pat(FEW_B)), inputOf("2026-12-19", a1, pat(FEW_B))];
    expect([x.pair.a, y.pair.a]).toEqual([3, 4]);
    expect(y.pair.counted!.a).toContain("2026-12-18");
    const r = say(y);
    expect(r.kind === "accepted" && r.text).toContain("まだ 4 日");
    expect(r.kind === "accepted" && String(r.bindings.speech)).toContain("12/18");
  });
});

describe("前年の同じ曜日（MR-02）", () => {
  it("364 日は prevYear の PREV_SAME_WEEKDAY と同じ", () => {
    expect(SAME_WEEKDAY_DAYS).toBe(PREV_SAME_WEEKDAY);
  });
  it("前年の期間は計画の日から言う：2026 年 12 月は 2025-12-02〜", () => {
    const r = say(inputOf("2026-12-19", pat(FEW_A), pat(FEW_B)));
    expect(r.kind === "accepted" && r.bindings.basis).toBe("今年 12/1〜12/18 と、前年の同じ曜日 12/2〜12/19（2025 年）");
  });
  it("T18 うるう日をはさむと 2 日ずれる（2028-03-01 の相手は 2027-03-03）", () => {
    expect(back("2028-03-01")).toBe("2027-03-03");
    const i = inputOf("2028-03-10", pat("111000000"), pat("000000000"));
    const r = say(i, "2028-03-10");
    expect(r.kind === "accepted" && r.bindings.basis).toBe("今年 3/1〜3/9 と、前年の同じ曜日 3/3〜3/11（2027 年）");
  });
  it("T19 前年の期間が次の月に及んでも切らない（うるう年の 3/30 の相手は前年の 4/1）", () => {
    const i = inputOf("2028-03-31", pat("111" + "0".repeat(27)), pat("0".repeat(30)));
    expect(i.plan.b[29]).toBe("2027-04-01");
    expect(i.pair.expected).toBe(30);
    expect(textOf(i, "2028-03-31")).not.toBeNull();
  });
  it("相手が 364 日前でなければ言わない（前年の同じ日付の組を渡しても断る）", () => {
    const i = inputOf("2026-12-19", pat(FEW_A), pat(FEW_B), { bShift: 365, partner: "sameDate" });
    expect(textOf(i)).toBeNull();
  });
});

describe("基準日（T24）", () => {
  it("過去の基準日でも、その日の月の 1 日〜前の日を言う（今の時計に依らない）", () => {
    const i = inputOf("2026-11-25", pat("111100000000000000000000"), pat("0".repeat(24)));
    const r = say(i, "2026-11-25");
    expect(r.kind === "accepted" && r.bindings.note).toBe("11/1〜11/24 の 24 日で比べています");
  });
  it("基準日が期間とずれていれば言わない", () => {
    expect(textOf(inputOf("2026-12-19", pat(FEW_A), pat(FEW_B)), "2026-12-20")).toBeNull();
  });
});

describe("言わないこと（T8）", () => {
  it("主文・添える行・読み上げに「雨が無い」「雨なし」「平年」が出ない", () => {
    for (const r of MONTH_RAIN_WORDS) for (const t of Object.values(r.forms)) expect(t).not.toMatch(/雨が無い|雨なし|平年/);
    const z = say(inputOf("2026-12-19", pat("0".repeat(18)), pat(FEW_B)));
    expect(z.kind === "accepted" && String(z.bindings.speech)).toContain("1 mm 以上の日はありませんでした");
  });
});

describe("条件を外すと誤りが出る（T7）", () => {
  // 本物の成り立つ日と、条件を 1 つだけ崩した入力。各条件について、外すと崩した入力で言葉が出てしまう（＝その条件だけが止めている）。
  const good = inputOf("2026-12-19", pat(FEW_A), pat(FEW_B));
  const broken: Record<string, MonthRainInput> = {
    meaning: { ...good, meaning: "period.rainTotal" },
    frame: good,
    partner: { ...good, plan: { ...good.plan, partner: "sameDate" } },
    pairs: inputOf("2026-12-06", pat("00000"), pat("11100")),
    counted: { ...good, pair: { ...good.pair, counted: { a: good.pair.counted!.a.slice(1), b: good.pair.counted!.b } } },
    complete: { ...good, partial: ["2026-12-18"] },
  };
  const ctx = (id: string) => ({ baseDate: id === "pairs" ? "2026-12-06" : id === "frame" ? "2026-12-20" : "2026-12-19" });
  for (const [id, bad] of Object.entries(broken)) {
    it(`${id}：崩した入力では言わず、${id} を外すと言ってしまう`, () => {
      const r = MONTH_RAIN_WORDS.find((w) => judgeWord(w, bad, ctx(id)).each[id] === "violated");
      expect(r, `${id} で止まる言葉`).toBeDefined();
      expect(MONTH_RAIN_WORDS.every((w) => judgeWord(w, bad, ctx(id)).verdict !== "satisfied")).toBe(true);
      const without = { ...r!, conditions: r!.conditions.filter((x) => x.id !== id) };
      expect(judgeWord(without, bad, ctx(id)).verdict).toBe("satisfied");
    });
  }
  it("主文は条件で排他（どの入力でも 2 つ以上成り立たない）", () => {
    for (const i of [good, inputOf("2026-12-19", pat(MANY_A), pat(MANY_B)), inputOf("2026-12-11", pat("x111000000"), pat("0000000000"))])
      expect(MONTH_RAIN_WORDS.filter((w) => judgeWord(w, i, { baseDate: i.plan.a.length === 10 ? "2026-12-11" : "2026-12-19" }).verdict === "satisfied").length).toBe(1);
  });
});

describe("札の一言（lead・leadWord・scope、12/19 見本 第 3 版）", () => {
  const acc = (i: MonthRainInput) => {
    const r = say(i);
    if (r.kind !== "accepted") throw new Error(r.kind);
    return r;
  };
  it("少ない・多いだけを言い、数を入れない（欠けなし＝今月は）", () => {
    const f = acc(inputOf("2026-12-19", pat(FEW_A), pat(FEW_B))).bindings;
    expect([f.lead, f.leadWord]).toEqual(["今月は、前年より雨の日が", "少ない"]);
    const m = acc(inputOf("2026-12-19", pat(MANY_A), pat(MANY_B))).bindings;
    expect([m.lead, m.leadWord]).toEqual(["今月は、前年より雨の日が", "多い"]);
    expect(String(f.lead) + String(f.leadWord)).not.toMatch(/[0-9０-９]/);
    expect(f.scope).toBe("12/1〜12/18、前年は同じ曜日の日");
  });
  it("欠けがあれば「比べられた日では」と限り、根拠の行に比べた日と外した日の数（MR-01）", () => {
    const b = acc(inputOf("2026-12-19", pat("101000001000000100"), pat("10x110010010100110"))).bindings;
    expect([b.lead, b.leadWord]).toEqual(["比べられた日では、前年より雨の日が", "少ない"]);
    expect(b.scope).toBe("比べられた 17 日（1 日は記録が無く外した）");
  });
  it("速報値を含めば根拠の行に添える", () => {
    const b = acc(inputOf("2026-12-19", pat(FEW_A), pat(FEW_B), { provisional: ["2026-12-18"] })).bindings;
    expect(b.scope).toBe("12/1〜12/18、前年は同じ曜日の日・速報値を含む");
  });
  it("一言の向きは主文の向きと同じ（4 つの主文すべて）", () => {
    for (const r of MONTH_RAIN_WORDS) expect(r.id.endsWith("fewer")).toBe(String(r.parts!(inputOf("2026-12-19", pat(FEW_A), pat(FEW_B)), { baseDate: "2026-12-19" }).leadWord) === "少ない");
  });
});
