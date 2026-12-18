// 演算の登録の台帳（shared/wpe/opCards.ts）と、実行の中身（registry.ts の OPS）が 1 対 1 で同じかの見張り（12/18 R4-10、渡辺さん「台帳は一つ」）。
// 入口の確かめ（gate・assets）と由来（provenance）は台帳だけを読むので、台帳と中身がずれると、確かめた物と走る物が違ってしまう。
import { describe, expect, it } from "vitest";
import { assetsOf } from "../../shared/wpe/assets";
import { opName } from "../../shared/wpe/op";
import { cardOf, OP_CARDS } from "../../shared/wpe/opCards";
import { effectiveParams } from "../../shared/wpe/provenance";
import { OPS } from "../../shared/wpe/registry";
import { wpeReach } from "./opSources";

describe("演算の登録の台帳と実行の中身", () => {
  it("名前の並びが同じ（台帳に無い中身・中身の無い登録が無い）", () => {
    expect(OP_CARDS.map(opName)).toEqual(OPS.map(opName));
  });
  it("1 つずつ、版・段・名札・使う演算・既定の値が同じ（書いた登録が中身とずれていない）", () => {
    for (const [i, o] of OPS.entries()) {
      const { load, ...card } = OP_CARDS[i]!;
      const { load: _l, ...want } = cardOf(o, load);
      expect(card, opName(o)).toEqual(want);
    }
  });
  it("入口の確かめ（assetsOf）と由来（effectiveParams）は、台帳から中身と同じ答えを出す", () => {
    expect(assetsOf()).toEqual(assetsOf(OPS));
    for (const o of OPS) expect(effectiveParams(opName(o), {}), opName(o)).toEqual(Object.fromEntries(Object.entries(o.params).map(([k, p]) => [k, p.value])));
  });
  it("入口の確かめ（gate.ts）と台帳（opCards.ts）は、後から読む演算の中身を読まない（読むと最初の JS に入る）", () => {
    const later = OP_CARDS.filter((c) => c.load === "later").map(opName);
    expect(later.length).toBeGreaterThan(0);
    for (const from of ["shared/wpe/gate.ts", "shared/wpe/opCards.ts", "shared/wpe/public.ts"]) {
      const reached = Object.keys(wpeReach([from]));
      expect(reached.filter((f) => /ops\/(agg|streak|extreme)\.ts$|registry\.ts$/.test(f)), from).toEqual([]);
    }
  });
});
