// ウルフムーンの背景（谷と尾根）。既刊と同じ描き方：遠くなるほど情報を減らし、山・丘・針葉樹・雪面は形と色の平たい面で描く。
// 描き込むのは主役（オオカミ）と、いちばん手前の枯れ草だけ（docs/moon-story.md 美術の決まり、コールドムーン 第3次の背景 C2 と同じ考え）。
// 時間帯（昼・夕ぐれ・宵・夜更け）は、色の組を替えた同じ形を溶かして見せる。
import type { ReactElement } from "react";
import { pine, rand } from "./parts";

type Land = {
  ridge: string;
  /** 尾根の雪（山の頂）。 */
  cap: string;
  hill: string;
  hillNear: string;
  pines: string;
  pineSnow: string;
  /** 雪原（上・中・下）。 */
  snow: readonly [string, string, string];
  /** 起伏の、光を受ける上の縁。 */
  lit: string;
  /** 起伏の、かげの側。 */
  shade: string;
};
export const LAND = {
  day: { ridge: "#8c9ccb", cap: "#e9edf7", hill: "#a9b7dc", hillNear: "#c2cde7", pines: "#465886", pineSnow: "#f1f4fa", snow: ["#eef2fb", "#e3e9f6", "#cfd9ee"], lit: "#ffffff", shade: "#b9c6e4" },
  dusk: { ridge: "#5d5c98", cap: "#b7a9cf", hill: "#7a74ab", hillNear: "#8f86ba", pines: "#3b3f74", pineSnow: "#cdbfdd", snow: ["#c3b3d9", "#a99bcb", "#8b80b8"], lit: "#e6cfdc", shade: "#7f77b2" },
  eve: { ridge: "#33457f", cap: "#8496c8", hill: "#40538f", hillNear: "#4e629d", pines: "#223263", pineSnow: "#8fa1cf", snow: ["#7c8fc6", "#6477b0", "#4d6099"], lit: "#a6b6e0", shade: "#46588f" },
  night: { ridge: "#26376c", cap: "#6f83b9", hill: "#304379", hillNear: "#3d5089", pines: "#182552", pineSnow: "#7d90c2", snow: ["#6d81b8", "#566aa1", "#42558b"], lit: "#93a6d6", shade: "#3a4c81" },
} as const satisfies Record<string, Land>;
export type LandTime = keyof typeof LAND;

