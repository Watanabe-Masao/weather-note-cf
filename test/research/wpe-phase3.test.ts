// wpe-29 Phase 3：研究の計算（research/wpe-phase3/lib.ts）の反証試験。外部レビュー（12/5）の T01〜T16。
// 閾値は試験のための値で、採る値ではない。実データの前に、正常なデータでは見つからない誤りを落とす。
import { describe, expect, it } from "vitest";
import { buildBaseline, circDiff, dirOf, k1Block, k2Dim, mayFetch, mayUse, median, numOf, pick, type Obs, obsOf, shiftType, surgeType, tempChange, tempType } from "../../research/wpe-phase3/lib";

/** 1日ずつ、1〜24時の並び。`f(day, n)` で値を作る。 */
function series(days: string[], f: (d: string, n: number) => Partial<Obs>): Obs[] {
  return days.flatMap((date) => Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, temp: null, wind: null, dir: null, sun: null, rain: null, ...f(date, i + 1) })));
}

const D0 = "2018-03-09";
const D1 = "2018-03-10";
const D2 = "2018-03-11";

/** 前の日（D0）を足した D1 の並び。前の日は D1 の 1時の値のまま（境目で変化を作らない）。期間の先頭は前の値が無く「判定できない」になるので、実データでも前の日を取る（3-1）。 */
const withPrev = (f: (d: string, n: number) => Partial<Obs>) => series([D0, D1], (d, n) => (d === D0 ? f(D1, 1) : f(d, n)));

describe("気温（P3-01・02）", () => {
  // いつもの変化：3月の 9時は +6℃/3時間（30 日分で作る）
  const marchDays = Array.from({ length: 31 }, (_, i) => `2017-03-${String(i + 1).padStart(2, "0")}`);
  const usual = series(marchDays, (_, n) => ({ temp: n <= 9 ? 10 + Math.max(0, n - 6) * 2 : 16 }));
  const base = buildBaseline(usual, [3], [2016, 2017, 2018, 2019, 2020, 2021, 2022], tempChange);

  it("T01 実際は上がっている（+1℃）が、いつもより上がりが小さい：B は下がりと言ってしまう、D は言わない", () => {
    const day = withPrev((_, n) => ({ temp: n <= 6 ? 10 : n <= 9 ? 10 + (n - 6) / 3 : 11 }));
    const B = tempType(day, { def: "B", dir: "drop", w: 3, X: 2, Y: 2 }, base).get(D1);
    const D = tempType(day, { def: "D", dir: "drop", w: 3, X: 2, Y: 2 }, base).get(D1);
    expect(B).toBe(true); // B 単独の誤り（だから単独では採らない）
    expect(D).toBe(false);
  });

  it("T02 大きく下がったが、いつもの下がりと同じくらい：A は成り立つ、D は成り立たない（物理と珍しさを分ける）", () => {
    const evening = Array.from({ length: 31 }, (_, i) => `2017-03-${String(i + 1).padStart(2, "0")}`);
    const usualEve = series(evening, (_, n) => ({ temp: n <= 17 ? 15 : Math.max(11, 15 - (n - 17) * 4 / 3) }));
    const b = buildBaseline(usualEve, [3], [2017], tempChange);
    const day = withPrev((_, n) => ({ temp: n <= 17 ? 15 : Math.max(11, 15 - (n - 17) * 4 / 3) }));
    expect(tempType(day, { def: "A", dir: "drop", w: 3, X: 3, Y: 2 }).get(D1)).toBe(true);
    expect(tempType(day, { def: "D", dir: "drop", w: 3, X: 3, Y: 2 }, b).get(D1)).toBe(false);
  });

  it("T03 夜に大きく下がる：時刻だけで外さない", () => {
    const day = withPrev((_, n) => ({ temp: n < 23 ? 12 : 7 }));
    expect(tempType(day, { def: "A", dir: "drop", w: 1, X: 3, Y: 0 }).get(D1)).toBe(true);
  });

  it("T11 条件を満たしうる区間が欠測：成り立たないとせず、判定できない", () => {
    const day = withPrev((_, n) => ({ temp: n === 15 ? null : 12 }));
    expect(tempType(day, { def: "A", dir: "drop", w: 1, X: 3, Y: 0 }).get(D1)).toBeNull();
  });

  it("T12 日付の境目：前日 24時（＝当日 0時）→ 当日 1時の急な下がりを、当日の型として見落とさない", () => {
    const two = series([D0, D1, D2], (d, n) => ({ temp: d === D2 && n >= 1 ? 6 : 12 }));
    const got = tempType(two, { def: "A", dir: "drop", w: 1, X: 3, Y: 0 });
    expect(got.get(D2)).toBe(true);
    expect(got.get(D1)).toBe(false);
  });

  it("T14（版 2、レビュー R3-18）観測の刻み（0.1℃）どおりに判定する：5.1→1.6 は 3.5℃ の下がり（計算の誤差の 3.4999… で外さない）。3.4℃ は外す", () => {
    expect(5.1 - 1.6).toBeLessThan(3.5); // 丸めないとこうなる
    const at = (hi: number, lo: number) => withPrev((_, n) => ({ temp: n < 12 ? hi : lo }));
    expect(tempType(at(5.1, 1.6), { def: "A", dir: "drop", w: 1, X: 3.5, Y: 0 }).get(D1)).toBe(true);
    expect(tempType(at(5.1, 1.7), { def: "A", dir: "drop", w: 1, X: 3.5, Y: 0 }).get(D1)).toBe(false);
  });

  it("T16 いつもの変化を、評価の期間の値で作り直そうとしたら止める", () => {
    const evalDays = series(["2023-03-01"], () => ({ temp: 10 }));
    expect(() => buildBaseline(evalDays, [3], [2016, 2017, 2018, 2019, 2020, 2021, 2022], tempChange)).toThrow();
  });

  it("いつもの変化の数が足りない（K9 未満）ときは、推し量らずに判定できない", () => {
    const few = series(["2017-04-01", "2017-04-02"], () => ({ temp: 10 }));
    const b = buildBaseline(few, [3], [2017], tempChange);
    const day = series(["2018-04-04", "2018-04-05"], (_, n) => ({ temp: n < 12 ? 10 : 5 }));
    expect(tempType(day, { def: "D", dir: "drop", w: 3, X: 3, Y: 2 }, b).get("2018-04-05")).toBeNull();
  });
});

