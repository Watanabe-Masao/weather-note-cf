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

/** 場所の名前（ファイル#関数:呼び方）の、ファイルを除いた所。関数の外（(top)）は、移したかを名前で言えないので見ない。 */
const tailOf = (k: string): string | null => {
  const i = k.indexOf("#");
  return i < 0 || k.startsWith("#(top)", i) ? null : k.slice(i);
};

/**
 * ファイルを移しただけの場所（新しい名前 → 前の名前）。消えた場所と新しい場所が、関数の名前・呼び方・数まで同じで、
 * 相手がどちらからも 1 つに決まるときだけ。迷うものは移したとみなさない（新しい場所として、わけを書く）。
 */
export function movedKeys(prev: Record<string, { n: number }>, now: Record<string, number>): Map<string, string> {
  const by = (keys: string[], n: (k: string) => number) => {
    const m = new Map<string, string[]>();
    for (const k of keys) {
      const t = tailOf(k);
      if (t) m.set(`${t} ${n(k)}`, [...(m.get(`${t} ${n(k)}`) ?? []), k]);
    }
    return m;
  };
  const gone = by(Object.keys(prev).filter((k) => !(k in now)), (k) => prev[k].n);
  const added = by(Object.keys(now).filter((k) => !(k in prev)), (k) => now[k]);
  const out = new Map<string, string>();
  for (const [t, ks] of added) {
    const from = gone.get(t);
    if (ks.length === 1 && from?.length === 1) out.set(ks[0], from[0]);
  }
  return out;
}

/**
 * 一覧の書き直し（どの一覧も同じ決まり）：消えた場所は外す・減った数は下げる・移しただけの場所は区分とわけを引き継ぐ・
 * 増えた場所は印を付ける・新しい場所は fresh（わけの無い形）で足す。印と空のわけは、人が書くまで、ふだんの試験が落とす。
 */
export function rewriteList<T extends { n: number; why?: string }>(prev: Record<string, T>, now: Record<string, number>, fresh: (key: string, n: number) => T): Record<string, T> {
  const moved = movedKeys(prev, now);
  return Object.fromEntries(
    Object.entries(now).map(([k, n]) => {
      const was = prev[k] ?? (moved.has(k) ? prev[moved.get(k)!] : undefined);
      if (!was) return [k, fresh(k, n)];
      const why = whyAfterWrite(was, n);
      return [k, { ...was, n, ...(why ? { why } : {}) }];
    }),
  );
}
