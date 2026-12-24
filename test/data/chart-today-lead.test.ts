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
import { todayLead } from "../support/dayDiffText";
import { nameFor, say } from "../../shared/said";
import { type RestTemp, restTempOf } from "../../src/todaySplit";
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
  return renderPart(Chart as never, { store, station: STATION, target, partner: (d: string) => addDays(d, -364), metric, roleOf: (d: string) => (d === T ? "今日" : d), nounOf: () => say`${nameFor("前年同曜日")}` } as never, null, (b) => (b.textContent ?? "").slice(0, 90));
};
afterEach(() => vi.useRealTimers());
const lead = (t: string) => t.split(/\d+\/\d+（/)[0];

describe("比較のグラフ：今日の差の 1 文（K4-01）", () => {
  // 14 時で、このあとの時間の予報が無い（時間の行は 9 時・13 時の観測だけ）：このあと変わることがある（12/16 指示書 3）。
  it("今日ここまで 20℃・前年同曜日 24℃（低い）は、今日ここまでの最高として言い、このあと変わることがあると添える（見込みは付けない）", () => expect(lead(head(soFarRow, 24))).toBe("今日ここまでの最高は前年同曜日より 4.0℃ 低い（このあと変わることがある）"));
  it("今日ここまで 20℃・前年同曜日 12℃（高い）も、このあとの予報が無いので同じ添え書き", () => expect(lead(head(soFarRow, 12))).toBe("今日ここまでの最高は前年同曜日より 8.0℃ 高い（このあと変わることがある）"));
  it("予報のままの今日（15℃）は見込み", () => expect(lead(head(day(T, "forecast", 15, 8, 3), 24))).toBe("最高は前年同曜日より 9.0℃ 低い見込み"));
  it("明日は今までどおり見込み", () => expect(lead(head(soFarRow, 24, addDays(T, 1)))).toBe("最高は前年同曜日より 3.0℃ 低い見込み"));
  it("表の行の見出しは「今日ここまでの最高」", () => expect(head(soFarRow, 24).includes("今日ここまでの最高℃20.0")).toBe(true));
  it("予報のままの今日の表の見出しは「最高」", () => expect(head(day(T, "forecast", 15, 8, 3), 24).includes("差最高℃15.0")).toBe(true));
});

describe("todayLead（範囲の決め方）", () => {
  // 12/16 23:42 の実機と指示書 3：過ぎたこと（ここまでの観測）とこれから（このあとの予報）を分けて言う。最低で見る（ここまでの最低 9.8℃）。
  const s = { key: "min", label: "最低" };
  const row = { ...soFarRow, observed: { ...(soFarRow.observed as object), min: { n: 6 } } } as WeatherRow;
  const at = (rest: RestTemp | null, a = 9.8) => todayLead(row, STATION, s, a, 5, 1, T, T, rest);
  it("夜 23 時・このあとの予報 12℃・ここまでの最低 9.8℃（越えない）：予報の値だけ。下がると言わない", () => {
    const l = at({ from: 23, to: 24, min: 12, max: 12, complete: true });
    expect(`${l.label}｜${String(l.future)}`).toBe("今日ここまでの最低｜false");
    expect(l.note).toBe("23〜24時の予報は 12.0℃");
  });
  it("朝 6 時・このあとの予報 8〜15℃・ここまでの最低 9.8℃（越える）：まだ下がりそう", () => {
    expect(at({ from: 6, to: 24, min: 8, max: 15, complete: true }).note).toBe("6〜24時の予報は 8.0〜15.0℃、気温はまだ下がりそう");
  });
  it("このあとの予報と同じ値（9.8℃）も越えうるとみる", () => expect(at({ from: 23, to: 24, min: 9.8, max: 9.8, complete: true }).note).toBe("23〜24時の予報は 9.8℃、気温はまだ下がりそう"));
  it("このあとに予報の欠けがある（観測待ちの時間も含む）：このあと変わることがある", () => {
    expect(at({ from: 23, to: 24, min: 12, max: 12, complete: false }).note).toBe("23〜24時の予報は 12.0℃、気温はこのあと変わることがある");
    expect(at({ from: 22, to: 24, min: null, max: null, complete: false }).note).toBe("このあと変わることがある");
  });
  it("このあとの予報が分からない（時間の行がまだ無い）：このあと変わることがある", () => expect(at(null).note).toBe("このあと変わることがある"));
  it("見ている日が今日でなければ、範囲を見ない（過ぎた日は言い切る）", () => expect(todayLead(soFarRow, STATION, { key: "max", label: "最高" }, 20, 24, 1, addDays(T, -1), T, null)).toEqual({ label: "最高", future: false, soFar: false }));
});

describe("restTempOf（このあとの気温。B02 と同じ分け方）", () => {
  const hr = (n: number, temp: number | null, type: "actual" | "forecast") => ({ ...day(T, type, 0, 0, 0), n, temp, provider: "JMA" }) as unknown as WeatherRow;
  const obs23 = Array.from({ length: 23 }, (_, i) => hr(i + 1, 10, "actual"));
  it("23 時まで観測、24 時の予報 12℃：このあと（23〜24時）、そろっている", () => expect(restTempOf([...obs23, hr(24, 12, "forecast")], 23)).toEqual({ from: 23, to: 24, min: 12, max: 12, complete: true }));
  it("23 時の観測が届いていない（観測待ち）：そろっていない", () => expect(restTempOf([...obs23.slice(0, 22), hr(24, 12, "forecast")], 23)?.complete).toBe(false));
  it("予報の気温が欠けた時刻がある：そろっていない（値は分かっている時間の分）", () => {
    expect(restTempOf([...obs23.slice(0, 20), hr(21, 11, "forecast"), hr(22, null, "forecast"), hr(23, 9, "forecast"), hr(24, 8, "forecast")], 20)).toEqual({ from: 20, to: 24, min: 8, max: 11, complete: false });
  });
  it("過ぎた時間の予報は「このあと」に入れない（今の時より後だけ）", () => expect(restTempOf([...obs23.slice(0, 20), hr(21, 30, "forecast"), hr(22, 30, "forecast"), hr(23, 12, "forecast"), hr(24, 12, "forecast")], 22)?.max).toBe(12));
});
