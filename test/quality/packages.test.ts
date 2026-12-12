import { describe, expect, it } from "vitest";
import { signedDiff } from "../../src/design/format";
import { hourDiff, pairDiff } from "../../src/hourCompareRead";
import { boardDiffCell } from "../../src/compareBoardRead";
import { diffSentence, summaryCells, tableCells } from "../../src/ui/chartDiff";
import { checkMissingPair, COMMON } from "../support/packages/common";
import { checkDiff, DIFF } from "../support/packages/diff";
import { checkSentence, SENTENCE } from "../support/packages/sentence";
import { checkState, STATE } from "../support/packages/state";
import { checkPeriod, PERIOD, type PeriodTarget } from "../support/packages/period";
import { row } from "../support/weather";
import { dailyRadiation, hourlyExtreme } from "../../src/chartMetrics";
import { whyMissing } from "../../shared/availability";
import { checkDayShift, checkJstDay, DATES } from "../support/packages/dates";
import { checkInsufficient, checkSourceTag, MARKS } from "../support/packages/marks";
import { formatValue } from "../../src/design/format";
import { withInsufficientMark } from "../../src/compareBoardRead";
import { sourceTag } from "../../src/sourceTag";
import { addDays, jstToday } from "../../shared/dates";
import { matchDate } from "../../src/compare";

// 試験の層（docs/test-quality.md）：層 1 共通・層 2 型ごとのパッケージを、登録した関数に当てる。
// 失敗は関数ごとに別の試験として出る（何を壊しても落ちる大きな試験にしない）。

/** 型「差」と共通 C-a を当てる関数。none は欠けのときの「出さない」の形 */
const DIFF_TARGETS: { name: string; f: (a: unknown, b: unknown) => unknown; none: unknown }[] = [
  { name: "signedDiff（format.ts）", f: (a, b) => signedDiff(a, b, 1), none: "" },
  { name: "hourDiff（時刻ごとの読み取り、気温）", f: (a, b) => hourDiff("temp", "℃", a as number, b as number), none: "" },
  { name: "pairDiff（読み取りの対象と比較の差）", f: (a, b) => pairDiff(true, "temp", "℃", a as number, b as number), none: "" },
  { name: "boardDiffCell（比べる表の差の欄）", f: (a, b) => boardDiffCell(a as number, b as number, "℃", () => true).text, none: "—" },
  { name: "summaryCells（比べのまとめの行、上限なし）", f: (a, b) => summaryCells("max", a as number, b as number, 1).diff, none: "" },
];

describe("層 2 型「差」", () => {
  for (const t of DIFF_TARGETS) it(`${t.name}：${DIFF.checks.length} つの確かめ`, () => expect(checkDiff((a, b) => t.f(a, b)).join("\n")).toBe(""));
});

/** 型「値から文」を当てる関数（気温・桁 1・相手は「前年」にそろえる） */
const SENTENCE_TARGETS: { name: string; say: (a: number | null, b: number | null, future: boolean) => string | null }[] = [
  { name: "diffSentence（差の 1 文、グラフの読み取り）", say: (a, b, future) => diffSentence("最高気温", "℃", a, b, 1, "前年", future) },
];

describe("層 2 型「値から文」", () => {
  // 文は長いので、expect の比べ（途中で「…」に切られる）ではなく、外れた所をそのまま知らせる（壊して確かめるとき、誤答が見えるように）。
  for (const t of SENTENCE_TARGETS)
    it(`${t.name}：${SENTENCE.checks.length} つの確かめ`, () => {
      const errors = checkSentence(t.say);
      if (errors.length) throw new Error(errors.join("\n"));
    });
});

describe("層 1 共通 C-c（日付の境目）", () => {
  const fail = (errors: string[]) => {
    if (errors.length) throw new Error(errors.join("\n"));
  };
  it("jstToday（今の日本の日付）", () => fail(checkJstDay((ms) => jstToday(ms))));
  it("addDays（日を足す）", () => fail(checkDayShift(addDays)));
  it("matchDate 前日・1週前・1週後（比べる日）", () =>
    fail([
      ...checkDayShift((d) => matchDate(d, "yesterday"), [-1]),
      ...checkDayShift((d) => matchDate(d, "lastWeek"), [-7]),
      ...checkDayShift((d) => matchDate(d, "nextWeek"), [7]),
      ...checkDayShift((d, n) => matchDate(d, "custom", n)),
    ]));
});

