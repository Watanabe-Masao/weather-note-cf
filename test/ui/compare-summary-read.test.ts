import { describe, expect, it } from "vitest";
import { chosenRows, extremeNoteParts, otherYear, relativeDay, splitBound, sunMinutes, windDirWord } from "../../src/compareSummaryRead";

// 比べのまとめの、日の呼び方・日の出の差・主な風向・極値の添え書き・上限つきの差・並べる行（段1 比べ、rd-1a）。
// 12/11 に CompareSummary の中から移しただけ。決め方を変えていないことを、変種（月末・年末・うるう年・欠け・風の無い日・途中の日）で確かめる。

describe("日の呼び方（relativeDay）", () => {
  it("今日・昨日・明日。それ以外は無し", () => {
    expect(relativeDay("2026-12-11", "2026-12-11")).toBe("今日");
    expect(relativeDay("2026-12-10", "2026-12-11")).toBe("昨日");
    expect(relativeDay("2026-12-12", "2026-12-11")).toBe("明日");
    expect(relativeDay("2026-12-09", "2026-12-11")).toBeNull();
  });
  it("月末・年末・うるう年をまたいでも、暦の前後の日", () => {
    expect(relativeDay("2026-11-30", "2026-12-01")).toBe("昨日");
    expect(relativeDay("2027-01-01", "2026-12-31")).toBe("明日");
    expect(relativeDay("2028-02-29", "2028-03-01")).toBe("昨日");
    expect(relativeDay("2027-02-28", "2027-03-01")).toBe("昨日");
  });
});

describe("日の出の差（sunMinutes）", () => {
  it("丸めた時刻どうしの差", () => {
    expect(sunMinutes(410.4, 403.2)).toBe("+7分");
    expect(sunMinutes(403.2, 406.6)).toBe("−4分");
    expect(sunMinutes(400.4, 399.6)).toBe("±0");
  });
  it("片方が無ければ空", () => {
    expect(sunMinutes(null, 400)).toBe("");
    expect(sunMinutes(400, null)).toBe("");
  });
});

describe("主な風向の言葉（windDirWord）", () => {
  const S = ["北", "北北東", "北東"];
  it("最頻の向きがあれば、その方位", () => {
    expect(windDirWord({ n: 20, calm: 4, mode: 2 }, S)).toBe("北東");
  });
  it("風はあるが最頻が決まらなければ「定まらない」。静穏だけの日も同じ", () => {
    expect(windDirWord({ n: 20, calm: 0, mode: null }, S)).toBe("定まらない");
    expect(windDirWord({ n: 0, calm: 24, mode: null }, S)).toBe("定まらない");
  });
  it("風の記録が無い（欠け）なら無し", () => {
    expect(windDirWord({ n: 0, calm: 0, mode: null }, S)).toBeNull();
    expect(windDirWord(null, S)).toBeNull();
  });
});

describe("時間から出す極値の添え書き（extremeNoteParts）", () => {
  it("どちらかが観測できた範囲なら、その側にだけ書く", () => {
    expect(extremeNoteParts({ kind: "partial", text: "21時間" }, null)).toEqual({ partial: { a: "21時間", b: "" }, waiting: [] });
    expect(extremeNoteParts(undefined, { kind: "partial", text: "20時間" })).toEqual({ partial: { a: "", b: "20時間" }, waiting: [] });
  });
  it("今日の途中の「まだ」は、同じ文なら 1 行にまとめる", () => {
    const w = { kind: "waiting" as const, text: "今日の分は観測がそろってから" };
    expect(extremeNoteParts(w, w)).toEqual({ partial: null, waiting: [w.text] });
  });
  it("何も無ければ何も書かない", () => {
    expect(extremeNoteParts(null, null)).toEqual({ partial: null, waiting: [] });
  });
});

describe("上限つきの差（splitBound）", () => {
  it("「以上・以下」を分け、言葉は変えない", () => {
    expect(splitBound("−18.3以下")).toEqual({ head: "−18.3", bound: "以下" });
    expect(splitBound("+7.9以上")).toEqual({ head: "+7.9", bound: "以上" });
    expect(splitBound("+1.2")).toEqual({ head: "+1.2", bound: null });
    expect(splitBound("")).toEqual({ head: "", bound: null });
  });
});

describe("並べる行と年", () => {
  const rows = [
    { key: "max", metric: "temp" },
    { key: "temp", metric: "temp", minor: true },
    { key: "rain", metric: "rain" },
  ];
  it("選んだ項目の主な行だけ（小さな行を除く）。項目が無ければ気温", () => {
    expect(chosenRows(rows, "rain").map((r) => r.key)).toEqual(["rain"]);
    expect(chosenRows(rows, undefined).map((r) => r.key)).toEqual(["max"]);
  });
  it("その項目の行が無ければ全部", () => {
    expect(chosenRows(rows, "wind").map((r) => r.key)).toEqual(["max", "temp", "rain"]);
  });
  it("比べる日が別の年なら年を添える。比べる日が無ければ添えない", () => {
    expect(otherYear("2026-12-11", "2025-12-11")).toBe(true);
    expect(otherYear("2026-12-11", "2026-11-11")).toBe(false);
    expect(otherYear("2026-12-11", null)).toBe(false);
  });
});
