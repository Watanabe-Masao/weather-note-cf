// 今日の答え（src/todayAnswer.ts、段3 の 1 つ目）：相手・3 つの項目・比べられないわけ・差を作らない場合。
// 差の文の言葉（今日ここまで・資料不足）は層 2 の比べの登録（test/quality/comparisons.test.ts）が受け持つ。ここは、この所だけの決まり。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../shared/types";
import { overlayObserved } from "../src/data/observed";
import { addDays } from "../shared/dates";
import { aheadAnswer, aheadPairs } from "../src/aheadAnswer";
import type { CompareMode } from "../src/compare";
import { aheadVsName, todayAnswer, todayAnswerSays, todayVs } from "../src/todayAnswer";
import { day, STATION } from "./support/stage2Examples";

const T = "2026-11-10";
const B = "2025-11-10";
const ready = (row: WeatherRow | null) => ({ row, state: "ready" as const });

describe("今日の答え：相手と項目", () => {
  it("相手は前年の同じ日付（’25/11/10）。最高・最低・降水の 3 つを、この順で 1 文ずつ", () => {
    const a = todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), ready(day(B, "actual", 23.8, 13.9, 5.1)), null);
    expect(a?.head).toBe("前年の同じ日（’25/11/10）と比べて");
    // 1 つずつ短く比べる（台帳の誤答が、落ちたときの知らせにそのまま出るように）。
    expect(a?.lines.length).toBe(3);
    expect(a?.lines[0]).toBe("最高は前年より 3.8℃ 低い見込み");
    expect(a?.lines[1]).toBe("最低は前年より 3.9℃ 低い見込み");
    expect(a?.lines[2]).toBe("降水は前年より 5.1mm 少ない見込み");
  });
  it("2/29 には前年に同じ日付が無い：比べられないわけを言い、差を出さない（前年同曜日などで埋めない）", () => {
    const a = todayAnswer("2028-02-29", STATION, ready(day("2028-02-29", "forecast", 15, 5, 0)), null, null);
    expect(a).toEqual({ head: "前年の同じ日付と比べて", lines: [], none: "前年に同じ日付（2/29）が無く、比べられません" });
  });
});

describe("今日の答え：比べられないとき・読み込み中", () => {
  it("前年の同じ日の記録が無い（読めたが行が無い）", () => {
    expect(todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), ready(null), null)?.none).toBe("前年の同じ日の記録が無く、比べられません");
  });
  it("前年の同じ日を取れなかった（error）は「記録が無い」と言わず、取れなかったと言う（差は作らない）", () => {
    const a = todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), { row: null, state: "error" }, null);
    expect(a?.none).toBe("前年の同じ日の記録を取れず、比べられません");
    expect(a?.lines).toEqual([]);
  });
  it("今日の行がまだ無い：今日の予報をまだ取れていない", () => {
    expect(todayAnswer(T, STATION, { row: null, state: "error" }, ready(day(B, "actual", 23.8, 13.9, 5.1)), null)?.none).toBe("今日の予報をまだ取れておらず、比べられません");
  });
  it("読み込み中（どちらかが empty）は何も出さない（読めてから出す。途中で「記録が無い」と言わない）", () => {
    for (const x of [todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), { row: null, state: "empty" }, null), todayAnswer(T, STATION, { row: null, state: "empty" }, ready(day(B, "actual", 23.8, 13.9, 5.1)), null)]) {
      expect(x.none).toBeUndefined();
      expect(x.loading).toBe(true);
      expect(x.lines).toEqual([]);
    }
  });
});

describe("今日の答え：差を作らない場合", () => {
  it("0 時の締めの前の速報（JMA-recent・品質 partial）の最高・最低からは差を作らない。雨はそのまま比べる", () => {
    const early = { ...day(T, "actual", 20, 10, 2), provider: "JMA-recent", quality: { max: "partial", min: "partial" } } as unknown as WeatherRow;
    const a = todayAnswer(T, STATION, ready(early), ready(day(B, "actual", 23.8, 13.9, 5.1)), null);
    expect(a?.lines[0]).toBe("最高は、0 時の締めの前の値なので、差はまだ出せません");
    expect(a?.lines[1]).toBe("最低は、0 時の締めの前の値なので、差はまだ出せません");
    expect(a?.lines[2]).toBe("降水は前年より 3.1mm 少ない");
  });
  it("前年の値が無い項目だけ「確認できず」（ほかの項目は比べる）", () => {
    const a = todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), ready(day(B, "actual", 23.8, 13.9, null as never)), null);
    expect(a?.lines).toEqual(["最高は前年より 3.8℃ 低い見込み", "最低は前年より 3.9℃ 低い見込み", "前年の降水を確認できず、差は出せません"]);
  });
});

