// 言葉：前後の日との差の短い形（「1.9℃高い」「1.5℃以上低い」「0.8℃高い・ほぼ同じ」「同じか高い」）。状態（shared/claims/dayInsight.ts NearGap）の名前から
// 選ぶだけで、数えない・比べない。1 日の気づきの行と、ひと目の差の棒（src/ui/nearBars）が同じ言葉を使う。
// 符号（+・−）では言わない（表示の矛盾の審査 V09、12/18 渡辺さん「1日の画面の数を言葉に」）：比較の画面の差は「対象 − 比較」で、
// 同じ「今日と昨日」の差が画面で逆の符号に見えた。言葉なら、どちらの日が高いかを取り違えない。
// 確定の差が線より小さければ、数のあとに「ほぼ同じ」を添える（12/20 渡辺さん「数と一緒に言う」）。
import type { NearGap } from "../claims/dayInsight";
import { formatNumber } from "../numbers";

const LEVEL = { exact: "同じ", orMore: "同じか高い", orLess: "同じか低い" } as const;
const WAY = { more: "高い", less: "低い" } as const;
type Level = Extract<NearGap, { kind: "level" }>;
type Apart = Extract<NearGap, { kind: "apart" }>;
export const levelText = (g: Level): string => LEVEL[g.bound];
/** 差の大きさと向き（「1.5℃以上低い」）。 */
export const apartText = (g: Apart): string => `${formatNumber(g.by, 1)}℃${g.atLeast ? "以上" : ""}${WAY[g.way]}`;
export const nearGapText = (g: NearGap): string => (g.kind === "level" ? levelText(g) : `${apartText(g)}${g.near ? "・ほぼ同じ" : ""}`);
