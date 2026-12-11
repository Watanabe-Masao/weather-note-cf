// 層 2：型「差」（2 つの値 → 画面に出す差の文字）。docs/test-quality.md「試験の層」。
// 当てる関数は test/quality/packages.test.ts に登録する。答えは固定の表（手で書いた値）。
export const DIFF = {
  name: "差",
  checks: [
    "D-1 左右を入れ替えると符号が逆になる（+2.5 と −2.5）",
    "D-2 差は画面に出す値どうし：それぞれを表の桁に丸めてから引く（22.14 と 21.26 → +0.8。丸める前の差 +0.88 の +0.9 ではない）",
    "D-3 同じ値（丸めたあと同じ）の差は「±0」で、空・「—」にしない",
    "D-4 負の値をまたぐ差も同じ決まり（−2.44 と 2.54 → −4.9）",
  ],
  cannot: [
    "正しい 2 つの日・時刻を選んでいるか（→ 型「日の対応」、個別：予報との差は同じ時刻だけ）",
    "その値の種類に合った桁で丸めているか（桁は関数に渡された単位・桁のまま確かめる。単位と桁の対応は個別：R-16）",
    "上限・下限つきの値（視程 20 km以上）の差の決まり（→ 個別：視程の上限）",
    "観測の方法が違う日どうしを比べないこと（→ 個別：比べられない）",
    "出た差を、文・色・印が正しく使っているか（→ 型「値から文」、使う所の個別）",
    "欠けの扱い（→ 共通 C-a。このパッケージでは確かめない）",
  ],
} as const;

const TABLE: { a: number; b: number; want: string; check: string }[] = [
  { a: 12.5, b: 10, want: "+2.5", check: "D-1" },
  { a: 10, b: 12.5, want: "−2.5", check: "D-1" },
  { a: 22.14, b: 21.26, want: "+0.8", check: "D-2" },
  { a: 10, b: 10, want: "±0", check: "D-3" },
  { a: 10.04, b: 9.96, want: "±0", check: "D-3" },
  { a: -2.44, b: 2.54, want: "−4.9", check: "D-4" },
];

/** 型「差」の確かめ。f は桁 1（0.1）で差の文字を返す関数 */
export function checkDiff(f: (a: number, b: number) => unknown): string[] {
  return TABLE.flatMap(({ a, b, want, check }) => {
    const got = f(a, b);
    return got === want ? [] : [`${check} ${a} と ${b} の差は ${want} のはずが ${JSON.stringify(got)}`];
  });
}
