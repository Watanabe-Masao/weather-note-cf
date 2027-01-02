// 夏至の読みもの〔歴史〕：エラトステネスの測り方を、止まった絵（わけ）と、動かせる輪（五十倍でひとまわり）で見せる（2027-01-02 渡辺さん「これも図で解説してほしい」）。
//   上：平行な日差し。シエネの井戸は底まで日が届き、アレクサンドリアの棒には影ができる。棒と日差しの間の角は、地球のまん中で二つの町を分ける角と同じ（平行な線の錯角）。見やすいように、角は大きく描く。
//   下：その角を、伝えられている大きさ（円の五十分の一）で輪に並べる。動かすのは並べた数だけ。
import { useState } from "react";
import { formatNumber } from "../../shared/numbers";
import { Says, Scrub, T } from "./playFigs";

/** 円を分ける数（本文の「五十分の一ほど」）。 */
export const PARTS = 50;
export const PART_DEG = 360 / PARTS;

/** 上の絵：地球の半径・まん中・棒の長さと、大きく描いた角（度）。 */
const E = { x: 204, y: 222, r: 156, stick: 44, deg: 24, well: 24 } as const;
const rad = (d: number) => (d * Math.PI) / 180;
/** まん中から r、真上から左（北）へ d 度の点。 */
const up = (r: number, d: number) => ({ x: E.x - r * Math.sin(rad(d)), y: E.y - r * Math.cos(rad(d)) });
const at = (p: { x: number; y: number }) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

/** 上の絵の点。foot＝棒の根もと、tip＝棒の先、shade＝先をかすめた日差しが地面に着く所（影の先）。 */
export function stickScene() {
  const foot = up(E.r, E.deg), tip = up(E.r + E.stick, E.deg);
  const shade = { x: tip.x, y: E.y - Math.sqrt(E.r ** 2 - (E.x - tip.x) ** 2) };
  return { center: { x: E.x, y: E.y }, foot, tip, shade };
}

/** 下の輪：まん中・半径。上の絵と同じ向き（真上がシエネ、左回りに北へ）。 */
const C = { x: 132, y: 332, r: 62 } as const;
const on = (k: number, r: number) => ({ x: C.x - r * Math.sin(rad(k * PART_DEG)), y: C.y - r * Math.cos(rad(k * PART_DEG)) });
/** 升。角は 7.2 度ずつ。 */
export const ringWords = (n: number) =>
  [
    ["つないだ道のり", n === PARTS ? "50本ぶん" : `${n}本ぶん`],
    ["まん中の角", `${formatNumber(n * PART_DEG, n % 5 ? 1 : 0)}度`],
    ["地球のまわりの", n === PARTS ? "ひとまわり" : `${PARTS}分の${n}`],
  ] as const;

