// 月を画像にして覚えてよいかの確かめ（moonParts.tsx の MoonSphere、2026-12-24）。

/** 描いた物（want：RGBA の並び、N×N）がキャンバスに残っているか：描いた所の画素を 1 つ見る。何も描かない月（新月）は、残っているとする。 */
export function drawn(want: ArrayLike<number>, alphaAt: (x: number, y: number) => number, N: number): boolean {
  for (let i = 0; i < N * N; i++) if (want[i * 4 + 3] > 128) return alphaAt(i % N, (i - (i % N)) / N) > 0;
  return true;
}
