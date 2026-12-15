// @vitest-environment jsdom
// 今日の途中の比べ（12/15 意味の鍵の再審査 2 回目 K3-05、渡辺さんの方針 14:44「今日の途中なら、比べの文にも『今日ここまで』を引き継ぐ」）。
// 今日の最高が今日ここまでの観測（予報 15℃ に、9 時 20℃・13 時 17℃ の観測を重ねた行）なら、明日・来週・昨日との差は、どれも
// 今日ここまでの最高（20℃）との差。「今日より」と言うと、このあと今日が上がったとき（25℃）に向きが逆になりうる。
// 見出し・文・行・1 日の画面の文字のまとめ（見える文字と読み上げのラベル）で確かめる。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { dayFlow } from "../../shared/insights/day";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { DayDetail } from "../../src/ui/DayDetail";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const TODAY = "2026-12-13";
const NEXT = "2026-12-14";
const PREV = "2026-12-12";
const obs = (n: number, temp: number) => ({ ...day(TODAY, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
const hours = [obs(9, 20), obs(13, 17)];
const today = overlayObserved(day(TODAY, "forecast", 15, 8, 3), hours)!;
const next = day(NEXT, "forecast", 24, 9, 1);
const prev = day(PREV, "actual", 12, 4, 0);
const flow = (row: WeatherRow) => dayFlow({ date: TODAY, today: TODAY, row, next, prev, month: [] } as never);
const of = (row: WeatherRow, kind: string) => flow(row).find((x) => x.kind === kind)!;

describe("明日との比べ：今日ここまでの最高と比べていると言う", () => {
  it("見出し", () => expect(of(today, "day.flowAhead").head).toBe("明日（12/14）の最高気温は、今日ここまでの最高より4.0℃高い見込み。"));
  it("文", () => expect(of(today, "day.flowAhead").text).toBe("明日（12/14）の最高気温は24.0℃。今日ここまでの最高より4.0℃高い見込み。"));
  it("行", () => expect(of(today, "day.flowAhead").rows?.[0]?.d).toBe("今日ここまでより +4.0℃"));
  it("昨日との比べの行も同じ基準（昨日は今日ここまでより 8.0℃低い）", () => expect(of(today, "day.flowBack").rows?.[0]?.d).toBe("今日ここまでより −8.0℃"));
});

describe("観測に替えていない今日は、今までどおり「今日より」", () => {
  const plain = day(TODAY, "forecast", 15, 8, 3);
  it("見出し", () => expect(of(plain, "day.flowAhead").head).toBe("明日（12/14）の最高気温は、今日より9.0℃高い見込み。"));
  it("行", () => expect(of(plain, "day.flowAhead").rows?.[0]?.d).toBe("今日より +9.0℃"));
});

describe("1 日の画面の文字のまとめ（親を描く）", () => {
  const store = storeWith(FIXED, { [TODAY]: today, [NEXT]: next, [PREV]: prev }, { [TODAY]: hours });
  const noop = () => undefined;
  const lines = () =>
    renderPart(
      DayDetail,
      { store, station: STATION, date: TODAY, today: TODAY, metric: null as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop },
      (b) => (b.querySelector(".dg-lead-btn") as HTMLElement | null)?.click(),
      (b) => {
        const el = [...b.querySelectorAll(".dd-sum-line")].find((x) => x.getAttribute("aria-label")?.startsWith("気温："));
        return JSON.stringify([el?.textContent ?? "", el?.getAttribute("aria-label") ?? ""]);
      },
    );
  const [visible, aria] = JSON.parse(lines()) as [string, string];
  // 長い文字は知らせで切れるので、要る言葉が入っているか・入っていないかを 1 つずつ見る。
  it("読み上げのラベルに「明日（12/14） 24.0℃ 今日ここまでより +4.0℃」", () => expect(aria.includes("明日（12/14） 24.0℃ 今日ここまでより +4.0℃"), aria.slice(0, 60)).toBe(true));
  it("読み上げのラベルに「今日より +4.0℃」が無い", () => expect(aria.includes("今日より +4.0℃")).toBe(false));
  it("見える文字に「今日より +4.0℃」が無い", () => expect(visible.includes("今日より +4.0℃")).toBe(false));
  it("見える文字・ラベルとも見出しの重なり「今日の今日ここまで」が無い（K2-06）", () => expect([visible.includes("今日の今日ここまで"), aria.includes("今日の今日ここまで"), visible.includes("今日ここまでの最高気温")]).toEqual([false, false, true]));
});
