// ひと目の時間ごとの線の点の並べ方（src/ui/DayGlance.tsx の線）。試験から読めるように分けた（12/16 外部の点検 B04・B12、段3 中の決まり①）。
/** 線の 1 点：n は 1〜24（その時間の終わり。「いま」の点だけは 14.33 のような途中の時刻）、fc は予報。 */
export type LinePt = { n: number; v: number; fc: boolean };

/**
 * 観測の線と、これからの予報の線。点は時刻の順に並べ直してから分ける。
 *   - これからの線は、観測の最後の時刻より後の予報だけ（観測の抜けた時刻に残った予報で、線が逆に走らない。B04）。
 *   - 観測と予報のつなぎ目は、観測の最後の点から予報を引く（隣の時刻のときだけつながる。linePath）。
 */
export function glanceLines(pts: LinePt[]): { obs: LinePt[]; fc: LinePt[]; fcLine: LinePt[] } {
  const sorted = [...pts].sort((a, b) => a.n - b.n);
  const obs = sorted.filter((p) => !p.fc);
  const last = obs.length ? obs[obs.length - 1].n : null;
  const fc = sorted.filter((p) => p.fc && (last == null || p.n > last));
  const fcLine = obs.length && fc.length ? [obs[obs.length - 1], ...fc] : fc;
  return { obs, fc, fcLine };
}

/** 線の道筋（SVG の d）。欠けた時刻は飛び越えずに線を切る（DS-05。B12）：1 時間までの隣どうしだけ L でつなぎ、それ以外は M で始め直す。 */
export function linePath(pts: LinePt[], x: (n: number) => number, y: (v: number) => number): string {
  return pts.map((q, i) => `${i && q.n > pts[i - 1].n && q.n - pts[i - 1].n <= 1 ? "L" : "M"}${x(q.n)},${y(q.v)}`).join("");
}
