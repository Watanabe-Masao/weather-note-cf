// 前の日からの変わり幅の入力（src/ui/changeRows.ts）：店の日から WPE の入口（dayDeltaOf）へ渡し、答えを図の形に並べる。
// 差・統計値・順位は演算の答えのまま（ここで数え直さない）。今日の差は作られない。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { fakeStore } from "../support/store";
import { changeInputOf } from "../../src/ui/changeRows";

const END = "2026-11-10";
const at = Date.parse("2026-11-20T03:00:00Z");
/** END までの 8 日の最高気温（古い順）。差は +1・−2・0・+4・−6・+1・−4.2。 */
const MAX = [15, 16, 14, 14, 18, 12, 13, 8.8];
const storeOf = (missing: string[] = []) =>
  fakeStore({
    days: Object.fromEntries(
      MAX.map((v, i) => {
        const d = addDays(END, i - MAX.length + 1);
        const row = { date: d, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: v, min: 5, rain: 0, sun: 5 } as WeatherRow;
        return [d, missing.includes(d) ? null : row];
      }),
    ),
    other: "ready",
    kind: "fixed",
    fetchedAt: at,
  });

describe("変わり幅の入力", () => {
  it("過ぎた日：この日の差と、1週間の中の順位の言葉。棒は日付の順", () => {
    const x = changeInputOf({ store: storeOf(), station: "47893", date: END, today: "2026-11-20", tk: "max" })!;
    expect(x.d).toBe(-4.2);
    const week = x.rows.find((r) => r.key === "7")!;
    expect(week.count).toBe("7日の中で");
    expect(week.say).toBe("下がった方から2番目");
    expect([week.lo, week.hi]).toEqual([-6, 4]);
    const last = x.days.at(-1)!;
    expect([last.date, last.d, last.v]).toEqual([END, -4.2, 8.8]);
    expect(x.days.at(-2)!.d).toBe(1);
  });
  it("値の無い日は、その日と次の日の差を作らない（棒は点線になる）。統計は分かった日だけ", () => {
    const x = changeInputOf({ store: storeOf([addDays(END, -3)]), station: "47893", date: END, today: "2026-11-20", tk: "max" })!;
    expect(x.days.filter((d) => d.date >= addDays(END, -3) && d.date <= addDays(END, -2)).map((d) => d.d)).toEqual([null, null]);
    expect(x.rows.find((r) => r.key === "7")!.count).toBe("5日の中で");
  });
  it("店が無ければ何も出さない", () => {
    expect(changeInputOf({ store: null, station: "47893", date: END, today: "2026-11-20", tk: "max" })).toBeNull();
  });
});