export function StickFig({ first = 1 }: { first?: number }) {
  const [i, setI] = useState(first - 1);
  const n = i + 1;
  const { center, foot, tip, shade } = stickScene();
  const well = { x: E.x, y: E.y - E.r };
  const edge = [up(E.r, 50), up(E.r, -42)] as const;
  const bow = (c: { x: number; y: number }, r: number, a: number, b: number) => {
    const p = (d: number) => ({ x: c.x - r * Math.sin(rad(d)), y: c.y - r * Math.cos(rad(d)) });
    return `M${at(p(a))}A${r} ${r} 0 0 0 ${at(p(b))}`;
  };
  const wedge = (k: number) => `M${C.x} ${C.y}L${at(on(k, C.r))}A${C.r} ${C.r} 0 0 0 ${at(on(k + 1, C.r))}Z`;
  return (
    <div className="rd-play rd-gs">
      <svg viewBox="0 0 320 408" role="img" aria-label="模式図。上は、地球を南北に切った絵。日差しは平行に届く。南の町シエネでは井戸の底まで日が届き、北の町アレクサンドリアでは棒に影ができる。棒と日差しの間の角は、地球のまん中で二つの町を分ける角と同じ大きさ。下は、その角を五十並べると、地球のひとまわりになる輪">
        <path className="rd-dr-shade" d={`M${E.x} ${E.y}L${at(edge[0])}A${E.r} ${E.r} 0 0 1 ${at(edge[1])}Z`} />
        <path className="rd-dr-ring" d={`M${at(edge[0])}A${E.r} ${E.r} 0 0 1 ${at(edge[1])}`} />
        {[50, 265, 300].map((x) => (
          <path key={x} className="rd-dr-arrow" d={`M${x} 12v22m-3 -5l3 5l3 -5`} />
        ))}
        {/* 井戸：底まで届く日差し */}
        <path className="rd-dr-tick" d={`M${well.x - 6} ${well.y}v${E.well}h12v-${E.well}`} />
        <path className="rd-dr-arrow" d={`M${well.x} 12V${well.y + E.well - 3}m-3 -5l3 5l3 -5`} />
        {/* 棒と影：棒の先をかすめる日差し */}
        <line className="rd-dr-arrow" x1={tip.x} y1="12" x2={tip.x} y2={shade.y} />
        <path className="rd-gs-shadow" d={`M${at(foot)}A${E.r} ${E.r} 0 0 0 ${at(shade)}`} />
        <line className="rd-gs-stick" x1={foot.x} y1={foot.y} x2={tip.x} y2={tip.y} />
        {/* まん中へのばした線 */}
        <line className="rd-dr-before" x1={foot.x} y1={foot.y} x2={center.x} y2={center.y} />
        <line className="rd-dr-before" x1={well.x} y1={well.y + E.well} x2={center.x} y2={center.y} />
        <circle className="rd-dr-ring rd-dr-ring-fill" cx={center.x} cy={center.y} r="3" />
        {/* 同じ大きさの 2 つの角 */}
        <path className="rd-dr-main" d={bow(tip, 26, 180, 180 + E.deg)} />
        <path className="rd-dr-main" d={bow(center, 52, 0, E.deg)} />
        <T x={center.x - 36} y={center.y - 62} k="rd-dt-key" a="end">
          同じ角
        </T>
        <T x={tip.x + 20} y={tip.y + 8} k="rd-dt-key" a="start">
          この角と
        </T>
        <T x={292} y={50} k="rd-dt-faint">
          日差し
        </T>
        <T x={well.x + 14} y={well.y + 20} a="start">
          井戸
        </T>
        <T x={well.x + 10} y={well.y - 24} k="rd-dt-faint" a="start">
          南の町
        </T>
        <T x={well.x + 10} y={well.y - 9} a="start">
          シエネ
        </T>
        <T x={4} y={tip.y + 22} k="rd-dt-faint" a="start">
          北の町
        </T>
        <T x={4} y={tip.y + 37} a="start">
          アレクサンドリア
        </T>
        <T x={shade.x - 2} y={shade.y + 24} k="rd-dt-faint">
          影
        </T>
        <T x={center.x + 10} y={center.y + 4} k="rd-dt-faint" a="start">
          地球のまん中
        </T>
        <T x={foot.x + 10} y={foot.y - 8} a="start">
          棒
        </T>
        <T x={C.x + C.r + 14} y={C.y - 4} k="rd-dt-faint" a="start">
          道のり1本が、
        </T>
        <T x={C.x + C.r + 14} y={C.y + 11} k="rd-dt-faint" a="start">
          円の五十分の一
        </T>

        {Array.from({ length: n }, (_, k) => (
          <path key={k} className="rd-gs-part rd-door-glow" d={wedge(k)} />
        ))}
        <circle className="rd-dr-ring" cx={C.x} cy={C.y} r={C.r} />
        {Array.from({ length: PARTS }, (_, k) => (
          <line key={k} className="rd-dr-base" x1={on(k, C.r).x} y1={on(k, C.r).y} x2={on(k, C.r + 5).x} y2={on(k, C.r + 5).y} />
        ))}
        <path className="rd-dr-main" d={n === PARTS ? `M${C.x} ${C.y - C.r}a${C.r} ${C.r} 0 1 0 .01 0` : `M${at(on(0, C.r))}A${C.r} ${C.r} 0 ${n * 2 > PARTS ? 1 : 0} 0 ${at(on(n, C.r))}`} />
      </svg>
      <Scrub count={PARTS} value={i} set={setI} label={(k) => `${k + 1}本`} ticks={[0, 24, 49]} name="町から町への道のり" unit="数" />
      <Says date={`町から町への道のりを、${n}本つなぐと`} cells={ringWords(n)} />
    </div>
  );
}
