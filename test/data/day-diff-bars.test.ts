// @vitest-environment jsdom
// ひと目の気温の最低・平均の差の棒（src/ui/nearBars/DayDiffBars.tsx、12/18 渡辺さん 案A「差の棒にそろえる」、実機 14:53 の写真）。
// 最高の差の棒（NearBars）と同じ向き：差は「その日 − この日」を言葉で（主語はその日）、その日の方が高ければ右に伸びて DATA.hot、低ければ左で DATA.cold。
// 前の日の値の棒は「この日 − その日」の符号つきの数で、最高と色の向きが逆だった（先週の方が高いのに青の「−5.3」）。
// 今日の平均は予報の行の値（観測を重ねるのは最高・最低だけ、src/data/observed.ts）なので「今日（予報）」と言う。期待は手で書いた。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { DATA } from "../../src/design/tokens";
import { renderPart } from "../support/renderPart";
import { day, STATION } from "../support/stage2Examples";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const TODAY = "2026-12-13"; // 日曜
// 今日は予報（最低 8・平均 11.6）、時間の行は無い（観測を重ねない）。先週の日曜は最低 13.3・平均 15.0、昨日は最低 4.0・平均 13.2、明日は予報で最低 9.5・平均 12.3。
const rows: Record<string, WeatherRow> = {
  [TODAY]: day(TODAY, "forecast", 15, 8, 0, { temp: 11.6 }),
  "2026-12-06": day("2026-12-06", "actual", 18, 13.3, 0, { temp: 15.0 }),
  "2026-12-12": day("2026-12-12", "actual", 17, 4.0, 0, { temp: 13.2 }),
  "2026-12-14": day("2026-12-14", "forecast", 16, 9.5, 0, { temp: 12.3 }),
};
const pick = (item: string) => (b: HTMLElement) => ([...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === item) as HTMLElement | undefined)?.click();
/** 読み上げのラベルと、相手ごとの棒の向きと色（右・左と hot・cold）。 */
const read = (item: string) =>
  renderPart(DayGlance as never, { store: storeWith(FIXED, rows), station: STATION, date: TODAY, today: TODAY, kind: "週間" } as never, pick(item), (b) => {
    const svg = b.querySelector(".nb svg");
    const mid = Number(svg?.querySelector("line.nb-mid")?.getAttribute("x1"));
    const sides = [...(svg?.querySelectorAll("g[data-who]") ?? [])].map((g) => {
      const r = g.querySelector("rect.nb-bar");
      if (!r) return "棒なし";
      const right = Number(r.getAttribute("x")) >= mid;
      const c = r.getAttribute("stroke");
      return `${right ? "右" : "左"}${c === DATA.hot ? "hot" : c === DATA.cold ? "cold" : c}`;
    });
    return `${(svg?.getAttribute("aria-label") ?? "（差の棒が無い）").split("、").join("\n")}\n${sides.join(" ")}`;
  });

describe("最低・平均の差の棒（案A）", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T14:00:00+09:00`));
  });
  afterEach(() => vi.useRealTimers());
  it("最低：その日 − 今日を言葉で。先週（13.3）は高い＝右・hot、昨日（4.0）は低い＝左・cold、明日は予報（9.5）", () => {
    const t = read("最低");
    // 先に先週の行だけを見る（落ちたときの知らせに、その行の言葉がそのまま出るように。長い文字は知らせで切られる）。
    expect(t.split("\n")[1]).toBe("先週の日曜（最低 13.3） 今日（予報）より 5.3℃高い");
    expect(t).toBe(
      ["今日（予報）の最低 8.0", "先週の日曜（最低 13.3） 今日（予報）より 5.3℃高い", "昨日（最低 4.0） 今日（予報）より 4.0℃低い", "明日（予報 9.5） 今日（予報）より 1.5℃高い", "右hot 左cold 右hot"].join("\n"),
    );
  });
  it("平均：今日の平均は予報の行の値なので「今日（予報）」。1℃ 未満の差は「ほぼ同じ」（最高の差の棒と同じ言い方）", () =>
    expect(read("平均")).toBe(
      ["今日（予報）の平均 11.6", "先週の日曜（平均 15.0） 今日（予報）より 3.4℃高い", "昨日（平均 13.2） 今日（予報）より 1.6℃高い", "明日（予報 12.3） 今日（予報）とほぼ同じ", "右hot 右hot 右hot"].join("\n"),
    ));
  it("最高は前と同じ差の棒（X1、スライダーつき）のまま：最低・平均の図に何時までのスライダーは無い", () => {
    const t = renderPart(DayGlance as never, { store: storeWith(FIXED, rows), station: STATION, date: TODAY, today: TODAY, kind: "週間" } as never, pick("最低"), (b) => (b.querySelector(".nb-t") ? "スライダーあり" : "スライダーなし"));
    expect(t).toBe("スライダーなし");
  });
});
