import { describe, expect, it } from "vitest";
import { averageWord, fewDaysNote, hourValueWhy, jmaSameHour } from "../../src/hourCompareRead";
import { devPairDiff, jmaDiffCell } from "../support/signedText";
import { hourDiff, pairDiff } from "../support/diffText";
import { row } from "../support/weather";

// 時刻ごとの比べの読み取りの枠で、差を出すか・どの言葉にするか（段1 比べ、rd-1a）。
// 12/11 に HourCompare の中から移しただけ。決め方を変えていないことを、変種（欠け・予報の時間・視程の 20・日数の欠け）で確かめる。

describe("2 つの値の差（hourDiff・pairDiff）", () => {
  it("ふつうは符号つきの差、片方が欠けたら空", () => {
    expect(hourDiff("temp", "℃", 12.5, 10)).toBe("+2.5");
    expect(hourDiff("temp", "℃", 10, 12.5)).toBe("−2.5");
    expect(hourDiff("temp", "℃", null, 10)).toBe("");
    expect(hourDiff("temp", "℃", 10, null)).toBe("");
  });

  it("視程は 20 がからむと、値の表と同じ決まり（下の端どうしを切り捨て、両方 20 なら不明。固定の答えは test/data/visibility-diff.test.ts）", () => {
    expect(hourDiff("visibility", "km", 20, 12.04)).toBe("+7.9以上");
    expect(hourDiff("visibility", "km", 20, 19.97)).toBe("長い（差は不明）");
    expect(hourDiff("visibility", "km", 20, 20)).toBe("不明");
  });

  it("比べる日が無いとき・日照時間（h）は差を出さない", () => {
    expect(pairDiff(false, "temp", "℃", 12, 10)).toBe("");
    expect(pairDiff(true, "sun", "h", 1, 0)).toBe("");
    expect(pairDiff(true, "temp", "℃", 12, 10)).toBe("+2.0");
  });
});

describe("手前の期間の代表と日数の注", () => {
  it("視程は中央値、ほかは平均", () => {
    expect(averageWord("visibility")).toBe("中央値");
    expect(averageWord("temp")).toBe("平均");
  });

  it("値のあった日が期間より少ないときだけ、少ない方の日数を添える（視程だけ）", () => {
    expect(fewDaysNote("visibility", [7, 7], 7)).toBe("");
    expect(fewDaysNote("visibility", [5, 6], 7)).toBe("（5日）");
    expect(fewDaysNote("visibility", [undefined, 6], 7)).toBe("（6日）"); // 比較の日の欠け
    expect(fewDaysNote("visibility", [null, undefined], 7)).toBe("");
    expect(fewDaysNote("temp", [3], 7)).toBe(""); // 平均には添えない
  });
});

describe("手前との差どうしの差（devPairDiff）", () => {
  it("対象のずれ − 比較のずれ", () => {
    expect(devPairDiff("temp", "℃", 12, 10, 9, 8)).toBe("+1.0"); // (2) − (1)
  });

  it("どれか 1 つでも欠けたら空", () => {
    expect(devPairDiff("temp", "℃", null, 10, 9, 8)).toBe("");
    expect(devPairDiff("temp", "℃", 12, 10, 9, null)).toBe("");
  });

  it("視程で 20（以上）がからむと、ずれの差は分からない（空）", () => {
    expect(devPairDiff("visibility", "km", 20, 15, 10, 8)).toBe("");
    expect(devPairDiff("visibility", "km", 12, 15, 10, 20)).toBe("");
    expect(devPairDiff("visibility", "km", 12, 15, 10, 8)).toBe("−5.0"); // (12−15) − (10−8)
  });
});

describe("気象庁の予報との差の欄（jmaDiffCell）", () => {
  const base = { observed: 14.2, forecastHour: false, jmaSame: 13, jmaNear: "13.0", unit: "℃" };

  it("同じ時刻の予報と観測があれば差", () => {
    expect(jmaDiffCell(base)).toEqual({ kind: "diff", text: "+1.2" });
  });

  it("予報の時間（観測でない）なら比べない", () => {
    expect(jmaDiffCell({ ...base, forecastHour: true })).toEqual({ kind: "none" });
  });

  it("観測が欠けたら出さない", () => {
    expect(jmaDiffCell({ ...base, observed: null })).toEqual({ kind: "none" });
  });

  it("予報が近い時刻の値しか無いときは、差を出さず理由を（DS-05）", () => {
    expect(jmaDiffCell({ ...base, jmaSame: null, jmaNear: "15.0（15時）" })).toEqual({ kind: "why" });
  });

  it("予報の点が無い（近い時刻も「—」）なら何も出さない", () => {
    expect(jmaDiffCell({ ...base, jmaSame: null, jmaNear: "—" })).toEqual({ kind: "none" });
  });

  it("予報と同じ値なら差は「±0.0」（0 を欠けと取り違えない。桁は気温の 1 桁）", () => {
    expect(jmaDiffCell({ ...base, observed: 13 })).toEqual({ kind: "diff", text: "±0.0" });
  });
});

