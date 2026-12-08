// 気温の下がりの候補（shared/wpe/tempFall.ts、WPE M3b 土台、12/8 設計審査）：M3a と M3b が共通に使う。
import { describe, expect, it } from "vitest";
import { isoOf } from "../../shared/wpe/grid";
import { runRainCool } from "../../shared/wpe/rainCool";
import { tempFallCandidates, tempFallDef, tempWhyText } from "../../shared/wpe/tempFall";
import type { Series } from "../../shared/wpe/types";
import { hourly } from "./parity";

const FROM = Date.parse("2026-12-05T00:00:00Z");
const TO = Date.parse("2026-12-06T00:00:00Z");
/** 気温：前の日の 23時・24時と、その日の 1〜24時。{ h: 値 }（-1 は前の日の 23時、0 は前の日の 24時）。 */
const tempDay = (base: number, set: Record<number, number | null> = {}): Series => {
  const vals: (number | null)[] = Array.from({ length: 26 }, () => base);
  for (const [h, v] of Object.entries(set)) vals[Number(h) + 1] = v;
  return hourly("hour.temp", "temp", "℃", vals, "2026-12-04T22:00");
};
const at = (h: number) => isoOf(FROM + h * 3_600_000);

describe("気温の下がりの候補（M3a・M3b 共通）", () => {
  it("定義は研究済みの型 temp.fallSharp@2 から読む（2時間・3.5℃）", () => {
    expect(tempFallDef()).toEqual({ win: 2, maxFall: 3.5 });
  });
  it("その日に終わる組をすべて返す（前の日の 23時 → 1時は入る、前の日の 22時 → 24時は入らない）。成立・不成立・不明を分ける", () => {
    const c = tempFallCandidates(tempDay(15, { 13: 18, 15: 14, 20: null }), FROM, TO, "test");
    expect(c).toHaveLength(24);
    expect(isoOf(c[0]!.start)).toBe("2026-12-04T23:00");
    expect(c.filter((x) => x.ok === true).map((x) => [isoOf(x.start), isoOf(x.end), x.d])).toEqual([["2026-12-05T13:00", "2026-12-05T15:00", -4]]);
    const unk = c.filter((x) => x.ok === null);
    expect(unk.map((x) => [isoOf(x.start), isoOf(x.end)])).toEqual([
      [at(18), at(20)],
      [at(20), at(22)],
    ]);
    for (const u of unk) expect(u.missing).toEqual([{ t: at(20), code: "absent" }]);
    expect(c.filter((x) => x.ok !== null).every((x) => x.missing === undefined)).toBe(true);
  });
  it("M3a（recipe.rainCool@1）の気温の下がりの側は、この候補と同じ（区間・変化量・判定・判定できないわけの文字）", () => {
    // 雨が一日中ある日：気温の候補はすべて雨と重なるので、組み合わせの組に気温の候補がそのまま出る
    const rain = hourly("hour.rain", "rain", "mm", Array<number>(24).fill(1), "2026-12-05T00:00");
    const temp = tempDay(15, { 13: 18, 15: 14, 20: null });
    const r = runRainCool(rain, temp, { from: "2026-12-05T00:00", to: "2026-12-06T00:00" });
    const c = tempFallCandidates(temp, FROM, TO, "test");
    const seen = new Map([...r.matches, ...r.unknown].map((p) => [`${p.drop.start}-${p.drop.end}`, p.drop]));
    for (const x of c.filter((y) => y.ok !== false)) {
      const d = seen.get(`${isoOf(x.start)}-${isoOf(x.end)}`)!;
      expect([d.d, d.ok, d.missing, d.why]).toEqual([x.d, x.ok, x.missing, x.missing ? tempWhyText(x.missing) : undefined]);
    }
  });
});
