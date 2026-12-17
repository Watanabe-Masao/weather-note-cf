// 今日の答え（src/todayAnswer.ts、段3 の 1 つ目）：相手・3 つの項目・比べられないわけ・差を作らない場合。
// 差の文の言葉（今日ここまで・資料不足）は層 2 の比べの登録（test/quality/comparisons.test.ts）が受け持つ。ここは、この所だけの決まり。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../shared/types";
import { todayAnswer } from "../src/todayAnswer";
import { day, STATION } from "./support/stage2Examples";

const T = "2026-11-10";
const B = "2025-11-10";
const ready = (row: WeatherRow | null) => ({ row, state: "ready" as const });

describe("今日の答え：相手と項目", () => {
  it("相手は前年の同じ日付（’25/11/10）。最高・最低・降水の 3 つを、この順で 1 文ずつ", () => {
    const a = todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), ready(day(B, "actual", 23.8, 13.9, 5.1)), null);
    expect(a?.head).toBe("前年の同じ日（’25/11/10）と比べて");
    expect(a?.lines).toEqual(["最高は前年より 3.8℃ 低い見込み", "最低は前年より 3.9℃ 低い見込み", "降水は前年より 5.1mm 少ない見込み"]);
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
    expect([a?.lines, a?.none]).toEqual([[], "前年の同じ日の記録を取れず、比べられません"]);
  });
  it("今日の行がまだ無い：今日の予報をまだ取れていない", () => {
    expect(todayAnswer(T, STATION, { row: null, state: "error" }, ready(day(B, "actual", 23.8, 13.9, 5.1)), null)?.none).toBe("今日の予報をまだ取れておらず、比べられません");
  });
  it("読み込み中（どちらかが empty）は何も出さない（読めてから出す。途中で「記録が無い」と言わない）", () => {
    const wait = { head: "前年の同じ日（’25/11/10）と比べて", lines: [], loading: true };
    expect(todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), { row: null, state: "empty" }, null)).toEqual(wait);
    expect(todayAnswer(T, STATION, { row: null, state: "empty" }, ready(day(B, "actual", 23.8, 13.9, 5.1)), null)).toEqual(wait);
  });
});

describe("今日の答え：差を作らない場合", () => {
  it("0 時の締めの前の速報（JMA-recent・品質 partial）の最高・最低からは差を作らない。雨はそのまま比べる", () => {
    const early = { ...day(T, "actual", 20, 10, 2), provider: "JMA-recent", quality: { max: "partial", min: "partial" } } as unknown as WeatherRow;
    const a = todayAnswer(T, STATION, ready(early), ready(day(B, "actual", 23.8, 13.9, 5.1)), null);
    expect(a?.lines).toEqual(["最高は、0 時の締めの前の値なので、差はまだ出せません", "最低は、0 時の締めの前の値なので、差はまだ出せません", "降水は前年より 3.1mm 少ない"]);
  });
  it("前年の値が無い項目だけ「確認できず」（ほかの項目は比べる）", () => {
    const a = todayAnswer(T, STATION, ready(day(T, "forecast", 20, 10, 0)), ready(day(B, "actual", 23.8, 13.9, null as never)), null);
    expect(a?.lines).toEqual(["最高は前年より 3.8℃ 低い見込み", "最低は前年より 3.9℃ 低い見込み", "前年の降水を確認できず、差は出せません"]);
  });
});
