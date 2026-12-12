// 層 2：型「期間の代表」（時間の値 → その日の 1 つの値：最高・最低・合計）。docs/test-quality.md「試験の層」。
// 答えは固定の表（手で書いた時間の値と答え）。1 日の画面とひと目の所の台帳（test/quality/rules/day.json）の型。
// 当てる関数は「その日の時間の行 → 日の値（出せなければ null）」の形で、要る時間の数（need）と、
// 値の作り方（最高・最低・合計）を添えて登録する。
import type { WeatherRow } from "../../../shared/types";
import { row } from "../weather";

export const PERIOD = {
  name: "型「期間の代表」",
  checks: [
    "P-1 要る時間の数：そろえば値、要る数に 1 つ足りなければ出さない（null）。ちょうど要る数なら出す",
    "P-2 観測の日に、予報の時間（type: forecast）を混ぜない",
    "P-3 資料不足（「]」）の時間は外す。外した分だけ足りなくなれば出さない",
    "P-4 欠け（null）を 0 として数えない・選ばない",
    "P-5 値の作り方どおり（最高は最大、最低は最小、合計は足す）",
  ],
  cannot: [
    "どの時刻が日に入るか（1〜24 時、0 時は前の日の 24 時）→ 個別 D1",
    "夜の日照・日射の空欄を 0 とすること → 個別（日射の日合計）",
    "上限・下限つきの値（視程 20 km 以上）→ 比べの個別 C07",
    "今日の観測と予報の替え方 → 個別 D3",
    "予報の日（全部が予報の時間）の扱い → 使う所の個別",
  ],
} as const;

export type PeriodTarget = { name: string; field: string; make: "max" | "min" | "sum"; need: number; f: (hours: WeatherRow[]) => number | null };

const D = "2026-11-10";
const hour = (n: number, field: string, v: number | null, o: Partial<WeatherRow> = {}) =>
  row({ date: D, n, type: "actual", provider: "JMA", [field]: v, ...o });

/** 型「期間の代表」の確かめ。値は 1〜24 時に n をそのまま入れる（最高 24・最低 1・合計 300）ので、答えを手で書ける。 */
export function checkPeriod(t: PeriodTarget): string[] {
  const { field, make, need } = t;
  const all = Array.from({ length: 24 }, (_, i) => hour(i + 1, field, i + 1));
  const full = make === "max" ? 24 : make === "min" ? 1 : 300;
  // 混ぜてはいけない値は、作り方で選ばれる向きに外れた値にする（最低なら −999、最高・合計なら 999）。でないと混ぜても答えが変わらず見逃す（12/12：最低で見逃した）。
  const odd = make === "min" ? -999 : 999;
  const cases: { what: string; hours: WeatherRow[]; want: number | null; check: string }[] = [
    { what: "24 時間そろった", hours: all, want: full, check: "P-1・P-5" },
    { what: `ちょうど要る ${need} 時間`, hours: all.slice(24 - need), want: make === "max" ? 24 : make === "min" ? 25 - need : need === 24 ? 300 : null, check: "P-1" },
    { what: `要る数に 1 つ足りない（${need - 1} 時間）`, hours: all.slice(24 - need + 1), want: null, check: "P-1" },
    { what: `観測の日に予報の 1 時間（値 ${odd}）が混ざる`, hours: [...all.slice(0, 23), hour(24, field, odd, { type: "forecast", provider: "Open-Meteo" })], want: need <= 23 ? (make === "min" ? 1 : make === "max" ? 23 : null) : null, check: "P-2" },
    { what: `資料不足の 1 時間（値 ${odd}）`, hours: all.map((h) => (h.n === 24 ? { ...h, [field]: odd, quality: { [field]: "insufficient" as const } } : h)), want: need <= 23 ? (make === "min" ? 1 : make === "max" ? 23 : null) : null, check: "P-3" },
    { what: "欠けた 1 時間（null）", hours: all.map((h) => (h.n === 1 ? { ...h, [field]: null } : h)), want: need <= 23 ? (make === "max" ? 24 : make === "min" ? 2 : null) : null, check: "P-4" },
  ];
  return cases.flatMap(({ what, hours, want, check }) => {
    const got = t.f(hours);
    return got === want ? [] : [`${check} ${t.name}：${what} は ${JSON.stringify(want)} のはずが ${JSON.stringify(got)}`];
  });
}