// 層 2 の比べの登録（comparisons.test.ts）の A・B と同じ決まりを、名前の決まった試験でも持つ（台帳 C25 が名前で引くため）。
describe("今日の答え：今日ここまでと資料不足", () => {
  it("今日ここまでの観測が予報を超えたら「今日ここまでの最高は…」で言い、見込みを付けない（決定 ①）", () => {
    const obs = (n: number, temp: number) => ({ ...day(T, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
    const today = overlayObserved(day(T, "forecast", 15, 7, 3), [obs(9, 20), obs(13, 17)])!;
    const a = todayAnswer(T, STATION, ready(today), ready(day(B, "actual", 24, 7, 0)), null);
    expect(a.lines[0].slice(0, 22)).toBe("今日ここまでの最高は前年より 4.0℃ 低い");
    expect(a.lines[0]).not.toContain("見込み");
  });
  it("前年の同じ日の値が資料不足（「]」）なら、その項目は差も向きも言わない（DS-10）", () => {
    const b = { ...day(B, "actual", 17.5, 6, 7.5), quality: { max: "insufficient", rain: "insufficient" } } as unknown as WeatherRow;
    const a = todayAnswer(T, STATION, ready(day(T, "forecast", 13, 6, 3)), ready(b), null);
    expect(a.lines[0]).toBe("最高は資料不足の値があるため、差は出せません");
    expect(a.lines[2]).toBe("降水は資料不足の値があるため、差は出せません");
  });
});

// 相手は比べ方に合わせる（12/18 渡辺さん「比べ方に合わせてください」）：見出し・差の 1 文の「〜より」・比べられないわけが、比べ方の相手を言う。
describe("今日の答え：相手は比べ方に合わせる", () => {
  const A = ready(day(T, "forecast", 20, 10, 0));
  const vsOf = (mode: CompareMode, partner: string | null) => todayVs(T, mode, partner);
  it("前年の同じ曜日：見出しは前年の同じ曜日（’25/11/11）、文は前年より", () => {
    const a = todayAnswer(T, STATION, A, ready(day("2025-11-11", "actual", 23.8, 13.9, 5.1)), null, vsOf("sameWeekday", "2025-11-11"));
    expect(a.head).toBe("前年の同じ曜日（’25/11/11）と比べて");
    expect(a.lines[0]).toBe("最高は前年より 3.8℃ 低い見込み");
  });
  it("1日前：見出しは昨日（11/9）、文は昨日より", () => {
    const a = todayAnswer(T, STATION, A, ready(day("2026-11-09", "actual", 23.8, 13.9, 5.1)), null, vsOf("yesterday", "2026-11-09"));
    expect(a.head).toBe("昨日（11/9）と比べて");
    expect(a.lines[0]).toBe("最高は昨日より 3.8℃ 低い見込み");
  });
  it("1週前の同じ曜日：見出しは先週の同じ曜日（11/3）、文は先週より", () => {
    const a = todayAnswer(T, STATION, A, ready(day("2026-11-03", "actual", 18, 13.9, 5.1)), null, vsOf("lastWeek", "2026-11-03"));
    expect(a.head).toBe("先週の同じ曜日（11/3）と比べて");
    expect(a.lines[0]).toBe("最高は先週より 2.0℃ 高い見込み");
  });
  it("1週後の同じ曜日：相手は予報なので、無いときは「予報が無く」と言う（「記録が無く」と言わない）", () => {
    const a = todayAnswer(T, STATION, A, ready(null), null, vsOf("nextWeek", "2026-11-17"));
    expect(a.head).toBe("来週の同じ曜日（11/17）と比べて");
    expect(a.none).toBe("来週の同じ曜日の予報が無く、比べられません");
  });
  it("日付を選んだ比べ方（表と連動していないときも）：見出しも文も日付で言う", () => {
    const a = todayAnswer(T, STATION, A, ready(day("2026-10-31", "actual", 23.8, 13.9, 5.1)), null, vsOf("custom", "2026-10-31"));
    expect(a.head).toBe("10/31と比べて");
    expect(a.lines[0]).toBe("最高は10/31より 3.8℃ 低い見込み");
  });
  it("比べ方を渡さないときは前年の同じ日付（はじめの相手）", () => {
    expect(todayAnswer(T, STATION, A, ready(day(B, "actual", 23.8, 13.9, 5.1)), null).head).toBe("前年の同じ日（’25/11/10）と比べて");
  });
  it("グラフの読み取りの文を消すのは、今日の答えと同じ相手のときだけ", () => {
    expect(todayAnswerSays(T, T, "2026-11-09", "max", "2026-11-09")).toBe(true);
    expect(todayAnswerSays(T, T, "2026-11-09", "max", B)).toBe(false);
  });
});

describe("この先 3 日の答え：相手は比べ方に合わせる", () => {
  it("1週前の同じ曜日：相手はそれぞれの 7 日前、文は「1週前の同じ曜日より」", () => {
    const pairs = aheadPairs(T, (d) => addDays(d, -7));
    expect(pairs.map((p) => p.partner).join(",")).toBe("2026-11-04,2026-11-05,2026-11-06");
    const days = pairs.map((p, i) => ({ a: ready(day(p.day, "forecast", [20, 18, 15][i], 5, 0)), b: ready(day(p.partner!, "actual", [18, 16, 17][i], 5, 0)) }));
    expect(aheadAnswer(days, aheadVsName(T, "lastWeek", "2026-11-03")).line).toBe("明日から3日の最高は、1週前の同じ曜日より高い日が2日・低い日が1日の見込み");
  });
  it("呼び方：前年の同じ日・前年の同じ曜日・前の日・1週後の同じ曜日、日付を選んだときは何日前の日", () => {
    expect([aheadVsName(T, "sameDate", B), aheadVsName(T, "sameWeekday", "2025-11-11"), aheadVsName(T, "yesterday", "2026-11-09"), aheadVsName(T, "nextWeek", "2026-11-17"), aheadVsName(T, "custom", "2026-10-31")]).toEqual(["前年の同じ日", "前年の同じ曜日", "前の日", "1週後の同じ曜日", "10日前の日"]);
  });
});
