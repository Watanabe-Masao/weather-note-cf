// 層 1：共通の確かめ（数・定義・根拠を扱うどの関数にも当てる）。docs/test-quality.md「試験の層」。
// 答えは固定（本番の関数から計算しない）。失敗は「何が・どの入力で・何が出たか」の文で返す（壊して確かめるとき、誤答が知らせに入るように）。
import { MISSING_VALUES } from "../weather";

export const COMMON = {
  name: "共通",
  checks: [
    "C-a 欠け（null・undefined・NaN・無限）を 0 として扱わない：欠けがあるときの出力が、欠けを 0 にしたときの出力と同じにならない",
    "C-a 欠けがあるときは、関数ごとに決めた「出さない」の形（空・「—」など）を返す",
  ],
  cannot: [
    "欠けを「出さない」の形にしたあと、画面がそれを無いわけの印（欠測・まだ・対象外）に正しく分けるか（→ 型「状態」）",
    "欠けがある期間の平均・合計で、分母が正しいか（→ 型「期間の代表」）",
    "0 そのものが正しい値として扱われるか（0 mm の雨を欠けと取り違えないか）は、関数ごとの答えで（→ 個別）",
    "日付の境目（C-c）は別のパッケージ（test/support/packages/dates.ts）。印（予報・補完・資料不足・打ち切り）を落とさないこと（C-b）はまだ作っていない",
  ],
} as const;

/** C-a：2 つの値をとる関数（差など）に当てる。none は「出さない」の形 */
export function checkMissingPair(f: (a: unknown, b: unknown) => unknown, none: unknown): string[] {
  const out: string[] = [];
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  for (const m of MISSING_VALUES) {
    for (const [a, b, side] of [[12.5, m, "右"], [m, 12.5, "左"]] as const) {
      const got = f(a, b);
      if (!same(got, none)) out.push(`C-a ${side}が欠け（${String(m)}）なら ${JSON.stringify(none)} のはずが ${JSON.stringify(got)}`);
      const zero = side === "右" ? f(12.5, 0) : f(0, 12.5);
      if (same(got, zero)) out.push(`C-a ${side}の欠け（${String(m)}）を 0 と同じに扱った：${JSON.stringify(got)}`);
    }
  }
  return out;
}
