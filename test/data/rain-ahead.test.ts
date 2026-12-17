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
  it("B08：今後の雨の一覧が 7 時間分（0:15 まで 5 分ごと、そのあと 6 時間）しか無ければ「0:15から6時間」（15 時間と言わない）", () => {
    const h7 = hours([60, 120, 180, 240, 300, 360, 420]);
    const its = aheadItems(NOW, frames, h7, lv(frames, h7), LIST_MS);
    expect(its.at(-1)?.label).toBe("0:15から6時間");
    expect(its.at(-1)?.value).toBe("雨の予測なし");
    // 1 日の画面のカードは、見出しの言葉でなく long の印で今後の雨の 1 枚を選ぶ（見出しが「◯から7時間」でも見つかる）
    expect(its.filter((i) => i.long).map((i) => i.label).join("/") || "印なし").toBe("0:15から6時間");
  });
  it("1 日の画面のカードの 2 枚（cardPair）：今後の雨が 7 時間分でも、2 枚目は今後の雨の 1 枚（見出しの言葉で探さない、e2e RN0）", () => {
    const h7 = hours([60, 120, 180, 240, 300, 360, 420]);
    expect(cardPair(aheadItems(NOW, frames, h7, lv(frames, h7), LIST_MS)).map((i) => i.label).join("／")).toBe("この先1時間／0:15から6時間");
  });
  it("B07：今後の雨の一覧が無ければ「取れなかった」（雨なしと言わない）", () => {
    expect(item(aheadItems(NOW, frames, [], lv(frames, []), LIST_MS), "この先15時間")?.value).toBe("取れなかった");
  });
});

// 出どころの違う予報は、同じ時間について言わない（12/17 渡辺さん、段3 中の①）。5 分ごとの予報（今〜届いた終わり）と、今後の雨の
// 1 枚（1 時間のこまの始まり〜終わり）の時間が 1 分でも重なったら落ちる。始まりは固定でなく、届いた 5 分ごとの予報の終わりから取る。
describe("5 分ごとの予報と今後の雨は、同じ時間について言わない", () => {
  const overlap = (its: { span?: { from: number; to: number }; long?: true }[]) => {
    const near = its.filter((i) => !i.long && i.span);
    const long = its.find((i) => i.long && i.span);
    if (!near.length || !long) return "時間の無いこまがある";
    const end = Math.max(...near.map((i) => i.span!.to));
    return long.span!.from - end; // 0 以上なら重ならない（負なら、その分だけ重なる）
  };
  const short = (to: number) => [f(0, "obs"), ...Array.from({ length: to / 5 }, (_, k) => f((k + 1) * 5, "nowcast"))];
  /** 2 枚の時間が重ならず、今後の雨の始まり（今からの分）と見出しが期待どおりか。 */
  const check = (fr: RainFrame[], h: number[], over: Record<number, Level>, from: number, label: string) => {
    const its = aheadItems(NOW, fr, hours(h), lv(fr, hours(h), over), LIST_MS);
    const gap = overlap(its);
    expect(typeof gap === "number" && gap >= 0 ? "重ならない" : `重なる：${gap}`).toBe("重ならない");
    expect(its.find((i) => i.long)?.span?.from).toBe(from);
    expect(its.find((i) => i.long)?.label).toBe(label);
  };
  it("5 分ごとに雨あり（降りはじめ）・1 時間のこまは時ちょうど", () => check(frames, [60, 120, 180, 240], { 30: 0 }, 60, "0:15から3時間"));
  it("5 分ごとに雨なし・1 時間のこまは時ちょうど", () => check(frames, [60, 120, 180, 240], {}, 60, "0:15から3時間"));
  it("5 分ごとの予報が 30 分で終わる（届いた終わりから取る）", () => check(short(30), [60, 120, 180], { 15: 0 }, 60, "0:15から2時間"));
  it("1 時間のこまが 5 分ごとの終わりを 1 分またぐ（そのこまは使わない）", () => check(frames, [59, 119, 179, 239], {}, 119, "1:14から2時間"));
  it("5 分ごとの予報が無ければ、今後の雨は今から（この先◯時間）", () => {
    const fr = [f(0, "obs")];
    const its = aheadItems(NOW, fr, hours([60, 120]), lv(fr, hours([60, 120])), LIST_MS);
    expect(its.find((i) => i.long)?.label).toBe("この先2時間");
  });
});

describe("今後の雨の 1 枚の見出しの時間の長さ（12/17 実機 15:01）", () => {
  it("1 時間のこまの間が 1 時間でないとき（発表の違うこまが混ざる）も、長さを割り算で出さない（「12.1666…時間」にしない）", () => {
    const h = hours([110, 170, 240, 300]);
    const label = aheadItems(NOW, frames, h, lv(frames, h), LIST_MS).find((i) => i.long)?.label ?? "";
    expect(label).toBe("1:05から3時間");
  });
});
