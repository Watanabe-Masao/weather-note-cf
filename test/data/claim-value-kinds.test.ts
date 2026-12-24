// 主張の結果の種類（確定・下限・上限・推定・不明）を、言葉の入口が全部分けて扱う（段3 の最初の条件 5、段2 完了審査 B 探り 4「区間つきの値」）。
// 上限・推定は、言い方が決まるまで見せない（確定の値の形で言わない）。前は claimValueParts が fixed と同じ数の形にしていた。答えは手で書いた。
import { describe, it } from "vitest";
import type { Claim, ValueKind } from "../../shared/claims/types";
import { isFactValue } from "../../shared/claims/dayTile";
import { claimValueText } from "../../src/claimWords";
import { dayRainWord } from "../support/rainSeenText";
import { claimDiffText } from "../../src/claimPeriodWords";

const claim = (kind: ValueKind, v: number | null, conds: Claim["conds"] = {}): Claim =>
  ({ key: { place: "47893", item: "rain", grain: "day", span: { from: "2026-12-10", to: "2026-12-10" }, side: "value", def: "t", rev: 1 }, value: { kind, v, unit: "mm" }, marks: {}, conds, guarantee: "observed", source: "t" }) as Claim;
function same(got: unknown, want: unknown) {
  if (got !== want) throw new Error(`出た：${String(got)}\n要る：${String(want)}`);
}

describe("単独の値の言葉（claimValueText）は種類ごと", () => {
  it("確定は見せる桁", () => same(claimValueText(claim("fixed", 12.34), 1), "12.3"));
  it("下限は「少なくとも」＋切り捨て、下限 0 は —", () => {
    same(claimValueText(claim("lower", 12.39), 1), "少なくとも 12.3");
    same(claimValueText(claim("lower", 0), 1), "—");
  });
  // 12/16：上限は「以下」（締めの前の速報の最低。外部の点検の回答 B ⑤「8.1℃以下（速報）」）。見せる桁で切り上げる（上限より小さく言わない）。
  it("上限は切り上げて「以下」（12.34 → 12.4以下。単位を渡すと 12.4℃以下）", () => {
    same(claimValueText(claim("upper", 12.34), 1), "12.4以下");
    same(claimValueText(claim("upper", 12.34), 1, "℃"), "12.4℃以下");
  });
  it("推定は確定の形で言わない（言い方が決まるまで —）", () => same(claimValueText(claim("estimate", 12.34), 1), "—"));
  it("不明は —", () => same(claimValueText(claim("unknown", null), 1), "—"));
});

describe("言葉の材料：事実として言える値だけ（isFactValue・雨ありの札）", () => {
  it("確定と 0 より大きい下限だけが事実", () => {
    const got = (["fixed", "lower", "upper", "estimate", "unknown"] as const).map((k) => `${k}:${isFactValue(claim(k, k === "unknown" ? null : 3))}`).join(" ");
    same(got, "fixed:true lower:true upper:false estimate:false unknown:false");
  });
  it("推定・上限の雨で「雨あり」と言わない（確定・下限なら言う）", () => {
    same(dayRainWord(claim("estimate", 3)), "");
    same(dayRainWord(claim("upper", 3)), "");
    same(dayRainWord(claim("lower", 3)), "雨あり");
    same(dayRainWord(claim("fixed", 3)), "雨あり");
  });
});

describe("組の差の言葉（claimDiffText）は確定の差だけ", () => {
  const conds = { pairA: 30, pairB: 20, pairs: 30, expectedPairs: 30 };
  it("確定の差は言う", () => same(claimDiffText(claim("fixed", 10, conds), 1), "+10.0"));
  it("推定・上限・下限の差は確定の差の形で言わない", () => {
    for (const k of ["estimate", "upper", "lower"] as const) same(`${k}:${claimDiffText(claim(k, 10, conds), 1)}`, `${k}:—`);
  });
});
