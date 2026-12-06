// 平年より「高め」に出やすいわけの図とグラフ（ui-10、12/1 渡辺さん「グラフと図解を」）。気温の立ち位置の ⓘ の中。
// 図：平年は 1991〜2020年の30年の平均＝真ん中（2005年ごろ）の姿。気温は上がり続けるので、今は平年より高い所にいる（考え方の図で、目盛りは無い）。
// グラフ：高知の年ごとの「平年との差」の平均（最高・最低）。数は research/standing-normal/build.py が気象庁の値から作る（shared/normalSpread.ts）。
import { NORMAL_SPREAD } from "../../shared/normalSpread";
import { formatNumber, roundJma } from "../../shared/numbers";
import { DATA } from "../design/tokens";

// 符号は表示の値（小数1桁に丸めた値）で決める：−0.04 は「+0.0」（前は「−0.0」）。
const sgn = (v: number) => {
  const r = roundJma(v, 1);
  return `${r >= 0 ? "+" : "−"}${formatNumber(Math.abs(r), 1)}`;
};

export function NormalWhy({ station }: { station: string }) {
  const yearly = NORMAL_SPREAD.find((x) => x.station === station)?.yearly ?? [];
  // 図（考え方）：横は年（1991〜今）、縦は気温。
  const X = (y: number) => 16 + ((y - 1990) / 37) * 280;
  const now = yearly.length ? yearly[yearly.length - 1].year : 2026;
  // グラフ：年ごとの棒（最高・最低の2本）
  const top = Math.max(1, ...yearly.flatMap((r) => [r.max, r.min]));
  const H = 64;
  const bw = yearly.length ? 280 / yearly.length : 0;
  const Y = (v: number) => 26 + H - (Math.max(0, v) / top) * H;
  return (
    <span className="nw">
      <svg viewBox="0 0 320 150" className="nw-fig" role="img" aria-label={`平年は1991〜2020年の30年の平均で、2005年ごろの姿。気温は上がり続けているので、${now}年の今は平年より高い`}>
        <rect x={X(1991)} y={24} width={X(2020) - X(1991)} height={92} className="nw-band" />
        <text x={(X(1991) + X(2020)) / 2} y={40} className="chart-tick nw-strong" textAnchor="middle">
          平年を作った30年（1991〜2020）
        </text>
        <line x1={X(1991)} x2={X(now)} y1={96} y2={96} className="nw-normal" />
        <text x={X(1991) + 4} y={88} className="chart-tick">
          平年（30年の平均）
        </text>
        <polyline points={`${X(1991)},106 ${X(2005)},96 ${X(2020)},84 ${X(now)},62`} className="nw-now" style={{ ["--c" as string]: DATA.hot }} />
        <circle cx={X(now)} cy={62} r={3.5} className="nw-dot" style={{ ["--c" as string]: DATA.hot }} />
        <text x={X(now)} y={52} className="chart-tick" textAnchor="end">
          実際の気温
        </text>
        <line x1={X(now) + 10} x2={X(now) + 10} y1={63} y2={95} className="nw-gap" />
        <text x={X(now) + 10} y={112} className="chart-tick nw-strong" textAnchor="end">
          今は平年より +1℃前後
        </text>
        <line x1={X(2005)} x2={X(2005)} y1={98} y2={124} className="nw-lead" />
        <line x1={8} x2={312} y1={124} y2={124} className="nw-axis" />
        {[1991, 2005, 2020].map((y) => (
          <text key={y} x={X(y)} y={138} className="chart-tick" textAnchor="middle">
            {y === 2005 ? "2005（平年の姿）" : y}
          </text>
        ))}
        <text x={X(now)} y={138} className="chart-tick" textAnchor="middle">
          {now}
        </text>
      </svg>
      {yearly.length > 0 && (
        <svg viewBox="0 0 320 120" className="nw-fig" role="img" aria-label={`高知の年ごとの平年との差：${yearly.map((r) => `${r.year}年 最高${r.max >= 0 ? "+" : ""}${formatNumber(r.max, 1)} 最低${r.min >= 0 ? "+" : ""}${formatNumber(r.min, 1)}`).join("、")}`}>
          <text x={20} y={12} className="chart-tick">
            高知の平年との差（年の平均、℃）
          </text>
          {yearly.map((r, i) => {
            const x = 20 + i * bw;
            return (
              <g key={r.year}>
                {(["max", "min"] as const).map((k, j) => (
                  <rect key={k} x={x + bw * (0.14 + j * 0.37)} y={Y(r[k])} width={bw * 0.33} height={26 + H - Y(r[k])} className="nw-bar" style={{ ["--c" as string]: k === "max" ? DATA.hot : DATA.cold }} />
                ))}
                {/* 値は棒の組の上に1つ（最高／最低）：棒ごとに書くと隣と重なる */}
                <text x={x + bw / 2} y={Math.min(Y(r.max), Y(r.min)) - 4} className="chart-tick" textAnchor="middle">
                  {sgn(r.max)}／{sgn(r.min)}
                </text>
                <text x={x + bw / 2} y={104} className="chart-tick" textAnchor="middle">
                  {r.year}
                </text>
                {r.to < 12 && (
                  <text x={x + bw / 2} y={116} className="chart-tick" textAnchor="middle">
                    {r.to}月まで
                  </text>
                )}
              </g>
            );
          })}
          <line x1={20} x2={300} y1={26 + H} y2={26 + H} className="nw-axis" />
          <text x={300} y={12} className="chart-tick" textAnchor="end">
            <tspan className="nw-key" style={{ ["--c" as string]: DATA.hot }}>■</tspan> 最高　<tspan className="nw-key" style={{ ["--c" as string]: DATA.cold }}>■</tspan> 最低
          </text>
        </svg>
      )}
    </span>
  );
}
