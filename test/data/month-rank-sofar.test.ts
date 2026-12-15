// 前後 1 か月の順位の文：今日の最高・最低が今日ここまでの観測なら、主語に範囲を言う（12/15 決定 ①、12/16 の見本で最低に範囲が無かった）。
// 入力：今日 12/13 の予報（最高 15・最低 8）に、9 時 6℃・13 時 20℃ の観測を重ねる（最高も最低も予報を超える）。前の 30 日は最高 14・最低 9。
// 答えは手で書いた：最高 20℃ はいちばん高い、最低 6℃ はいちばん低い（先の 7 日の予報が集まりに入るので「見込み」は残る）。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { dayMonth } from "../../shared/insights/month";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { day } from "../support/stage2Examples";

const T = "2026-12-13";
const obs = (n: number, temp: number) => ({ ...day(T, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
const row = overlayObserved(day(T, "forecast", 15, 8, 0), [obs(9, 6), obs(13, 20)])!;
const before = Array.from({ length: 30 }, (_, i) => day(addDays(T, i - 30), "actual", 14, 9, 0));
const after = Array.from({ length: 7 }, (_, i) => day(addDays(T, i + 1), "forecast", 13, 7, 0));
const texts = dayMonth({ date: T, today: T, row, prev: before[29]!, next: null, prevWeek: null, nextWeek: null, before, after } as never)
  .filter((i) => i.kind.startsWith("day.monthRank"))
  .map((i) => i.text);

describe("前後 1 か月の順位：今日ここまでの観測は主語に範囲を言う", () => {
  it("最高", () => expect(texts.find((t) => t.includes("最高"))).toBe("今日ここまでの最高気温20.0℃は、前後1か月（38日分、先は7日先の予報まで）でいちばん高い見込み。"));
  it("最低", () => expect(texts.find((t) => t.includes("最低"))).toBe("今日ここまでの最低気温6.0℃は、前後1か月（38日分、先は7日先の予報まで）でいちばん低い見込み。"));
});
