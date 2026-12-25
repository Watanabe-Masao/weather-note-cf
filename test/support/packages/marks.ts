// 層 1：共通 C-b（印を出力まで運ぶ）。docs/test-quality.md「試験の層」。答えは固定の表（手で書いた値）。
// 資料不足（気象庁の「]」）と、値の出どころの札（確定・暫定・速報・府県・週間・補完）を、出す所が落とさないか。
import type { WeatherRow } from "../../../shared/types";
import { row } from "../weather";

export const MARKS = {
  name: "共通 C-b（印を運ぶ）",
  checks: [
    "C-b1 資料不足の値は、値を残して「]」を添える（値を消さない・印を落とさない）。資料不足でない側には付けない",
    "C-b2 どちらかが資料不足なら、差・差の文を作らない（DS-10「まとめの文には入れない」、12/12 渡辺さん）",
    "C-b3 資料不足が無ければ、差はふつうに出る（印のせいで差を消さない）",
    "C-b4 出どころの札：予報の行に実績の札（確定・暫定・速報）を付けない。実績の行に予報の札（府県・週間・補完）を付けない",
  ],
  cannot: [
    "時別から出す値（気圧・視程の最高・最低）の資料不足の時間を外すこと（→ 型「期間の代表」：chartMetrics の hourValues）",
    "予報の日の中で、気象庁に無い項目だけ Open-Meteo の点線（omValue）→ 個別",
    "札の説明（ⓘ の中の文）→ 見た目の最低限",
    "暫定値があとで確定値に直ること（訂正）→ 保存の層の台帳（mt-1）",
  ],
} as const;

export type MarkCells = { a?: string; b?: string; diff: string | null };
type Show = (a: number | null, b: number | null, ins: { a: boolean; b: boolean }) => MarkCells;

const TABLE: { a: number | null; b: number | null; ins: { a: boolean; b: boolean }; want: { a?: string; b?: string; diffNone: boolean }; check: string }[] = [
  { a: 12.3, b: 10, ins: { a: true, b: false }, want: { a: "12.3]", b: "10.0", diffNone: true }, check: "C-b1・C-b2" },
  { a: 12.3, b: 10, ins: { a: false, b: true }, want: { a: "12.3", b: "10.0]", diffNone: true }, check: "C-b1・C-b2" },
  { a: 12.3, b: 10, ins: { a: false, b: false }, want: { a: "12.3", b: "10.0", diffNone: false }, check: "C-b3" },
];

/** C-b1〜C-b3。none は差を作らないときの形（関数ごと）。差を出すときは「+2.3」を含むこと */
export function checkInsufficient(show: Show, none: string | null): string[] {
  return TABLE.flatMap(({ a, b, ins, want, check }) => {
    const got = show(a, b, ins);
    const out: string[] = [];
    if (want.a !== undefined && got.a !== undefined && got.a !== want.a) out.push(`${check} 対象 ${a}（資料不足 ${ins.a}）は ${JSON.stringify(want.a)} のはずが ${JSON.stringify(got.a)}`);
    if (want.b !== undefined && got.b !== undefined && got.b !== want.b) out.push(`${check} 比較 ${b}（資料不足 ${ins.b}）は ${JSON.stringify(want.b)} のはずが ${JSON.stringify(got.b)}`);
    if (want.diffNone && got.diff !== none) out.push(`${check} 資料不足があるので差は ${JSON.stringify(none)} のはずが ${JSON.stringify(got.diff)}`);
    if (!want.diffNone && !String(got.diff ?? "").includes("2.3")) out.push(`${check} 資料不足が無いので差 2.3 が出るはずが ${JSON.stringify(got.diff)}`);
    return out;
  });
}

const ROWS: { r: WeatherRow; kind: "fixed" | "variable" | null; want: string }[] = [
  { r: row({ date: "2026-12-01", n: 1, type: "actual", provider: "JMA" }), kind: "fixed", want: "fixed" },
  { r: row({ date: "2026-12-10", n: 10, type: "actual", provider: "JMA" }), kind: "variable", want: "provisional" },
  { r: row({ date: "2026-12-11", n: 11, type: "actual", provider: "JMA-amedas" }), kind: "variable", want: "flash" },
  { r: row({ date: "2026-12-20", n: 20, type: "forecast", provider: "Open-Meteo" }), kind: null, want: "filled" },
  { r: row({ date: "2026-12-13", n: 13, type: "forecast", provider: "Open-Meteo", jmaSources: { max: { kind: "VPFD51", issuedAt: "2026-12-12T11:00:00+09:00", placeName: "高知" } } }), kind: null, want: "pref" },
  { r: row({ date: "2026-12-16", n: 16, type: "forecast", provider: "Open-Meteo", jmaSources: { max: { kind: "VPFW51", issuedAt: "2026-12-12T11:00:00+09:00", placeName: "高知" } } }), kind: null, want: "weekly" },
];

/** C-b4：行と確定かどうか → 出どころの札 */
export function checkSourceTag(tag: (r: WeatherRow, kind: "fixed" | "variable" | null) => string): string[] {
  return ROWS.flatMap(({ r, kind, want }) => {
    const got = tag(r, kind);
    return got === want ? [] : [`C-b4 ${r.type}・${r.provider}・${kind} の札は ${want} のはずが ${JSON.stringify(got)}`];
  });
}