describe("風の急な強まり（P3-03）", () => {
  it("T04 いちばん大きな上がり（+4）と、いちばん強い風（9）が別の時刻：成り立たない", () => {
    const W: Record<number, number> = { 5: 1, 6: 5, 11: 3, 12: 5, 13: 7, 14: 8, 15: 9 };
    const day = withPrev((_, n) => ({ wind: W[n] ?? 3 }));
    // 6時：1→5（+4 ＝いちばん大きな上がり、到達 5）。12〜15時は +2・+2・+1・+1 で 9 まで（いちばん強い風）。X=4 と Y=7 を同じ組で満たす組は無い。
    expect(surgeType(day, { w: 1, X: 4, Y: 7 }).get(D1)).toBe(false);
  });

  it("T05 いちばん大きな上がりの組は Y を満たさないが、2番目の上がりの組が両方を満たす：成り立つ", () => {
    const day = withPrev((_, n) => ({ wind: n === 5 ? 0 : n === 6 ? 6 : n === 14 ? 4 : n === 15 ? 9 : 3 }));
    // 6時：0→6（+6、到達 6）＝いちばん大きな上がり。15時：4→9（+5、到達 9）＝両方を満たす。
    expect(surgeType(day, { w: 1, X: 4, Y: 7 }).get(D1)).toBe(true);
  });
});

