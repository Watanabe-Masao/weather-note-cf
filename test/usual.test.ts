// 「ふつう」の物差し（shared/usual.ts・shared/usualRange.ts）の試験。12/20 渡辺さん：「ふつう」は平年を通さず、いまの気候でこの時季に実際によく出る範囲。
// 研究の線（research/standing-normal/usual.md）：表を作った 5 年の実際の値を、本物の入口 usualOf で置き直して、どの季節も
// ふつうが 45〜55%・高い側と低い側の差が 10 ポイント以内。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { USUAL_WORDS, usualOf, usualScaleAt, usualStepOf } from "../shared/usual";
import { USUAL_RANGE } from "../shared/usualRange";

const KOCHI = "47893";

describe("表の形", () => {
  it("高知の最高・最低に 366 日。どの日も 7 つの点が小さい順", () => {
    const row = USUAL_RANGE.find((x) => x.station === KOCHI)!;
    for (const k of ["max", "min"] as const) {
      expect(row.p[k]).toHaveLength(366);
      for (const b of row.p[k]) expect([...b].sort((a, c) => a - c)).toEqual([...b]);
    }
  });
  it("隣の日との境目の跳びは 0.4℃ 以内（図の帯ががたつかない）", () => {
    const row = USUAL_RANGE.find((x) => x.station === KOCHI)!;
    for (const k of ["max", "min"] as const) {
      const p = row.p[k];
      for (let i = 0; i < 366; i++) for (let j = 0; j < 7; j++) expect(Math.abs(p[i][j] - p[(i + 1) % 366][j])).toBeLessThanOrEqual(0.4);
    }
  });
});

describe("入口 usualOf", () => {
  it("平均気温・表に無い地点・正しくない日付は物差しが無い（段も言葉も出さない）", () => {
    expect(usualOf(KOCHI, "temp", "2026-12-20", 10)).toBeNull();
    expect(usualOf("47662", "max", "2026-12-20", 10)).toBeNull();
    expect(usualScaleAt(KOCHI, "max", "12-20")).toBeNull();
    expect(usualOf(KOCHI, "max", "2026-12-20", Number.NaN)).toBeNull();
  });
  it("2/29 も物差しがある（表は 366 日）", () => {
    expect(usualScaleAt(KOCHI, "max", "2028-02-29")).not.toBeNull();
  });
  it("段：帯の内側がふつう、境目ちょうどは内側。外へ順にやや・高め（低め）・かなり", () => {
    const s = usualScaleAt(KOCHI, "max", "2026-12-20")!;
    expect(usualStepOf(s.usual[0], s)).toBe(0);
    expect(usualStepOf(s.usual[1], s)).toBe(0);
    expect(usualStepOf(s.usual[1] + 0.1, s)).toBe(1);
    expect(usualStepOf(s.slight[1] + 0.1, s)).toBe(2);
    expect(usualStepOf(s.high[1] + 0.1, s)).toBe(3);
    expect(usualStepOf(s.usual[0] - 0.1, s)).toBe(-1);
    expect(usualStepOf(s.high[0] - 0.1, s)).toBe(-3);
  });
  it("値は 0.1℃ に丸めてから比べる（境目より 0.04 上は境目と同じ）", () => {
    const s = usualScaleAt(KOCHI, "max", "2026-12-20")!;
    expect(usualStepOf(s.usual[1] + 0.04, s)).toBe(0);
  });
  it("段の名前は USUAL_WORDS の 1 か所から（ふつうは真ん中）", () => {
    const s = usualScaleAt(KOCHI, "min", "2026-12-20")!;
    expect(usualOf(KOCHI, "min", "2026-12-20", s.mid)).toMatchObject({ step: 0, word: "ふつう", scale: { period: "2021-11〜2026-10" } });
    expect(USUAL_WORDS[3]).toBe("ふつう");
  });
});

describe("研究の線：表を作った 5 年を入口で置き直す", () => {
  const read = (f: string) => readFileSync(`research/standing-normal/data/${f}`, "utf8").split("\n").slice(1).filter(Boolean);
  const num = (s: string | undefined) => {
    const t = (s ?? "").split("#")[0].replace(")", "").trim();
    return !t || t.includes("]") ? null : Number(t);
  };
  const days = new Map<string, [number | null, number | null]>();
  for (const l of [...read("fs08_obs_47893_early.csv"), ...read("fs03_obs_47893.csv")]) {
    const [d, mx, mn] = l.split(",");
    days.set(d.trim(), [num(mx), num(mn)]);
  }
  const SEASON = ["冬", "冬", "春", "春", "春", "夏", "夏", "夏", "秋", "秋", "秋", "冬"];
  for (const [i, k] of (["max", "min"] as const).entries()) {
    it(`${k}：どの季節もふつうが 45〜55%、高い側と低い側の差が 10 ポイント以内`, () => {
      const by: Record<string, number[]> = {};
      for (const [d, vs] of days) {
        const v = vs[i];
        if (v == null) continue;
        const a = usualOf(KOCHI, k, d, v)!;
        const t = (by[SEASON[Number(d.slice(5, 7)) - 1]] ??= [0, 0, 0]);
        t[a.step === 0 ? 0 : a.step > 0 ? 1 : 2]++;
      }
      for (const [z, [u, h, l]] of Object.entries(by)) {
        const n = u + h + l;
        expect(100 * (u / n), `${z} ふつう`).toBeGreaterThanOrEqual(45);
        expect(100 * (u / n), `${z} ふつう`).toBeLessThanOrEqual(55);
        expect(Math.abs(100 * ((h - l) / n)), `${z} 高低の差`).toBeLessThanOrEqual(10);
      }
    });
  }
});