describe("層 1 共通 C-b（印を運ぶ）", () => {
  const fail = (errors: string[]) => {
    if (errors.length) throw new Error(errors.join("\n"));
  };
  it("比べる表（値の欄と差の欄）", () =>
    fail(checkInsufficient((a, b, ins) => ({ a: withInsufficientMark(formatValue(a, "℃"), ins.a), b: withInsufficientMark(formatValue(b, "℃"), ins.b), diff: boardDiffCell(a, b, "℃", () => true, ins.a || ins.b).text }), "—")));
  it("比べのまとめの行（summaryCells）", () =>
    fail(checkInsufficient((a, b, ins) => summaryCells("max", a, b, 1, undefined, { insufficient: ins }), "")));
  it("グラフの読み取りの表（tableCells）", () =>
    fail(checkInsufficient((a, b, ins) => tableCells(a, b, 1, signedDiff, undefined, { unit: "℃", insufficient: ins }), "")));
  it("差の 1 文（diffSentence）", () =>
    fail(checkInsufficient((a, b, ins) => ({ diff: diffSentence("最高気温", "℃", a, b, 1, "前年", false, undefined, false, ins.a || ins.b) }), "最高気温は資料不足の値があるため、差は出せません")));
  it("出どころの札（sourceTag）", () => fail(checkSourceTag((r, kind) => sourceTag(r, kind))));
});

describe("層 2 型「状態」", () => {
  it("whyMissing（無いわけの正本、shared/availability.ts）", () => {
    const errors = checkState((x) => whyMissing({ ...x, station: "47893" }));
    if (errors.length) throw new Error(errors.join("\n"));
  });
});

/** 型「期間の代表」を当てる関数（その日の時間の行 → 日の値） */
const PERIOD_TARGETS: PeriodTarget[] = [
  { name: "hourlyExtreme 気圧の最低（要る 20 時間）", field: "pressure", make: "min", need: 20, f: (h) => hourlyExtreme(h, "pressure", "min") },
  { name: "hourlyExtreme 気圧の最高（要る 20 時間）", field: "pressure", make: "max", need: 20, f: (h) => hourlyExtreme(h, "pressure", "max") },
  { name: "hourlyExtreme 視程の最小（要る 20 時間）", field: "visibility", make: "min", need: 20, f: (h) => hourlyExtreme(h, "visibility", "min") },
  { name: "dailyRadiation 日の日射量（実績の日、24 時間）", field: "radiation", make: "sum", need: 24, f: (h) => dailyRadiation(row({ date: "2026-11-10", n: 10, type: "actual", provider: "JMA", radiation: null }), h, undefined, "47893") },
];

describe("層 2 型「期間の代表」", () => {
  for (const t of PERIOD_TARGETS)
    it(t.name, () => {
      const errors = checkPeriod(t);
      if (errors.length) throw new Error(errors.join("\n"));
    });
});

describe("層 1 共通 C-a（欠けを 0 として扱わない）", () => {
  for (const t of DIFF_TARGETS) it(`${t.name}`, () => expect(checkMissingPair(t.f, t.none).join("\n")).toBe(""));
});

