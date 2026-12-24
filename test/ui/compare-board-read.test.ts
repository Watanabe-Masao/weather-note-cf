import { describe, expect, it } from "vitest";
import { cellNeedsWhy, cellShowsValue, columnState, COMPUTED_SERIES, comparePastOf, seriesField } from "../../src/compareBoardRead";
import { boardDiffCell } from "../support/signedText";

// 比べる表の、列の状態・値を出すか・無いわけ・差の欄（段1 比べ、rd-1a）。
// 12/11 に CompareBoard の中から移しただけ。決め方を変えていないことを、変種（読み込み中・失敗・範囲外・欠け・予報だけの行・観測方法の違い）で確かめる。

describe("列の状態（columnState）", () => {
  it("読み込めた日は ready、範囲の外でも読み込めていれば ready", () => {
    expect(columnState(false, "ready")).toBe("ready");
    expect(columnState(true, "ready")).toBe("ready");
  });
  it("範囲の外の薄い日は、読み込み中・失敗でも「範囲外」", () => {
    expect(columnState(true, "empty")).toBe("outside");
    expect(columnState(true, "error")).toBe("outside");
    expect(columnState(true, undefined)).toBe("outside");
  });
  it("範囲の中は日の状態のまま。状態が無ければ読み込み中", () => {
    expect(columnState(false, "error")).toBe("error");
    expect(columnState(false, undefined)).toBe("empty");
  });
});

describe("値を出すか・無いわけを付けるか", () => {
  it("読み込み中・失敗・範囲外の日は値を作らない", () => {
    for (const st of ["empty", "error", "outside"]) expect(cellShowsValue(st, false, "actual")).toBe(false);
    expect(cellShowsValue("ready", false, "actual")).toBe(true);
  });
  it("予報だけの行（降水確率など）は、予報の日でなければ出さず、無いわけも付けない", () => {
    expect(cellShowsValue("ready", true, "actual")).toBe(false);
    expect(cellShowsValue("ready", true, "forecast")).toBe(true);
    expect(cellNeedsWhy("ready", "", "probability", true, "actual")).toBe(false);
    expect(cellNeedsWhy("ready", "", "probability", true, "forecast")).toBe(true);
  });
  it("値が空か「—」のときだけ無いわけを付ける。値があれば付けない", () => {
    expect(cellNeedsWhy("ready", "", "max", false, "actual")).toBe(true);
    expect(cellNeedsWhy("ready", "—", "max", false, "actual")).toBe(true);
    expect(cellNeedsWhy("ready", "12.3", "max", false, "actual")).toBe(false);
  });
  it("読み込めていない日は、無いわけの印ではなく状態で見せる（付けない）", () => {
    expect(cellNeedsWhy("empty", "", "max", false, undefined)).toBe(false);
    expect(cellNeedsWhy("error", "", "max", false, undefined)).toBe(false);
  });
  it("計算で出す系列（寒暖差・肌感ほか）は、欠けても無いわけを付けない", () => {
    for (const k of COMPUTED_SERIES) expect(cellNeedsWhy("ready", "", k, false, "actual")).toBe(false);
  });
  it("時別から出す系列は、その時別の項目で無いわけを調べる", () => {
    expect(seriesField("visibilityMin")).toBe("visibility");
    expect(seriesField("pressureMax")).toBe("pressure");
    expect(seriesField("brightHours")).toBe("sun");
    expect(seriesField("max")).toBe("max");
  });
});

describe("差の欄（boardDiffCell）", () => {
  const yes = () => true;
  const no = () => false;
  it("両方に値があれば符号つきの差", () => {
    expect(boardDiffCell(12, 10, "℃", yes)).toEqual({ text: "+2.0", apart: false });
  });
  it("片方が欠けたら「—」。比べられるかは調べない", () => {
    let asked = false;
    const spy = () => ((asked = true), false);
    expect(boardDiffCell(null, 10, "℃", spy)).toEqual({ text: "—", apart: false });
    expect(boardDiffCell(12, null, "℃", spy)).toEqual({ text: "—", apart: false });
    expect(asked).toBe(false);
  });
  it("観測の方法が違う日どうしは、両方に値があっても「比べられない」", () => {
    expect(boardDiffCell(12, 10, "km", no).apart).toBe(true);
  });
});

describe("比べる表が過去の日の行だけか（comparePastOf）", () => {
  it("比べる日が今日より前・無いときは過去の行だけ。今日・先の日（予報）なら予報だけの行も", () => {
    expect(comparePastOf("2026-12-10", "2026-12-11")).toBe(true);
    expect(comparePastOf(null, "2026-12-11")).toBe(true);
    expect(comparePastOf("2026-12-11", "2026-12-11")).toBe(false);
    expect(comparePastOf("2026-12-14", "2026-12-11")).toBe(false);
  });
  it("うるう年の 2/29 も、日付の文字の順で決まる", () => {
    expect(comparePastOf("2028-02-29", "2028-03-01")).toBe(true);
  });
});