describe("風向の変化（P3-04・P3-16）", () => {
  it("T06 350° と 10° の差は 20°", () => expect(circDiff(350, 10)).toBe(20));
  it("T07 0° と 180° の差は 180°", () => expect(circDiff(0, 180)).toBe(180));

  it("T08 静穏 → 北風：静穏を 0° としない（向きの変化にしない）", () => {
    const day = withPrev((_, n) => ({ wind: n < 12 ? 0.2 : 4, dir: n < 12 ? "calm" : 0 }));
    expect(shiftType(day, { def: "SA", w: 1, theta: 90, V: 1 }).get(D1)).toBe(false);
  });

  it("T09 弱い風の中の大きな向きの変化：最低の風速で外す", () => {
    const day = withPrev((_, n) => ({ wind: 0.8, dir: n < 12 ? 0 : 180 }));
    expect(shiftType(day, { def: "SA", w: 1, theta: 90, V: 1 }).get(D1)).toBe(false);
  });

  it("T10 北 → 東 → 北（一時的な振れ）：S-A は変化と言う、S-D は言わない。北 → 東が続く（切り替わり）は S-D も言う", () => {
    const swing = withPrev((_, n) => ({ wind: 4, dir: n === 12 ? 90 : 0 }));
    expect(shiftType(swing, { def: "SA", w: 1, theta: 90, V: 1 }).get(D1)).toBe(true);
    expect(shiftType(swing, { def: "SD", w: 1, theta: 90, V: 1, n: 2, r: 0.8 }).get(D1)).toBe(false);
    const change = withPrev((_, n) => ({ wind: 4, dir: n < 12 ? 0 : 90 }));
    expect(shiftType(change, { def: "SD", w: 1, theta: 90, V: 1, n: 2, r: 0.8 }).get(D1)).toBe(true);
  });

  it("T13 資料不足・準正常・疑問値の印のある風向・数の値は使わない（正常な値として採らない）", () => {
    expect(dirOf("北北西]")).toBeNull();
    expect(dirOf("北北西)")).toBeNull();
    expect(dirOf("北北西")).toBe(337.5);
    expect(dirOf("北")).toBe(0);
    expect(dirOf("静穏")).toBe("calm");
    expect(numOf("12.3)")).toBeNull();
    expect(numOf("12.3#")).toBeNull();
    expect(numOf("×")).toBeNull();
    expect(numOf("12.3")).toBe(12.3);
  });

  it("T13b 表の1行の読み：雨・日照の -- は 0、日照の空欄（夜）は 0、気温の -- と印のある風向は使わない", () => {
    const o = obsOf("2018-03-10", 3, { temp: "--", wind: "3.2)", direction: "北]", sun: "", rain: "--" });
    expect(o).toEqual({ date: "2018-03-10", n: 3, temp: null, wind: null, dir: null, sun: 0, rain: 0 });
    expect(obsOf("2018-03-10", 12, { temp: "12.1", wind: "4.0", direction: "南", sun: "0.6", rain: "1.5" })).toEqual({ date: "2018-03-10", n: 12, temp: 12.1, wind: 4, dir: 180, sun: 0.6, rain: 1.5 });
  });
});

describe("集計（K2 の段の中央値）", () => {
  it("中央値：数が偶数なら真ん中の2つの平均（大きい方にしない。レビュー 12/5 の指摘）", () => {
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([3, 1, 2])).toBe(2);
  });
});

describe("候補の選び方（6-1 の 5、v3 H4）", () => {
  it("単純な方を採る（まとまりの差が大きくても、1〜4 を満たしていれば）。同じ単純さならまとまりの差が小さい方。B は採らない。無ければ採用なし", () => {
    const rows = [
      { id: "D1", def: "D", k1Block: 0.05, T: 50 },
      { id: "A1", def: "A", k1Block: 0.2, T: 50 },
      { id: "A2", def: "A", k1Block: 0.1, T: 40 },
      { id: "A3", def: "A", k1Block: 0.1, T: 60 },
      { id: "B1", def: "B", k1Block: 0.01, T: 50 },
    ];
    expect(pick(rows)?.id).toBe("A3"); // まとまりの差が同じなら成り立つ日が多い方
    expect(pick(rows.filter((r) => r.def !== "A"))?.id).toBe("D1");
    expect(pick(rows.filter((r) => r.def === "B"))).toBeNull();
    expect(pick([])).toBeNull();
  });
});