// 確かめの確かめ：わざと誤った実装を、パッケージが落とすこと（docs/test-quality.md「試験の層」の工夫 1）
describe("確かめの確かめ（わざと誤った実装を落とす）", () => {
  const fmt = (d: number) => (d === 0 ? "±0.0" : d > 0 ? `+${d.toFixed(1)}` : `−${(-d).toFixed(1)}`);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const good = (a: number, b: number) => fmt(r1(r1(a) - r1(b)));
  it("正しい実装は、差の型を通る", () => expect(checkDiff(good)).toEqual([]));
  it("引いてから丸める実装を、D-2 で落とす", () => expect(checkDiff((a, b) => fmt(r1(a - b))).join()).toMatch(/D-2/));
  it("符号を見ない実装を、D-1 で落とす", () => expect(checkDiff((a, b) => fmt(Math.abs(r1(r1(a) - r1(b))))).join()).toMatch(/D-1/));
  it("0 を空にする実装を、D-3 で落とす", () => expect(checkDiff((a, b) => (r1(a) === r1(b) ? "" : good(a, b))).join()).toMatch(/D-3/));
  it("欠けを 0 にする実装を、C-a で落とす", () => {
    const zero = (a: unknown, b: unknown) => good(Number(a ?? 0) || 0, Number(b ?? 0) || 0);
    expect(checkMissingPair(zero, "").join()).toMatch(/C-a/);
  });
  const say = (a: number | null, b: number | null, future: boolean) => {
    if (a == null || b == null) return `${b == null ? "前年の" : "この日の"}最高気温を確認できず、差は出せません`;
    const d = r1(r1(a) - r1(b));
    return d === 0 ? `最高気温はどちらも ${r1(a).toFixed(1)}℃` : `最高気温は前年より ${Math.abs(d).toFixed(1)}℃ ${d > 0 ? "高い" : "低い"}${future ? "見込み" : ""}`;
  };
  it("正しい実装は、値から文の型を通る", () => expect(checkSentence(say)).toEqual([]));
  it("向きを逆にする実装を、S-1 で落とす", () => expect(checkSentence((a, b, f) => say(b, a, f)?.replace("前年より", "前年より") ?? null).join()).toMatch(/S-1/));
  it("「見込み」を付け忘れる実装を、S-5 で落とす", () => expect(checkSentence((a, b) => say(a, b, false)).join()).toMatch(/S-5/));
  it("欠けを 0 として文にする実装を、S-6 で落とす", () => expect(checkSentence((a, b, f) => say(a ?? 0, b ?? 0, f)).join()).toMatch(/S-6/));
  it("資料不足の印を落とす実装を、C-b1 で落とす", () => expect(checkInsufficient((a, b) => ({ a: formatValue(a, "℃"), b: formatValue(b, "℃"), diff: "—" }), "—").join()).toMatch(/C-b1/));
  it("資料不足でも差を出す実装を、C-b2 で落とす", () => expect(checkInsufficient((a, b, ins) => ({ a: withInsufficientMark(formatValue(a, "℃"), ins.a), diff: boardDiffCell(a, b, "℃", () => true).text }), "—").join()).toMatch(/C-b2/));
  it("予報の行に確定の札を付ける実装を、C-b4 で落とす", () => expect(checkSourceTag((r, kind) => (kind === "fixed" || r.provider === "Open-Meteo" ? "確定" : sourceTag(r, kind))).join()).toMatch(/C-b4/));
  it("読み込み中を欠測にする実装を、K-1 で落とす", () => expect(checkState((x) => (x.state === "empty" ? "absent" : whyMissing(x))).join()).toMatch(/K-1/));
  it("空欄を欠測にする実装を、K-4 で落とす", () => expect(checkState((x) => { const w = whyMissing(x); return w === "undetermined" ? "absent" : w; }).join()).toMatch(/K-4/));
  it("時間ごとの状態を見ない実装を、K-5 で落とす", () => expect(checkState((x) => whyMissing({ ...x, hoursState: undefined })).join()).toMatch(/K-5/));
  const naiveMax = (need: number, skipForecast: boolean) => (h: { type: string; pressure?: unknown }[]) => {
    const v = h.filter((x) => !skipForecast || x.type !== "forecast").map((x) => x.pressure).filter((x): x is number => typeof x === "number");
    return v.length >= need ? Math.max(...v) : null;
  };
  it("予報の時間を混ぜる実装を、P-2 で落とす", () => expect(checkPeriod({ name: "混ぜる", field: "pressure", make: "max", need: 20, f: naiveMax(20, false) }).join()).toMatch(/P-2/));
  it("要る時間を 1 つ少なくみる実装を、P-1 で落とす", () => expect(checkPeriod({ name: "19 時間", field: "pressure", make: "max", need: 20, f: naiveMax(19, true) }).join()).toMatch(/P-1/));
  it("UTC の日付を使う実装を、C-c1 で落とす", () => expect(checkJstDay((ms) => new Date(ms).toISOString().slice(0, 10)).join()).toMatch(/C-c1/));
  it("月の日数を 30 日とみなす実装を、C-c2 で落とす", () => {
    const naive = (d: string, n: number) => {
      const [y, m, day] = d.split("-").map(Number);
      let dd = day + n, mm = m, yy = y;
      if (dd > 30) { dd -= 30; mm += 1; }
      if (dd < 1) { dd += 30; mm -= 1; }
      if (mm > 12) { mm = 1; yy += 1; }
      if (mm < 1) { mm = 12; yy -= 1; }
      return `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
    };
    expect(checkDayShift(naive).join()).toMatch(/C-c2/);
  });
  it("欠けを「出さない」の形にしない実装を、C-a で落とす", () => {
    const keep = (a: unknown, b: unknown) => (a == null || b == null ? "—" : good(a as number, b as number));
    expect(checkMissingPair(keep, "").join()).toMatch(/C-a/);
  });
});

describe("パッケージの「確かめること」と「確かめられないこと」が書いてある", () => {
  for (const p of [COMMON, DATES, MARKS, DIFF, SENTENCE, STATE, PERIOD]) it(p.name, () => {
    expect(p.checks.length).toBeGreaterThan(0);
    expect(p.cannot.length).toBeGreaterThan(0);
  });
});