/** 雪面の色の流れと、起伏の面（上の縁が明るく、下へ透ける）。<defs> に一度だけ置く。 */
export function LandDefs(): ReactElement {
  return (
    <>
      {(Object.keys(LAND) as LandTime[]).map((t) => (
        <g key={t}>
          <linearGradient id={`wl-snow-${t}`} gradientUnits="userSpaceOnUse" x1="0" y1="600" x2="0" y2="960">
            {LAND[t].snow.map((c, i) => (
              <stop key={c} offset={i / 2} stopColor={c} />
            ))}
          </linearGradient>
          <linearGradient id={`wl-drift-${t}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={LAND[t].lit} stopOpacity={0.8} />
            <stop offset="0.5" stopColor={LAND[t].lit} stopOpacity={0.12} />
            <stop offset="1" stopColor={LAND[t].lit} stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`wl-shade-${t}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={LAND[t].shade} stopOpacity={0.5} />
            <stop offset="1" stopColor={LAND[t].shade} stopOpacity={0} />
          </linearGradient>
        </g>
      ))}
    </>
  );
}

/** 起伏：上の縁から少し下までの面。帯を全幅の水平線にしない（長さと高さを変え、端は下がって地面に溶ける）。 */
type Drift = { d: string; o: number; shade?: boolean };
function Drifts({ list, t }: { list: Drift[]; t: LandTime }): ReactElement {
  return (
    <>
      {list.map((q) => (
        <path key={q.d} d={`${q.d} Z`} fill={`url(#wl-${q.shade ? "shade" : "drift"}-${t})`} opacity={q.o} />
      ))}
    </>
  );
}

const PEAKS = "M-420 600 L -330 520 L -262 556 L -176 486 L -96 540 L -34 498 L 34 548 L 92 508 L 150 566 L 212 590 L 268 604 L 326 584 L 372 546 L 424 574 L 498 500 L 566 552 L 640 510 L 760 590 L 900 560 L 900 1000 L -420 1000 Z";
const CAPS =
  "M-176 486 L -146 508 L -160 506 L -172 516 L -192 500 Z M-34 498 L -8 518 L -20 517 L -32 526 L -50 510 Z M92 508 L 114 530 L 102 529 L 90 537 L 74 520 Z M372 546 L 392 557 L 382 558 L 374 565 L 358 556 Z M498 500 L 526 523 L 512 521 L 500 532 L 480 516 Z";
const HILL = "M-420 604 C -260 566 -120 580 0 590 C 110 599 190 622 280 624 C 370 625 430 600 540 590 C 660 580 780 590 900 584 L 900 1000 L -420 1000 Z";
const HILL_NEAR = "M-420 634 C -300 606 -160 604 -40 614 C 80 624 170 642 270 643 C 380 644 470 620 600 614 C 720 609 820 618 900 616 L 900 1000 L -420 1000 Z";

/** 谷の遠景（山なみと丘）。 */
export function ValleyFar({ t }: { t: LandTime }): ReactElement {
  const c = LAND[t];
  return (
    <>
      <path d={PEAKS} fill={c.ridge} />
      <path d={CAPS} fill={c.cap} />
      <path d={HILL} fill={c.hill} />
      <path d={HILL_NEAR} fill={c.hillNear} />
    </>
  );
}

function snowPine(x: number, y: number, h: number, c: Land, key: string): ReactElement {
  const w = h * 0.42;
  return (
    <g key={key}>
      {pine(x, y, h, c.pines, `${key}p`)}
      <path d={`M${x} ${y - h} L${x + w * 0.42} ${y - h + h * 0.24} L${x - w * 0.42} ${y - h + h * 0.24} Z`} fill={c.pineSnow} />
      <path d={`M${x - w * 0.6} ${y - h * 0.38} q ${w * 0.6} ${-h * 0.08} ${w * 1.2} 0`} stroke={c.pineSnow} strokeWidth={h * 0.06} fill="none" />
    </g>
  );
}
/** 斜面の針葉樹（まばらに。左右に寄せ、谷の真ん中は空ける）。 */
const TREES = (() => {
  const r = rand(29);
  const at = (x0: number, x1: number, n: number, y: number, h: number) => Array.from({ length: n }, () => ({ x: x0 + r() * (x1 - x0), y: y + r() * 7, h: h * (0.75 + r() * 0.5) }));
  return [...at(-60, 34, 9, 652, 26), ...at(44, 140, 5, 650, 13), ...at(322, 392, 5, 650, 13), ...at(392, 470, 8, 654, 25)].sort((a, b) => a.y - b.y);
})();

const VALLEY_DRIFTS: Drift[] = [
  { d: "M-300 668 C -160 656 -40 660 70 670 C 130 675 170 684 210 690 Q 74 724 -300 716", o: 0.7 },
  { d: "M150 700 C 230 680 320 672 420 676 C 520 680 620 672 720 668 L 720 728 Q 406 736 150 700", o: 0.75 },
  { d: "M-300 736 C -180 722 -60 724 40 734 C 120 742 180 752 240 758 Q 84 800 -300 792", o: 0.85 },
  { d: "M-300 752 C -120 742 20 752 130 764 C 200 771 260 776 330 776 Q 115 808 -300 800", o: 0.5, shade: true },
  { d: "M120 790 C 210 768 330 758 450 764 C 560 769 640 760 720 756 L 720 836 Q 390 844 120 790", o: 0.8 },
  { d: "M-300 838 C -150 814 0 812 120 824 C 210 833 280 840 340 850 Q 119 908 -300 900", o: 0.7 },
];
const SNOW_LINE = "M-900 652 C -500 640 -160 640 0 650 C 110 656 200 663 290 662 C 400 661 520 646 700 642 C 900 640 1100 648 1300 646 L 1300 1700 L -900 1700 Z";

/** 谷の雪原と、斜面の針葉樹。 */
export function ValleySnow({ t }: { t: LandTime }): ReactElement {
  return (
    <>
      <path d={SNOW_LINE} fill={`url(#wl-snow-${t})`} />
      {TREES.map((p, i) => snowPine(p.x, p.y, p.h, LAND[t], `t${i}`))}
      <Drifts list={VALLEY_DRIFTS} t={t} />
    </>
  );
}

const CREST = "M-900 548 C -500 552 -300 566 -120 560 C -20 557 60 562 140 561 C 230 560 310 553 400 546 C 520 536 660 528 1300 520 L 1300 1900 L -900 1900 Z";
const CREST_DRIFTS: Drift[] = [
  { d: "M-300 566 C -120 560 -20 558 60 562 C 140 562 230 561 310 554 C 420 545 560 534 720 528 L 720 584 L -300 602", o: 0.8 },
  { d: "M-300 640 C -160 618 -20 612 90 622 C 170 629 230 640 290 650 Q 102 698 -300 690", o: 0.65 },
  { d: "M60 668 C 160 642 290 628 420 630 C 540 632 640 622 720 616 L 720 706 Q 357 714 60 668", o: 0.7 },
  { d: "M-300 664 C -120 648 40 656 170 672 C 240 680 300 686 360 688 Q 126 724 -300 716", o: 0.45, shade: true },
  { d: "M-300 762 C -140 736 30 730 170 742 C 250 749 310 758 370 768 Q 130 824 -300 816", o: 0.65 },
  { d: "M90 812 C 210 780 350 764 480 768 C 580 771 660 762 720 756 L 720 852 Q 374 860 90 812", o: 0.7 },
  { d: "M-300 900 C -140 872 20 866 160 878 C 250 886 320 896 390 908 Q 136 968 -300 960", o: 0.6 },
  { d: "M60 962 C 190 930 340 916 480 922 C 590 926 660 918 720 912 L 720 1010 Q 357 1018 60 962", o: 0.65 },
];
/** 尾根の雪の斜面（下は画面の外までずっと続く）。 */
export function RidgeSnow({ t }: { t: LandTime }): ReactElement {
  return (
    <>
      <path d={CREST} fill={`url(#wl-snow-${t})`} data-ridge-snow="" />
      <Drifts list={CREST_DRIFTS} t={t} />
    </>
  );
}
