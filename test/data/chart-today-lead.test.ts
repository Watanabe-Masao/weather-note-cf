// @vitest-environment jsdom
// 比較のグラフの差の 1 文と表（12/15 再審査 3 回目 K4-01）：見ている日が今日なら、今日の値の範囲を言う。
// 今日ここまでの観測（最高は下限）は、いつも「今日ここまでの最高は…」と言う（12/15 21:16 渡辺さんの決定 ①：数は観測の事実で予報ではない）。
// 向きがまだ決まらない側（低い・ほぼ同じ）は「（このあと上がることがある）」を添える。「見込み」は予報の値だけ：予報のままの今日と明日。
// 表の行の見出しも「今日ここまでの最高」（日のまとめの札と同じ）。
// 入力は審査の探り（evidence/tests/probe2）と同じ：今日 12/13、予報 15℃、9 時 20℃・13 時 17℃ の観測。前年同曜日は 24℃（別の場面は 12℃）。答えは手で書いた。
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { METRICS } from "../../src/metrics";
import { Chart } from "../../src/ui/Chart";
import { todayLead } from "../../src/ui/chartDiff";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, STATION } from "../support/stage2Examples";

const T = "2026-12-13";
const P = addDays(T, -364);
const obs = (n: number, temp: number) => ({ ...day(T, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
const hours = [obs(9, 20), obs(13, 17)];
const soFarRow = overlayObserved(day(T, "forecast", 15, 8, 3), hours)!;
const rowsWith = (today: WeatherRow, partnerMax: number) => {
  const rows: Record<string, WeatherRow> = { [T]: today };
  for (let i = 1; i <= 8; i++) rows[addDays(T, -i)] = day(addDays(T, -i), "actual", 14, 6, 0);
  for (let i = 1; i <= 6; i++) rows[addDays(T, i)] = day(addDays(T, i), "forecast", 13, 5, 0);
  for (let i = -8; i <= 8; i++) rows[addDays(P, i)] = day(addDays(P, i), "actual", i === 0 ? partnerMax : 16, 7, 0);
  return rows;
};
const metric = METRICS.find((m) => m.id === "temp")!;
/** 描いた文字の頭（差の 1 文と、表の最初の行まで）。 */
const head = (today: WeatherRow, partnerMax: number, target = T) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${T}T05:00:00Z`)); // 日本時間 14 時
  const store = storeWith(FIXED, rowsWith(today, partnerMax), { [T]: hours });
  return renderPart(Chart as never, { store, station: STATION, target, partner: (d: string) => addDays(d, -364), metric, roleOf: (d: string) => (d === T ? "今日" : d), nounOf: () => "前年同曜日" } as never, null, (b) => (b.textContent ?? "").slice(0, 90));
};
afterEach(() => vi.useRealTimers());
const lead = (t: string) => t.split(/\d+\/\d+（/)[0];

describe("比較のグラフ：今日の差の 1 文（K4-01）", () => {
  it("今日ここまで 20℃・前年同曜日 24℃（低い）は、今日ここまでの最高として言い、このあと上がることがあると添える（見込みは付けない）", () => expect(lead(head(soFarRow, 24))).toBe("今日ここまでの最高は前年同曜日より 4.0℃ 低い（このあと上がることがある）"));
  it("今日ここまで 20℃・前年同曜日 12℃（高い）は、今日ここまでの最高として言い切る", () => expect(lead(head(soFarRow, 12))).toBe("今日ここまでの最高は前年同曜日より 8.0℃ 高い"));
  it("予報のままの今日（15℃）は見込み", () => expect(lead(head(day(T, "forecast", 15, 8, 3), 24))).toBe("最高は前年同曜日より 9.0℃ 低い見込み"));
  it("明日は今までどおり見込み", () => expect(lead(head(soFarRow, 24, addDays(T, 1)))).toBe("最高は前年同曜日より 3.0℃ 低い見込み"));
  it("表の行の見出しは「今日ここまでの最高」", () => expect(head(soFarRow, 24).includes("今日ここまでの最高℃20.0")).toBe(true));
  it("予報のままの今日の表の見出しは「最高」", () => expect(head(day(T, "forecast", 15, 8, 3), 24).includes("差最高℃15.0")).toBe(true));
});

describe("todayLead（範囲の決め方）", () => {
  const s = { key: "min", label: "最低" };
  it("今日ここまでの最低は上限：相手より低いときは添え書きなし、高いときは「このあと下がることがある」。どちらも見込みは付けない", () => {
    const row = { ...soFarRow, observed: { ...(soFarRow.observed as object), min: { n: 6 } } } as WeatherRow;
    const at = (a: number) => todayLead(row, STATION, s, a, 5, 1, T, T);
    expect([at(3).label, at(3).note ?? "（なし）", at(7).note, String(at(3).future || at(7).future)]).toEqual(["今日ここまでの最低", "（なし）", "このあと下がることがある", "false"]);
  });
  it("見ている日が今日でなければ、範囲を見ない（過ぎた日は言い切る）", () => expect(todayLead(soFarRow, STATION, { key: "max", label: "最高" }, 20, 24, 1, addDays(T, -1), T)).toEqual({ label: "最高", future: false, soFar: false }));
});
