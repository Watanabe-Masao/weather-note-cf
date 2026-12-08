// 日の降水確率（6 時間ごとのいちばん大きい値）の正本（shared/popDay.ts、WPE M6 Phase 7 P2：移すだけ）。
// 移す前の 3 つの式をここに写して、乱数で作った枠（値・値なし・項目なし・null・同点）で、移した後と同じ結果かを確かめる。
import { describe, expect, it } from "vitest";
import type { DayValues, V } from "../../shared/forecastHistoryModel";
import { popDayMax } from "../../shared/popDay";
import { popMax } from "../../src/ui/forecastHistory/IssueWeek";

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const entry = {} as never;

const before = {
  /** src/data/official.ts overlayOfficial（枠は null を除いた後）。 */
  official: (slots: { hour: number; v: number }[]) => slots.reduce((a, b) => (b.v > a.v ? b : a)),
  /** src/ui/forecastHistory/IssueWeek.tsx popMax。 */
  issueWeek: (v: DayValues) => {
    if (v.popDay) return v.popDay;
    const vals = (v.pop6 ?? []).filter((p): p is NonNullable<typeof p> => p !== null && p.s === "value");
    if (!vals.length) return (v.pop6 ?? []).find((p) => p !== null) ?? null;
    return vals.reduce((a, b) => (Number((b as { v: number }).v) > Number((a as { v: number }).v) ? b : a));
  },
  /** shared/forecastTypes.ts の前日の比べ。 */
  lead: (pop6: (V | null)[]) => Math.max(...pop6.map((q) => (q && q.s === "value" ? Number(q.v) : null)).filter((n): n is number => n != null)),
};

describe("日の降水確率（popDayMax）", () => {
  it("値のある枠のいちばん大きい値。同点は先の枠。値が無ければ null", () => {
    expect(popDayMax([10, null, 30, 30], (x) => x)).toEqual({ slot: 30, v: 30, at: 2 });
    expect(popDayMax([null, undefined], (x: number) => x)).toBeNull();
  });

  it("移すだけ：移す前の 3 つの式と、乱数の 4 枠 3000 通りで同じ結果（種 20261209。降水確率は 0〜100 の 10 きざみの数：気象庁の値）", () => {
    const r = rng(20261209);
    const cell = (): V | null => {
      const u = r();
      return u < 0.15 ? null : u < 0.25 ? { s: "none", entry } : u < 0.3 ? { s: "absent" } : { s: "value", v: r() < 0.5 ? String(Math.floor(r() * 11) * 10) : Math.floor(r() * 11) * 10, entry };
    };
    let compared = 0;
    for (let k = 0; k < 3000; k++) {
      const pop6 = Array.from({ length: 4 }, cell);
      const dv = { pop6, popDay: null } as unknown as DayValues;
      expect(popMax(dv)).toBe(before.issueWeek(dv));
      const slots = pop6.map((p, i) => (p && p.s === "value" ? { hour: i * 6, v: Number(p.v) } : null)).filter((p) => p != null);
      if (slots.length) {
        expect(popDayMax(slots, (s) => s.v)!.slot).toBe(before.official(slots));
        expect(popDayMax(pop6, (q) => (q.s === "value" ? Number(q.v) : null))!.v).toBe(before.lead(pop6));
        compared += 2;
      }
      compared += 1;
    }
    expect(compared).toBeGreaterThan(8000);
  });
});