// 決まり 9（外の審査 R-02）：予報との差は同じ時刻どうしだけ。気象庁の予報は 3 時間ごと（12・15・18 時…）。
// 期待値は固定の答え。間の時刻（14 時）は近い 15 時の値を使わず、差を出さずに理由（why）。
describe("予報との差は同じ時刻だけ（jmaSameHour）", () => {
  const points = [
    { hour: 12, v: 14.2 },
    { hour: 15, v: 13.0 },
    { hour: 18, v: null },
  ];
  it("ちょうどの時刻だけ値を返し、間の時刻・値の無い点は null", () => {
    expect([12, 13, 14, 15, 18].map((h) => String(jmaSameHour(points, h))).join(" ")).toBe("14.2 null null 13 null");
  });
  it("14 時の観測 15.6 は、15 時の予報 13.0 と差を取らず、理由を出す", () => {
    const cell = jmaDiffCell({ observed: 15.6, forecastHour: false, jmaSame: jmaSameHour(points, 14), jmaNear: "13.0（15時）", unit: "℃" });
    expect(cell).toEqual({ kind: "why" });
  });
  it("15 時の観測 15.6 は 15 時の予報 13.0 との差 +2.6", () => {
    const cell = jmaDiffCell({ observed: 15.6, forecastHour: false, jmaSame: jmaSameHour(points, 15), jmaNear: "13.0（15時）", unit: "℃" });
    expect(cell).toEqual({ kind: "diff", text: "+2.6" });
  });
});

// 状態の見せ方 S9（12/12 J1）：読み取りで値が無い時刻は無いわけ（正本 whyMissing の id）。期待値は固定の答え。
describe("読み取りの無いわけ（hourValueWhy）", () => {
  const D = "2026-11-10";
  const base = { hour: 14, id: "temp" as const, date: D, today: "2026-11-12", station: "47893", dayState: "ready" as const };
  const at14 = (raw: string) => [row({ date: D, n: 14, type: "actual", provider: "JMA", temp: null, raw: { temp: raw } })];
  it("その時刻の書き方で：× は欠測、/// は観測値なし、空欄は判定できない", () => {
    expect(["×", "///", ""].map((raw) => hourValueWhy({ ...base, rows: at14(raw), hoursState: "ready" })).join(" ")).toBe("absent unobserved undetermined");
  });
  it("ほかの時刻の × はこの時刻の理由にしない（その時刻の行が無い過ぎた日は判定できない）", () => {
    const rows = [row({ date: D, n: 13, type: "actual", provider: "JMA", temp: null, raw: { temp: "×" } })];
    expect(hourValueWhy({ ...base, rows, hoursState: "ready" })).toBe("undetermined");
  });
  it("時間ごとの記録が読み込み中は null（骨組み）、取れなかったは取得失敗", () => {
    expect([hourValueWhy({ ...base, rows: [], hoursState: "empty" }), hourValueWhy({ ...base, rows: [], hoursState: "error" })].join(" ")).toBe(" failed");
  });
  it("先の日（予報）で行が無いのは対象外。降水確率は予報だけの項目なので無いわけにしない", () => {
    expect(hourValueWhy({ ...base, date: "2026-11-20", rows: [], hoursState: "ready" })).toBe("outside");
    expect(hourValueWhy({ ...base, id: "probability", rows: [], hoursState: "ready" })).toBeNull();
  });
});

describe("読み取りの無いわけ：夜の日照（S6、12/12 #962 の見落とし）", () => {
  it("夜 2 時の日照の空欄は理由のある空欄で、欠測にしない（null：印を付けない）。昼 12 時の空欄は判定できない", () => {
    const at = (n: number) => [row({ date: "2026-11-10", n, type: "actual", provider: "JMA", sun: null, raw: { sun: "" } })];
    const base = { id: "sun" as const, date: "2026-11-10", today: "2026-11-12", station: "47893", dayState: "ready" as const, hoursState: "ready" as const };
    expect(`${hourValueWhy({ ...base, rows: at(2), hour: 2 })} ${hourValueWhy({ ...base, rows: at(12), hour: 12 })}`).toBe("null undetermined");
  });
});
