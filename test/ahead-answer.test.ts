// この先 3 日の答え（src/aheadAnswer.ts、段3 の 2 つ目、12/17 渡辺さん 案 A）：相手・日の数え方・比べられない日・言い方。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../shared/types";
import { QUESTIONS } from "../shared/claims/questions";
import { aheadAnswer, aheadPairs } from "../src/aheadAnswer";
import { day } from "./support/stage2Examples";

const T = "2026-11-10";
const ready = (row: WeatherRow | null) => ({ row, state: "ready" as const });
/** 明日から 3 日の予報の最高 fc と、前年の同じ日付の最高 pv。 */
const days = (fc: (number | null)[], pv: (number | null)[]) =>
  aheadPairs(T).map((p, i) => ({ a: ready(fc[i] == null ? null : day(p.day, "forecast", fc[i]!, 5, 0)), b: ready(pv[i] == null ? null : day(p.partner!, "actual", pv[i]!, 5, 0)) }));

describe("この先 3 日の答え：相手と日", () => {
  it("明日から 3 日、相手はそれぞれの前年の同じ日付", () => {
    // 1 つずつ短く比べる（台帳 C27 の誤答が、落ちたときの知らせにそのまま出るように）。
    expect(aheadPairs(T).map((p) => p.day).join(",")).toBe("2026-11-11,2026-11-12,2026-11-13");
    expect(aheadPairs(T).map((p) => p.partner).join(",")).toBe("2025-11-11,2025-11-12,2025-11-13");
  });
  it("3/1 の前の日が 2/29 の年：2/29 には前年に同じ日付が無い（相手なし。ほかの日で埋めない）", () => {
    expect(aheadPairs("2028-02-28")[0]).toEqual({ day: "2028-02-29", partner: null });
  });
});

describe("この先 3 日の答え：言い方（案 A）", () => {
  it("高い日と低い日の数を言う（向きは前年の同じ日より、見込み）", () => {
    expect(aheadAnswer(days([20, 18, 15], [18, 16, 17])).line).toBe("明日から3日の最高は、前年の同じ日より高い日が2日・低い日が1日の見込み");
  });
  it("日ごとの向きも返す（見た目で示す所が文と同じ判定を使う）", () => {
    expect(aheadAnswer(days([20, 18, 15], [18, null, 17])).dirs).toEqual([1, null, -1]);
  });
  it("全部が同じ向きなら「3日とも」", () => {
    expect(aheadAnswer(days([20, 20, 20], [18, 18, 18])).line).toBe("明日から3日の最高は、3日とも前年の同じ日より高い見込み");
  });
  it("向きは表に出す桁どうしの差：18.04 と 17.96 は表で 18.0 と 18.0 なので「同じ」（N9）", () => {
    expect(aheadAnswer(days([18.04, 20, 15], [17.96, 18, 17])).line).toBe("明日から3日の最高は、前年の同じ日と比べ、高い日が1日・同じ日が1日・低い日が1日の見込み");
  });
  it("全部が同じなら「前年の同じ日と同じ」（「より同じ」と言わない）", () => {
    expect(aheadAnswer(days([18, 18, 18], [18, 18, 18])).line).toBe("明日から3日の最高は、3日とも前年の同じ日と同じ見込み");
  });
});

describe("この先 3 日の答え：比べられない日は数えない", () => {
  it("前年の記録が無い日は数えず、比べられた日の数を添える（L2）", () => {
    expect(aheadAnswer(days([20, 18, 15], [18, null, 17])).line).toBe("明日から3日のうち比べられた2日の最高は、前年の同じ日より高い日が1日・低い日が1日の見込み");
  });
  it("比べられたのが 1 日なら「◯日とも」と言わない", () => {
    expect(aheadAnswer(days([20, null, 15], [18, 16, null])).line).toBe("明日から3日のうち比べられた1日の最高は、前年の同じ日より高い見込み");
  });
  it("前年の同じ日の最高が資料不足（「]」）の日は数えない（DS-10）", () => {
    const d = days([20, 18, 15], [18, 16, 17]);
    d[2].b = ready({ ...d[2].b.row!, quality: { max: "insufficient" } } as unknown as WeatherRow);
    expect(aheadAnswer(d).line).toBe("明日から3日のうち比べられた2日の最高は、2日とも前年の同じ日より高い見込み");
  });
  it("取れなかった日（error）も数えない", () => {
    const d = days([20, 18, 15], [18, 16, 17]);
    d[0].b = { row: null, state: "error" } as never;
    expect(aheadAnswer(d).line).toBe("明日から3日のうち比べられた2日の最高は、前年の同じ日より高い日が1日・低い日が1日の見込み");
  });
  it("閏日（相手なし）は数えない", () => {
    const d = days([20, 18, 15], [18, 16, 17]);
    d[1].b = null as never;
    expect(aheadAnswer(d).line).toBe("明日から3日のうち比べられた2日の最高は、前年の同じ日より高い日が1日・低い日が1日の見込み");
  });
  it("1 日も比べられないときは、大小を言わない", () => {
    const line = aheadAnswer(days([20, 18, 15], [null, null, null])).line;
    expect(line).toBe("明日から3日は、前年の同じ日と比べられる日がありません");
    expect(line).not.toMatch(/高い|低い|同じ見込み/);
  });
  it("読み込み中（どれかが empty）は何も言わない（途中で数を言い切らない）", () => {
    const d = days([20, 18, 15], [18, 16, 17]);
    d[1].b = { row: null, state: "empty" } as never;
    expect((aheadAnswer(d).line ?? "").slice(0, 16)).toBe(""); // 短く切って比べる（長い文は知らせで切られ、台帳 C27-e の誤答が見えなくなる）
    expect(aheadAnswer(d).loading).toBe(true);
  });
});

// 対応表（shared/claims/questions.ts）の「この先」の言い方の例と、画面の文が同じ形か（表の例を、その数になる入力で画面の関数から作る）。
describe("この先 3 日の答え：対応表の言い方と同じ", () => {
  const say = QUESTIONS.find((q) => q.id === "ahead")!.say;
  it("通常・一部・無しの 3 つ", () => {
    expect(aheadAnswer(days([20, 18, 15], [18, 16, 17])).line).toBe(say.normal);
    expect(aheadAnswer(days([20, 18, 15], [18, null, 17])).line).toBe(say.partial);
    expect(aheadAnswer(days([20, 18, 15], [null, null, null])).line).toBe(say.none);
  });
});
