// 見張りの一覧（ラチェット）で数が増えたときは、増えた分の新しいわけを求める（docs/test-quality.md 1 章「継続性」、
// 12/13 試験の在り方の外の審査 T1-08：書き直しの合図で数を上げると、前のわけのまま通っていた）。
// 書き直すときに、増えた項目のわけを下の印に置き換える。印が残っている間は、ふだんの試験が落ちる。

export const GROWN_MARK = "（増えた：";

/** 書き直すときのわけ：増えていれば印（前のわけは残す）、増えていなければ前のわけのまま。 */
export function whyAfterWrite(prev: { n: number; why?: string } | undefined, n: number): string | undefined {
  if (prev && n > prev.n) return `${GROWN_MARK}${prev.n} → ${n}。増えた分の新しいわけを書く。前のわけ：${prev.why ?? "なし"}）`;
  return prev?.why;
}

/** 印が残っている（新しいわけが書かれていない）項目。 */
export function unexplainedGrowth(listed: Record<string, { why?: string }>): string[] {
  return Object.keys(listed).filter((k) => listed[k].why?.startsWith(GROWN_MARK));
}
