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

/** 補助線の名前を置く所。x は字の始まり（anchor が start）か終わり（end）の横の位置、dy は線から字の下端まで。 */
export interface GuideLabelSpot {
  x: number;
  anchor: "start" | "end";
  dy: number;
}
/** 字の下端：線の上なら 4 上、線の下なら 11 下。字の高さは目盛りの字（11）とふちの分。 */
const LABEL = { above: -4, below: 11, height: 12, size: 11 } as const;
/** 名前と値のおおよその幅（名前は全角で chars 字、間の空きと値の数字は全角の 0.6）。 */
export const labelWidth = (chars: number, value: string): number => (chars + (value.length + 1) * 0.6) * LABEL.size;

/**
 * 横の補助線（最高・最低・平均）の名前を、値の線といちばん重ならない所に置く。最高は線の上、最低は線の下、平均は空いている側。
 * 横は左の端・右の端・その間の順に見て、重なりが同じなら先の方。下に置くと時刻の字に当たるとき（bottom）は上に置く。
 * lines は避ける線（図の座標の点の並び。1 点だけの並びは、その点を避ける）。
 */
export function guideLabelSpot(o: { side: "above" | "below" | "free"; y: number; width: number; left: number; right: number; bottom: number; lines: readonly (readonly { x: number; y: number }[])[] }): GuideLabelSpot {
  const fits = o.y + LABEL.below <= o.bottom;
  const dys = o.side === "above" || !fits ? [LABEL.above] : o.side === "below" ? [LABEL.below] : [LABEL.above, LABEL.below];
  // 点の間も見る（1 時間の傾きが急だと、字の上を点なしで横切る）。
  const dots = o.lines.flatMap((l) => l.flatMap((p, i) => (i ? [0.25, 0.5, 0.75, 1].map((k) => ({ x: l[i - 1].x + (p.x - l[i - 1].x) * k, y: l[i - 1].y + (p.y - l[i - 1].y) * k })) : [p])));
  const free = o.right - o.left - o.width;
  const shifts = free > 0 ? [0, free, free / 4, free / 2, (free * 3) / 4] : [0];
  let best: { hit: number; spot: GuideLabelSpot } | null = null;
  for (const dx of shifts)
    for (const dy of dys) {
      const x0 = o.left + dx;
      const y1 = o.y + dy + 2;
      const hit = dots.filter((p) => p.x >= x0 - 2 && p.x <= x0 + o.width + 2 && p.y >= y1 - LABEL.height && p.y <= y1).length;
      if (!best || hit < best.hit) best = { hit, spot: dx > 0 && dx === free ? { x: o.right, anchor: "end", dy } : { x: x0, anchor: "start", dy } };
    }
  return best!.spot;
}
