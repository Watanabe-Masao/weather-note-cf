// WPE Phase 3 外部レビュー R3-06：研究（research/wpe-phase3/lib.ts）と本体（patternsOfDay）の判定を、実データの代表の日で毎回照らし合わせる。
// 本体の入力は、アプリと同じ読み方の関数（worker/src/jma-tables.ts の numericCell → shared/wpe/series.ts の valOf）で、元の文字から作る。
// 全部の日（2016〜2025 の 3,653 日）の照らし合わせは research/wpe-phase3/port.ts parity（違い・日数の不一致で失敗する）。
import { describe, expect, it } from "vitest";
import { buildBaseline, type Obs, obsOf, tempType } from "../../research/wpe-phase3/lib";
import { numericCell } from "../../worker/src/jma-tables";
import { valOf } from "../../shared/wpe/series";
import { patternsOfDay } from "../../shared/wpe/patterns";
import { TEMP_RISE_NORMAL_W1 } from "../../shared/wpe/tempNormals";
import fixture from "./fixtures-kochi-temp-days.json";

const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const days = (fixture as { days: Record<string, (string | null)[]> }).days;

/** 研究の側：前日（23・24時だけ値、ほかは欠測）と当日の観測の並び。 */
function obsOfDay(date: string, raw: (string | null)[]): Obs[] {
  const prev = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const p = Array.from({ length: 24 }, (_, i) => obsOf(prev, i + 1, { temp: i === 22 ? raw[0] : i === 23 ? raw[1] : null }));
  const d = Array.from({ length: 24 }, (_, i) => obsOf(date, i + 1, { temp: raw[i + 2] }));
  return [...p, ...d];
}

/** 本体の側：アプリと同じ読み方で、前日の 2時間を含む系列。 */
function seriesOfDay(date: string, raw: (string | null)[]) {
  const d0 = Date.parse(`${date}T00:00:00Z`);
  return {
    var: "hour.temp",
    key: "temp",
    unit: "℃",
    grain: "1h" as const,
    where: "47893",
    origin: "obs" as const,
    frame: { from: iso(d0 - 2 * H), to: iso(d0 + 24 * H) },
    points: raw.map((r, i) => {
      const t = iso(d0 + (i - 1) * H);
      if (r == null) return { t, val: { none: "absent" as const } };
      const c = numericCell(r, "temp");
      return { t, val: valOf({ temp: c.value, quality: { temp: c.quality }, raw: { temp: r }, provider: "JMA" } as never, "temp", "℃") };
    }),
  };
}

// 研究の「いつもの上がり」は、本体の表と同じもの（表そのものの一致は port.ts parity が 2016〜2022 の全データで確かめる）。
const base = { ...buildBaseline([], [1], [], () => null), table: new Map(TEMP_RISE_NORMAL_W1.flatMap((r, m) => r.map((v, h) => [`${String(m + 1).padStart(2, "0")}-${h + 1}-1`, v] as const))) };
const toState = (t: boolean | null | undefined) => (t === true ? "match" : t === false ? "no" : "unknown");

describe("研究と本体の判定が、実データの代表の日で同じ（R3-06）", () => {
  const ids = ["temp.fallSharp", "temp.riseUnusual"] as const;
  const seen: Record<string, Record<string, number>> = { "temp.fallSharp": {}, "temp.riseUnusual": {} };
  for (const [date, raw] of Object.entries(days)) {
    it(date, () => {
      const o = obsOfDay(date, raw);
      const only = new Set([date]);
      const research = {
        "temp.fallSharp": toState(tempType(o, { def: "A", dir: "drop", w: 2, X: 3.5, Y: 0 }, undefined, only).get(date)),
        "temp.riseUnusual": toState(tempType(o, { def: "D", dir: "rise", w: 1, X: 2, Y: 2 }, base, only).get(date)),
      };
      const mine = Object.fromEntries(patternsOfDay(seriesOfDay(date, raw), date).map((r) => [r.pattern.split("@")[0], r.state]));
      for (const id of ids) {
        expect(mine[id], id).toBe(research[id]);
        seen[id][research[id]] = (seen[id][research[id]] ?? 0) + 1;
      }
    });
  }
  it("代表の日の数と、3つの判定がどれも入っていること（照らし合わせが空回りしない）", () => {
    expect(Object.keys(days).length).toBe(166);
    for (const id of ids) for (const st of ["match", "no", "unknown"]) expect(seen[id][st] ?? 0, `${id} ${st}`).toBeGreaterThan(0);
  });
});