describe("K1 の見込みと K2（v3 H1・H4）", () => {
  it("K1 の見込み：まとまりを、まとまりを含む全体ではなく残りの年と比べる（全体と比べると甘くなる）", () => {
    const r: Record<number, number> = { 2016: 0.1, 2017: 0.1, 2018: 0.1, 2019: 0.1, 2020: 0.15, 2021: 0.15, 2022: 0.15 };
    const rateOf = (ys: number[]) => ys.reduce((a, y) => a + r[y], 0) / ys.length;
    // 2020〜2022（0.15）と残り（0.10）の差は 50%。全体（0.121）と比べると 23.5% に縮んで ±30% に入ってしまう。
    expect(k1Block([2016, 2017, 2018, 2019, 2020, 2021, 2022], 3, rateOf)).toBeCloseTo(0.5, 6);
  });

  it("K2：値が3つ以下の次元は見ない。端は不合格。前後1段が中央値の2倍を超えたら不合格", () => {
    expect(k2Dim([1, 2, 3], [0.1, 0.2, 0.3], 1)).toBeNull();
    expect(k2Dim([1, 2, 3, 4], [0.1, 0.2, 0.3, 0.4], 0)?.edge).toBe(true);
    expect(k2Dim([1, 2, 3, 4, 5], [0.1, 0.11, 0.12, 0.3, 0.31], 2)?.pass).toBe(false);
    expect(k2Dim([1, 2, 3, 4, 5], [0.1, 0.11, 0.12, 0.13, 0.14], 2)?.pass).toBe(true);
  });
});

describe("取ってよい期間（P3-12）", () => {
  it("T15 承認の印が無ければ、評価の期間の年は取らない（気温は 2023 から、風は 2021 から）", () => {
    expect(mayFetch("temp", 2022, false)).toBe(true);
    expect(mayFetch("temp", 2023, false)).toBe(false);
    expect(mayFetch("wind", 2020, false)).toBe(true);
    expect(mayFetch("wind", 2021, false)).toBe(false);
    expect(mayFetch("wind", 2021, true)).toBe(true);
  });

  it("T15b 承認のあとも、評価の期間の終わりより後は使わない：風は第1段の 2023-03-01 まで（移設の日 2023-03-02 と第2段は使わない）、気温は 2025-12-31 まで", () => {
    expect(mayUse("wind", "2020-12-31", false)).toBe(true);
    expect(mayUse("wind", "2021-01-01", false)).toBe(false);
    expect(mayUse("wind", "2023-03-01", true)).toBe(true);
    expect(mayUse("wind", "2023-03-02", true)).toBe(false);
    expect(mayUse("wind", "2024-06-01", true)).toBe(false);
    expect(mayUse("temp", "2023-01-01", false)).toBe(false);
    expect(mayUse("temp", "2025-12-31", true)).toBe(true);
    expect(mayUse("temp", "2026-01-01", true)).toBe(false);
  });

  it("T15c 風の第2段（移設のあと）は、第2段の承認の印があるときだけ 2023-03-03〜2025-12-31。移設の日 2023-03-02 はどちらでも使わない", () => {
    expect(mayUse("wind", "2023-03-03", true)).toBe(false);
    expect(mayUse("wind", "2023-03-03", true, true)).toBe(true);
    expect(mayUse("wind", "2025-12-31", true, true)).toBe(true);
    expect(mayUse("wind", "2023-03-02", true, true)).toBe(false);
    expect(mayUse("wind", "2026-01-01", true, true)).toBe(false);
    expect(mayUse("wind", "2023-03-01", true, true)).toBe(true);
    expect(mayUse("wind", "2024-01-01", false, true)).toBe(true); // 第2段の承認だけでも第2段は使える（第1段の評価の期間は使わない）
    expect(mayUse("wind", "2022-01-01", false, true)).toBe(false);
  });
});
