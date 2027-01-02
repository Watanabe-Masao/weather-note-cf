// 空の読みもの「季節の空」の図 2 つ：宇都宮の一年の空の青さ（色見本の番号）と、高知の八月から十一月の地上の蒸気圧。
// どちらも記録と平年値の数そのままで、計算で足した数は「8月を100％とした割合」だけ。空の青の色は、番号に合わせて 2 つの青のあいだを割り振った目安（tokens.ts の SKY_BLUES）。
import { useState, type CSSProperties } from "react";
import { SKY_BLUES } from "../design/tokens";
import { formatNumber } from "../../shared/numbers";
import { percentWord, vaporWord } from "./figWords";
import { Chip } from "../ui/kit";
import { Says, Scrub, T } from "./playFigs";

/** 宇都宮、1931 年 6 月から 1932 年 5 月（月、色見本の番号。0〜14、大きいほど青が濃い）。資料は sora.ts の S6。 */
export const BLUE = [[6, 2.8], [7, 2.9], [8, 2.9], [9, 3.7], [10, 4.7], [11, 4.8], [12, 4.5], [1, 3.6], [2, 3.5], [3, 3.0], [4, 2.9], [5, 2.4]] as const;
/** くらべる相手：八月。図は八月から始まる。 */
export const AUGUST = 2;
const BLUES = BLUE.map((x) => x[1]);
const DEEP = Math.max(...BLUES);
const PALE = Math.min(...BLUES);
/** 濃いほうの青を混ぜる割合（いちばん淡い月が 0、いちばん濃い月が 100）。 */
export const deepness = (v: number) => ((v - PALE) / (DEEP - PALE)) * 100;
const blue = (v: number) => ({ "--rd-sora-mix": `${deepness(v)}%`, "--rd-sora-deep": SKY_BLUES.deep, "--rd-sora-pale": SKY_BLUES.pale }) as CSSProperties;
/** 前の月との差がこれより小さければ「同じくらい」、いちばん濃い月との差なら「濃いころ」（記録の最後の桁の 1 目盛り）。 */
const SAME = 0.15;
/** 「淡いころ」の上の端：本文の「春から夏にかけて、淡いまま」の三月から八月（いちばん濃い三月が 3.0）。 */
const PALE_TOP = 3.0;

export function BlueYear() {
  const [i, setI] = useState(AUGUST);
  const [m, v] = BLUE[i]!;
  const prev = i ? BLUE[i - 1]![1] : null;
  const x = (k: number) => 30 + k * 24.5;
  const y = (q: number) => 216 - q * 12;
  return (
    <div className="rd-play rd-so">
      <svg viewBox="0 0 320 258" role="img" aria-label="ある町の一年の空の青さ。六月から八月は淡く、九月から急に濃くなり、十月と十一月がいちばん濃い。年が明けると淡くなる">
        {/* 左は八月の青のまま。右だけが動くので、見くらべられる */}
        <rect className="rd-so-sky" x="96" y="6" width="64" height="116" style={blue(BLUE[AUGUST][1])} />
        <rect className="rd-so-sky" x="160" y="6" width="64" height="116" style={blue(v)} />
        <T x={128} y={137} k="rd-dt-faint">8月のまま</T>
        <T x={192} y={137} k="rd-dt-key">{`${m}月`}</T>
        <path className="rd-dr-tick" d="M96 6h128v116H96zM160 6v116" />
        <line className="rd-dr-base" x1="18" y1={y(0)} x2="312" y2={y(0)} />
        <line className="rd-dr-before" x1="18" x2="312" y1={y(5)} y2={y(5)} />
        <T x={13} y={y(5) + 4} k="rd-dt-faint" a="end">5</T>
        <T x={13} y={y(0) + 4} k="rd-dt-faint" a="end">0</T>
        <T x={18} y={y(5) - 5} k="rd-dt-faint" a="start">青が濃い</T>
        <line className="rd-dr-now" x1={x(i)} y1={y(5)} x2={x(i)} y2={y(0)} />
        {BLUE.map(([mm, q], k) => (
          <g key={mm}>
            <circle className={k === i ? "rd-dr-sun" : "rd-dr-ring rd-dr-ring-fill"} cx={x(k)} cy={y(q)} r={k === i ? 5 : 3.5} />
            <rect className="rd-so-sky" x={x(k) - 10} y={y(0) + 5} width="20" height="12" style={blue(q)} />
            <T x={x(k)} y={y(0) + 33} k={k === i ? "rd-dt-key" : "rd-dt-faint"}>{mm}</T>
          </g>
        ))}
      </svg>
      <Scrub count={BLUE.length} value={i} set={setI} label={(k) => `${BLUE[k]![0]}月`} ticks={BLUE.map((_, k) => k)} name="青の一年" unit="月" />
      <Says
        date={`${m}月`}
        cells={[
          ["青の濃さ", formatNumber(v, 1)],
          ["前の月とくらべて", prev === null ? "はじめの月" : Math.abs(v - prev) < SAME ? "同じくらい" : v > prev ? "濃い" : "淡い"],
          ["一年の中で", v === DEEP ? "いちばん濃い" : DEEP - v < SAME ? "濃いころ" : v === PALE ? "いちばん淡い" : v <= PALE_TOP ? "淡いころ" : "あいだ"],
        ]}
      />
    </div>
  );
}

/** 高知の蒸気圧の平年値（月、hPa、1991〜2020 年）。資料は sora.ts の S8。 */
export const VAPOR = [[8, 28.3], [9, 23.2], [10, 15.9], [11, 11.2]] as const;

export function VaporFall() {
  const [i, setI] = useState(0);
  const [m, v] = VAPOR[i]!;
  const B = 176;
  const K = 5;
  return (
    <div className="rd-play rd-so">
      {/* 4 か月だけなので、再生（端から端まで 24 秒）は置かず、月を押して見くらべる */}
      <div className="rd-picks" role="group" aria-label="月を選ぶ">
        {VAPOR.map(([mm], k) => (
          <Chip key={mm} size="sm" on={k === i} onClick={() => setI(k)}>
            {`${mm}月`}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 320 194" role="img" aria-label="地上の蒸気圧。八月を十とすると、九月は八、十月は六、十一月は四ほどに減る">
        <rect className="rd-dr-wash rd-so-vapor" x="90" width="140" y={B - v * K} height={v * K} />
        <path className="rd-dr-tick" d={`M90 ${B - 160}V${B}H230V${B - 160}`} />
        {VAPOR.map(([mm, q], k) => (
          <g key={mm}>
            <line className={k === i ? "rd-dr-main" : "rd-dr-before"} x1="90" x2="238" y1={B - q * K} y2={B - q * K} />
            <T x={246} y={B - q * K + 4} a="start" k={k === i ? "rd-dt-key" : "rd-dt-faint"}>{`${mm}月`}</T>
          </g>
        ))}
        <T x={82} y={B - VAPOR[0][1] * K + 4} a="end" k="rd-dt-faint">多い</T>
        <T x={82} y={B} a="end" k="rd-dt-faint">0</T>
      </svg>
      <Says date={`${m}月`} cells={[["地上の水蒸気（蒸気圧）", vaporWord(v)], ["8月を100％とした割合", percentWord((v / VAPOR[0][1]) * 100)]]} />
    </div>
  );
}
