// 画面が描くときに使った主張を、試験の照合（T35、12/15 意味の鍵の再審査 MK-12）が拾うための口。製品では何もしない（受け手が無い）。
// 画面は、描くのに使う値をそのまま tap に通す（tap は受けた値をそのまま返す）。試験は受け手を置き、どの所が・どの入力で・何を描いたかを集める
// （test/support/t35.ts）。照合の決まり（同じ鍵・同じ入力なら、使った日・数・向き・保証が同じ）は試験の側にだけ置き、製品には置かない。

/** 拾った 1 件。site は描いた所（例 month.rainTile.diff）、input は描くのに使った入力（店か日の行）、key は主張を持たない所が表す問いの鍵。 */
export interface Tapped {
  site: string;
  input: unknown;
  value: unknown;
  key?: string;
}

let sink: ((t: Tapped) => void) | null = null;

/** 試験だけが使う：受け手を置く（null で外す）。 */
export function setClaimTap(f: ((t: Tapped) => void) | null): void {
  sink = f;
}

/** 描くのに使う値を通す。受け手があれば知らせる。値はそのまま返す。 */
export function tap<T>(site: string, input: unknown, value: T, key?: string): T {
  sink?.({ site, input, value, ...(key === undefined ? {} : { key }) });
  return value;
}
