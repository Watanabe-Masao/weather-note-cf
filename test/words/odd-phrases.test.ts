// 前からあったおかしな文 2 つの直し（12/25 渡辺さん「2 つとも直す」）。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { headPairOf, type TempHead } from "../../shared/claims/dayTile";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { headPairSaid } from "../../shared/words/dayTile";
import { restWord, shownOf, splitToday } from "../support/todaySplitText";

const row = (n: number, temp: number): WeatherRow => ({ date: "2026-12-25", n, type: n <= 12 ? "actual" : "forecast", temp, rain: 0, quality: {}, raw: {}, provider: "JMA" }) as WeatherRow;
/** 13〜24 時の予報の気温が low と high だけの日の 1 行。 */
const rest = (low: number, high: number) => restWord(shownOf(splitToday(Array.from({ length: 24 }, (_, i) => row(i + 1, i < 12 ? 9 : i % 2 ? low : high)), 12)!), "temp");
const head = (key: TempHead["key"], as: TempHead["as"]): TempHead => ({ key, as });
const pair = (a: TempHead["as"], b: TempHead["as"]) => readSaid(headPairSaid(headPairOf(head("max", a), head("min", b))));

describe("このあとの気温の幅：画面の桁（小数 1 桁）で同じ数なら 1 つだけ言う", () => {
  it("4.96 と 5.04 は、どちらも 5.0 なので「5.0℃」", () => expect(rest(4.96, 5.04)).toMatch(/このあと（12〜24時）は 5\.0℃ の見込み。/));
  it("4.94 と 5.04 は、4.9 と 5.0 なので幅で言う", () => expect(rest(4.94, 5.04)).toMatch(/このあと（12〜24時）は 4\.9〜5\.0℃ の見込み。/));
  it("0 をまたいで、どちらも 0.0 になるときも 1 つだけ", () => expect(rest(-0.04, 0.04)).toMatch(/は 0\.0℃ の見込み。/));
});

describe("1 行に畳んだまとめの見出し", () => {
  it("最高も最低も見込みなら「最高/最低の見込み」", () => expect(pair("outlook", "outlook")).toBe("最高/最低の見込み"));
  it("片方だけ見込みなら、それぞれに言う", () => expect([pair("soFar", "outlook"), pair("outlook", "soFar")]).toEqual(["ここまでの最高/最低の見込み", "最高の見込み/ここまでの最低"]));
  it("そろって「ここまで」なら 1 回だけ", () => expect(pair("soFar", "soFar")).toBe("ここまでの 最高/最低"));
});
