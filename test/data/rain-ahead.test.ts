// 雨雲レーダーの「この先」の言葉（RainNowBoard.tsx aheadItems）。12/16 外部の点検 B08〜B11（段3 中の決まり①）。答えは手で書いた。
// 今は 2026-11-27 23:15（UTC 14:15）。一覧の時刻と、いま見ている時計を分ける。
import { describe, expect, it } from "vitest";
import type { RainFrame } from "../../shared/rainNow";
import { aheadItems, cardPair } from "../../src/ui/rainNow/RainNowBoard";
import { frameKey, type Level } from "../../src/ui/rainNow/rainNowData";

const NOW = "20261127141500";
const LIST_MS = Date.UTC(2026, 10, 27, 14, 15);
const f = (m: number, kind: RainFrame["kind"]): RainFrame => ({ m, kind, product: kind === "hourly" ? "rasrf" : "hrpns", basetime: NOW, member: "none", validtime: `${m}` });
const frames = [f(0, "obs"), ...[5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60].map((m) => f(m, "nowcast"))];
const hours = (ms: number[]) => ms.map((m) => f(m, "hourly"));
const lv = (fr: RainFrame[], h: RainFrame[], over: Record<number, Level> = {}, hourOver: Record<number, Level> = {}) =>
  new Map<string, Level>([...fr.map((x) => [frameKey(x), over[x.m] ?? -1] as const), ...h.map((x) => [frameKey(x), hourOver[x.m] ?? -1] as const)]);
const item = (its: { label: string; value: string; sub?: string }[], label: string) => its.find((i) => i.label === label);

describe("この先の言葉", () => {
  const h15 = hours([60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660, 720, 780, 840, 900]);
  it("B09・B11：予測の終わりまで雨なら「◯まで雨の予測」で、その先は分からない（降り続くと言い切らない）", () => {
    const its = aheadItems(NOW, frames, h15, lv(frames, h15, { 30: 1, 35: 1, 40: 1, 45: 1, 50: 1, 55: 1, 60: 1 }), LIST_MS);
    expect(item(its, "その後")?.value).toBe("0:15まで雨の予測");
    expect(item(its, "その後")?.sub).toBe("その先は分からない");
  });
  it("B10：「◯分後」は今の時計から。一覧から 10 分たてば 30 分後は「20分後」、過ぎたら言わない", () => {
    const m = lv(frames, h15, { 30: 1 });
    expect(item(aheadItems(NOW, frames, h15, m, LIST_MS), "降りはじめ")?.sub).toBe("30分後");
    expect(item(aheadItems(NOW, frames, h15, m, LIST_MS + 10 * 60_000), "降りはじめ")?.sub).toBe("20分後");
    expect(item(aheadItems(NOW, frames, h15, m, LIST_MS + 40 * 60_000), "降りはじめ")?.sub).toBeUndefined();
  });
  it("B08：今後の雨の一覧が 7 時間分しか無ければ「この先7時間」（15 時間と言わない）", () => {
    const h7 = hours([60, 120, 180, 240, 300, 360, 420]);
    const its = aheadItems(NOW, frames, h7, lv(frames, h7), LIST_MS);
    expect(its.at(-1)?.label).toBe("この先7時間");
    expect(its.at(-1)?.value).toBe("雨の予測なし");
    // 1 日の画面のカードは、見出しの言葉でなく long の印で今後の雨の 1 枚を選ぶ（見出しが「この先7時間」でも見つかる）
    expect(its.filter((i) => i.long).map((i) => i.label).join("/") || "印なし").toBe("この先7時間");
  });
  it("1 日の画面のカードの 2 枚（cardPair）：今後の雨が 7 時間分でも、2 枚目は「この先7時間」（見出しの言葉で探さない、e2e RN0）", () => {
    const h7 = hours([60, 120, 180, 240, 300, 360, 420]);
    expect(cardPair(aheadItems(NOW, frames, h7, lv(frames, h7), LIST_MS)).map((i) => i.label).join("／")).toBe("この先1時間／この先7時間");
  });
  it("B07：今後の雨の一覧が無ければ「取れなかった」（雨なしと言わない）", () => {
    expect(item(aheadItems(NOW, frames, [], lv(frames, []), LIST_MS), "この先15時間")?.value).toBe("取れなかった");
  });
});
