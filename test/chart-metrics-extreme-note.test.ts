// 日の気圧（と視程）の最高・最低の添え書き（src/chartMetrics.ts extremeNote、12/4 16:30 渡辺さん）。
// - 今日だけ：観測が 20 時間分そろう前は、空のまま理由を 1 行（過去の欠けた日には出さない）。
// - 20〜23 時間の観測から出した値には「観測できた範囲」。24 時間そろえば何も付けない。
import { describe, expect, it } from "vitest";
import { extremeNote, hourlyExtreme } from "../src/chartMetrics";

const TODAY = "2026-12-04";
const hour = (date: string, n: number, type: "actual" | "forecast" = "actual", extra: Record<string, unknown> = { pressure: 1012 + (n % 3) }) => ({
  date,
  n,
  type,
  provider: "JMA",
  raw: {},
  quality: {},
  ...extra,
});
/** 観測 `obs` 時間（1 時〜）、残りは予報の時間。 */
const day = (date: string, obs: number, total = 24) => Array.from({ length: total }, (_, i) => hour(date, i + 1, i < obs ? "actual" : "forecast"));

describe("気圧の最高・最低の添え書き", () => {
  it("今日・観測 19 時間：値は空、理由の 1 行", () => {
    const h = day(TODAY, 19);
    expect(hourlyExtreme(h, "pressure", "max")).toBeNull();
    expect(extremeNote(h, "pressure", TODAY, TODAY)).toEqual({ kind: "waiting", text: "気圧の最高・最低は、観測が20時間分そろってから表示します。" });
  });
  it("過去の日・観測 19 時間（欠けた日）：理由は出さない", () => {
    const past = "2026-12-01";
    const h = day(past, 19, 19);
    expect(hourlyExtreme(h, "pressure", "max")).toBeNull();
    expect(extremeNote(h, "pressure", past, TODAY)).toBeNull();
  });
  it("観測 22 時間：「観測できた範囲」（今日でも過去の日でも）", () => {
    expect(extremeNote(day(TODAY, 22), "pressure", TODAY, TODAY)).toEqual({ kind: "partial", hours: 22, text: "観測できた範囲" });
    expect(extremeNote(day("2026-12-01", 22, 22), "pressure", "2026-12-01", TODAY)).toEqual({ kind: "partial", hours: 22, text: "観測できた範囲" });
    expect(hourlyExtreme(day(TODAY, 22), "pressure", "max")).not.toBeNull();
  });
  it("観測 20 時間：「観測できた範囲」", () => {
    expect(extremeNote(day(TODAY, 20), "pressure", TODAY, TODAY)?.kind).toBe("partial");
  });
  it("観測 24 時間：何も付けない", () => {
    expect(extremeNote(day(TODAY, 24), "pressure", TODAY, TODAY)).toBeNull();
    expect(extremeNote(day("2026-12-01", 24), "pressure", "2026-12-01", TODAY)).toBeNull();
  });
  it("予報の日（すべて予報の時間）：何も付けない", () => {
    expect(extremeNote(day("2026-12-06", 0), "pressure", "2026-12-06", TODAY)).toBeNull();
  });
  it("時間がまだ無い・その地点に気圧が無い（今日でも）：理由は出さない（そろう見込みが無い）", () => {
    expect(extremeNote(null, "pressure", TODAY, TODAY)).toBeNull();
    expect(extremeNote([], "pressure", TODAY, TODAY)).toBeNull();
    const none = Array.from({ length: 12 }, (_, i) => hour(TODAY, i + 1, "actual", {}));
    expect(extremeNote(none, "pressure", TODAY, TODAY)).toBeNull();
  });
  it("予報から借りた気圧は観測の時間に数えない", () => {
    const h = [...day(TODAY, 21, 21), ...[22, 23, 24].map((n) => hour(TODAY, n, "actual", { pressure: 1000, origin: { pressure: "forecast" } }))];
    expect(extremeNote(h, "pressure", TODAY, TODAY)).toEqual({ kind: "partial", hours: 21, text: "観測できた範囲" });
  });
});

describe("視程も同じ（項目の名前だけ違う）", () => {
  const vis = (date: string, obs: number) => Array.from({ length: 24 }, (_, i) => hour(date, i + 1, i < obs ? "actual" : "forecast", { visibility: 20 }));
  it("今日・観測 12 時間：視程の理由", () => {
    expect(extremeNote(vis(TODAY, 12), "visibility", TODAY, TODAY)).toEqual({ kind: "waiting", text: "視程の最小・最大は、観測が20時間分そろってから表示します。" });
  });
  it("観測 23 時間：「観測できた範囲」、24 時間：なし", () => {
    expect(extremeNote(vis(TODAY, 23), "visibility", TODAY, TODAY)?.kind).toBe("partial");
    expect(extremeNote(vis(TODAY, 24), "visibility", TODAY, TODAY)).toBeNull();
  });
});
