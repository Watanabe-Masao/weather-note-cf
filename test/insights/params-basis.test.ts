// 気づきの重みと境目の根拠（段2 工程7）：P の数 1 つに BASIS が 1 行。足し忘れ（根拠の無い数）と消し忘れ（無い数の根拠）を落とす。
import { describe, expect, it } from "vitest";
import { BASIS, P } from "../../shared/insights/params";

const keysOf = (o: object, pre = ""): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === "number" ? [pre + k] : v && typeof v === "object" ? keysOf(v, `${pre}${k}.`) : []));

describe("重みと境目の根拠（段2 工程7）", () => {
  it("P の数はどれも BASIS に根拠がある", () => {
    expect(keysOf(P).filter((k) => !BASIS[k])).toEqual([]);
  });
  it("BASIS に、もう無い数の根拠が残っていない", () => {
    const ks = new Set(keysOf(P));
    expect(Object.keys(BASIS).filter((k) => !ks.has(k))).toEqual([]);
  });
  it("どの根拠にも理由がある", () => {
    expect(Object.entries(BASIS).filter(([, b]) => !b.why)).toEqual([]);
  });
});
