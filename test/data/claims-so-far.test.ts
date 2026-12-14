// @vitest-environment jsdom
// 今日ここまでの観測の最高・最低（12/14 意味の鍵の独立審査 判断 4・T33、計画 C2）。予報を超えた観測に替えた今日の最高は「今日ここまでの最高」で、
// 1 日の確定の最高ではない（このあと上がりうる）ので値の種類は下限。最低なら上限。替えていない項目（最低・雨）は予報のまま。
// 同じ今日の行（予報の最高 15・最低 5・雨 3 に、13 時までの観測 16.4 を重ねた行。src/data/observed.ts overlayObserved）を、
// 1 日の画面・ひと目・日のまとめの札に渡し、3 つとも同じ主張から言うことを見る。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
import { dayFlow } from "../../shared/insights/day";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { DayDetail } from "../../src/ui/DayDetail";
import { DayGlance } from "../../src/ui/DayGlance";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const TODAY = "2026-12-13";
const OTHER = "2026-12-06";
const noop = () => undefined;
const obs = (n: number, temp: number) => ({ ...day(TODAY, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
const hours = [obs(9, 8.1), obs(13, 16.4)];
const today = overlayObserved(day(TODAY, "forecast", 15, 5, 3), hours)!;
const other = day(OTHER, "actual", 12, 4, 0);
const store = () => storeWith(FIXED, { [TODAY]: today, [OTHER]: other, "2026-12-14": day("2026-12-14", "forecast", 11, 3, 0) }, { [TODAY]: hours });

describe("主張（下の 3 つの画面が使う 1 つ）", () => {
  it("最高は今日ここまでの観測：下限・観測・13 時まで。最低と雨は予報", () => {
    const c = (k: "max" | "min" | "rain") => dayValueClaim(today, STATION, k);
    expect([c("max").value.kind, c("max").guarantee, c("max").marks]).toEqual(["lower", "observed", { soFar: true, soFarUntil: 13 }]);
    expect([c("min").value.kind, c("min").guarantee, c("min").marks]).toEqual(["fixed", "forecast", { forecast: true }]);
    expect([c("rain").value.kind, c("rain").guarantee, c("rain").marks]).toEqual(["fixed", "forecast", { forecast: true }]);
  });
  it("最低だけ観測に替えた日は、最低が上限（これ以下）", () => {
    const t = overlayObserved(day(TODAY, "forecast", 15, 5, 3), [obs(6, 3.2)])!;
    expect([dayValueClaim(t, STATION, "min").value.kind, dayValueClaim(t, STATION, "max").value.kind]).toEqual(["upper", "fixed"]);
  });
});

describe("3 つの画面が同じ主張から「今日ここまでの最高」と言う", () => {
  it("1 日の画面のまとめ：「先週の日曜より 4.4℃高い」に見込みを付けない（16.4 以上なのは確か）。ひと目の欄は「ここまでの最高」", () => {
    const t = renderPart(DayDetail, { store: store(), station: STATION, date: TODAY, today: TODAY, metric: null as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop });
    expect(t.match(/今日の最高気温は、[^。]*。/)?.[0]).toBe("今日の最高気温は、先週の日曜（12/6）より4.4℃高い。");
    expect(t.match(/(\S*最高) ([\d.]+)℃/)?.slice(1, 3)).toEqual(["ここまでの最高", "16.4"]);
  });
  it("相手より低い・ほぼ同じと言う文は見込みのまま（このあと上がれば変わる）。高いと言う文には付けない", () => {
    const flow = (otherMax: number) => dayFlow({ date: TODAY, today: TODAY, row: today, prev: null, next: null, prevWeek: day(OTHER, "actual", otherMax, 4, 0), nextWeek: null, before: [], after: [] })[0]!.text;
    expect([flow(18), flow(16.4), flow(12)]).toEqual(["最高気温は先週の日曜（12/6）より1.6℃低い見込み。", "今日の最高気温は、先週の日曜（12/6）とほぼ同じ見込み。", "最高気温は先週の日曜（12/6）より4.4℃高い。"]);
  });
  it("ひと目：「ここまでの最高 16.4℃」と「最低 5.0℃」（最低は予報のまま）", () => {
    const t = renderPart(DayGlance, { store: store(), station: STATION, date: TODAY, kind: "暫定" });
    expect(t.match(/(\S*最高) ([\d.—]+)℃ (\S*最低) ([\d.—]+)℃/)?.slice(1, 5)).toEqual(["ここまでの最高", "16.4", "最低", "5.0"]);
  });
  it("日のまとめの札：見出しが「今日ここまでの最高」、値 16.4 と 12.0。最低の見出しはそのまま", () => {
    const t = renderPart(DaySummaryCard, { store: store(), station: STATION, ask: { date: TODAY, other: OTHER }, typhoons: [] as never, onClose: noop });
    expect([t.match(/今日ここまでの最高℃ ([\d.—]+) ([\d.—]+)/)?.slice(1, 3), /今日ここまでの最低/.test(t), t.match(/最低℃ ([\d.—]+)/)?.[1]]).toEqual([["16.4", "12.0"], false, "5.0"]);
  });
});
