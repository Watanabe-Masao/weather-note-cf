// 空の読みもの：節と項目の小さな印（線画のアイコン）と、節の頭の「扉の図」（その節の言いたいことを 1 枚で見せる模式図）。
// 12/21 渡辺さん「一つ一つの節目の項目にアイコン？挿絵？ちょっとあるといいですね」「文字だけじゃ伝わりにくい」。
// 図は本文と資料で言えることだけを描く。数（年・角度・月・日付）は記事の TOJI_FACTS から読み、図の中に数を直書きしない。
// 線の太さ・字の大きさ・色は reading.css のクラスで決める（ここでは形だけ。デザインシステムの段に沿わせる）。
import type { ReactNode } from "react";
import { TOJI_FACTS as F, type Section } from "./toji";

type Theme = Section["theme"];

const Icon = ({ children }: { children: ReactNode }) => (
  <svg className="rd-ic-svg" viewBox="0 0 24 24" aria-hidden>
    {children}
  </svg>
);

/** 節の印：テーマごとに 1 つ。目次の点の代わりと、節の題の前に置く。 */
export const THEME_ICON: Record<Theme, ReactNode> = {
  科学: (
    <Icon>
      <path d="M3 18h18" />
      <path d="M5 18a7 7 0 0 1 14 0" />
      <circle className="rd-ic-fill" cx="15.5" cy="12.2" r="1.6" />
    </Icon>
  ),
  こよみ: (
    <Icon>
      <path d="M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
      <path d="M4 9h16M8 3v4M16 3v4" />
      <circle cx="12" cy="14.5" r="2" />
    </Icon>
  ),
  歴史: (
    <Icon>
      <path d="M6 4h10a2 2 0 0 1 2 2v12a2 2 0 0 0 2 2H8a2 2 0 0 1-2-2z" />
      <path d="M9 8h6M9 11h6M9 14h4" />
    </Icon>
  ),
  季節: (
    <Icon>
      <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
      <path d="M10 4.5l2 1.5 2-1.5M10 19.5l2-1.5 2 1.5" />
    </Icon>
  ),
  文化: (
    <Icon>
      <circle cx="12" cy="13.5" r="6.5" />
      <path d="M12 7c0-2 1.5-3.5 4-3.5-.3 2-1.8 3.5-4 3.5z" />
      <circle className="rd-ic-fill" cx="10" cy="12" r=".6" />
      <circle className="rd-ic-fill" cx="13.5" cy="15" r=".6" />
    </Icon>
  ),
  くらし: (
    <Icon>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  ),
};

/** 項目（本文の小見出し）の印。鍵は小見出しの字そのまま（字を変えたら、ここも変える。試験が照らす）。 */
export const HEADING_ICON: Record<string, ReactNode> = {
  昼を一本の帯にしてみる: (
    <Icon>
      <path d="M5 10h14a2 2 0 0 1 0 4H5a2 2 0 0 1 0-4z" />
      <path d="M12 7v10" />
    </Icon>
  ),
  中心がずれるわけ: (
    <Icon>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 12l4-2.5" />
      <circle className="rd-ic-fill" cx="12" cy="12" r="1" />
      <path d="M19.5 5.5l1 3-3-.3" />
    </Icon>
  ),
  夕方が先に折り返すわけ: (
    <Icon>
      <path d="M3 17h18" />
      <path d="M7 17a5 5 0 0 1 10 0" />
      <path d="M12 6v4M9.5 8.5L12 11l2.5-2.5" />
    </Icon>
  ),
  北と南で日が違うわけ: (
    <Icon>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4v16M5 9h14M5 15h14M12 4l-1.5 2M12 4l1.5 2" />
    </Icon>
  ),
  "冬至のあとも、朝はまだ遅れる": (
    <Icon>
      <path d="M3 17h18" />
      <path d="M7 17a5 5 0 0 1 10 0" />
      <path d="M12 11V6M9.5 8.5L12 6l2.5 2.5" />
    </Icon>
  ),
};

// ---- 扉の図（0–320 × 0–120 の模式。地平線や軸の字は小さく、主役の線だけ季節の金） ----

const T = ({ x, y, k = "", a = "middle", children }: { x: number; y: number; k?: string; a?: "start" | "middle" | "end"; children: ReactNode }) => (
  <text x={x} y={y} textAnchor={a} className={`rd-dt ${k}`}>
    {children}
  </text>
);

/** 月日（"12-22"）を、11 月 1 日からの日数に（模式の横の位置。閏年は問わない）。 */
const DAYS_BEFORE = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
export function fromNov1(md: string): number {
  const [m, d] = md.split("-").map(Number) as [number, number];
  const doy = DAYS_BEFORE[m - 1]! + d - 1;
  return (doy - 304 + 365) % 365;
}

/** 季節の扉：昼の長さの谷（冬至）と、寒さの谷（平年値の範囲）が、横の位置でずれて見える模式図。 */
function SeasonDoor() {
  const x0 = 20, x1 = 300, span = 151; // 11/1〜3/31
  const xOf = (d: number) => x0 + ((x1 - x0) * d) / span;
  const light = fromNov1(F.solstice.date.slice(5));
  const cold = [fromNov1(F.normals.bottom.from), fromNov1(F.normals.bottom.to)] as const;
  const coldMid = (cold[0] + cold[1]) / 2;
  // y は下ほど大きい。谷（bottom の日）が low に来て、図の端でいちばん高くても rise まで上がる形（cos の谷を図の幅でならす）。
  const valley = (bottom: number, low: number, rise: number) => {
    const up = (d: number) => 1 - Math.cos((2 * Math.PI * (d - bottom)) / 365);
    const most = Math.max(up(0), up(span));
    return Array.from({ length: span + 1 }, (_, d) => `${d ? "L" : "M"}${xOf(d).toFixed(1)} ${(low - (rise * up(d)) / most).toFixed(1)}`).join("");
  };
  const months = ["11月", "12月", "1月", "2月", "3月"];
  const starts = [0, 30, 61, 92, 120];
  return (
    <svg viewBox="0 0 320 120" role="img" aria-label="模式図：昼の長さがいちばん短いのは冬至。平年の気温がいちばん低いのは、それより後の 1 月下旬から 2 月上旬">
      <rect className="rd-dr-zone" x={xOf(cold[0])} y="12" width={xOf(cold[1]) - xOf(cold[0])} height="88" />
      <line className="rd-dr-base" x1={x0} y1="100" x2={x1} y2="100" />
      {starts.map((d, i) => (
        <g key={d}>
          <line className="rd-dr-base" x1={xOf(d)} y1="100" x2={xOf(d)} y2="104" />
          <T x={xOf(d) + 3} y={114} k="rd-dt-faint" a="start">
            {months[i]}
          </T>
        </g>
      ))}
      <path className="rd-dr-main" d={valley(light, 76, 52)} />
      <path className="rd-dr-sub" d={valley(coldMid, 88, 52)} />
      <circle className="rd-dr-sun" cx={xOf(light)} cy="76" r="4" />
      <circle className="rd-dr-ring" cx={xOf(coldMid)} cy="88" r="4" />
      <T x={xOf(light)} y={94} k="rd-dt-key">
        冬至
      </T>
      <T x={xOf(coldMid)} y={24}>
        寒さの底
      </T>
      <line className="rd-dr-main" x1={x0 + 2} y1="10" x2={x0 + 16} y2="10" />
      <T x={x0 + 20} y={13.5} k="rd-dt-faint" a="start">
        昼の長さ
      </T>
      <line className="rd-dr-sub" x1={x0 + 2} y1="24" x2={x0 + 16} y2="24" />
      <T x={x0 + 20} y={27.5} k="rd-dt-faint" a="start">
        気温（模式）
      </T>
    </svg>
  );
}

/** 節の扉の図。figcaption の文は図の言いたいことを 1 行で（本文の言い換えで、本文より先へ言わない）。 */
export const THEME_DOOR: Record<Theme, { fig: ReactNode; caption: string }> = {
  科学: {
    caption: "昼は短くなりながら、まん中が遅い方へずれていく（模式図）",
    fig: (
      <svg viewBox="0 0 320 120" role="img" aria-label="模式図：前の日の昼の弧より、後の日の弧は短く、そのまん中は遅い方へずれている">
        <line className="rd-dr-base" x1="14" y1="96" x2="306" y2="96" />
        <path className="rd-dr-before" d="M40 96 A 120 74 0 0 1 280 96" />
        <line className="rd-dr-before" x1="160" y1="22" x2="160" y2="100" />
        <path className="rd-dr-main" d="M78 96 A 92 56 0 0 1 262 96" />
        <line className="rd-dr-mid" x1="170" y1="40" x2="170" y2="100" />
        <circle className="rd-dr-sun" cx="170" cy="40" r="5" />
        <path className="rd-dr-arrow" d="M161 108h8m-3-3l3 3-3 3" />
        <T x={40} y={112} k="rd-dt-faint">
          前の日の出
        </T>
        <T x={280} y={112} k="rd-dt-faint">
          前の日の入り
        </T>
        <T x={104} y={88} k="rd-dt-key">
          日の出
        </T>
        <T x={236} y={88} k="rd-dt-key">
          日の入り
        </T>
        <T x={180} y={30} k="rd-dt-key" a="start">
          まん中が遅れる
        </T>
      </svg>
    ),
  },
  こよみ: {
    caption: `太陽の通り道を 24 に分けた目盛り。${F.eclipticDeg}° に来た瞬間が冬至`,
    fig: (
      <svg viewBox="0 0 320 120" role="img" aria-label={`模式図：地球から見た太陽の通り道の目盛り。春分 0 度、夏至 90 度、秋分 180 度、冬至 ${F.eclipticDeg} 度`}>
        <circle className="rd-dr-base" cx="160" cy="60" r="44" />
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i * 15 * Math.PI) / 180;
          const r1 = i % 6 ? 40 : 35;
          return <line key={i} className={i % 6 ? "rd-dr-base" : "rd-dr-tick"} x1={160 + Math.cos(a) * r1} y1={60 - Math.sin(a) * r1} x2={160 + Math.cos(a) * 44} y2={60 - Math.sin(a) * 44} />;
        })}
        <circle className="rd-dr-base" cx="160" cy="60" r="7" />
        <T x={160} y={63.5} k="rd-dt-small">
          地
        </T>
        <line className="rd-dr-mid" x1="160" y1="67" x2="160" y2="104" />
        <circle className="rd-dr-sun" cx="160" cy="104" r="6" />
        <T x={214} y={64} a="start">
          春分 0°
        </T>
        <T x={160} y={11}>
          夏至 90°
        </T>
        <T x={106} y={64} a="end">
          秋分 180°
        </T>
        <T x={176} y={113} k="rd-dt-key" a="start">
          冬至 {F.eclipticDeg}°
        </T>
      </svg>
    ),
  },
  歴史: {
    caption: "決め方は変わり、節気の言葉は残った",
    fig: (
      <svg viewBox="0 0 320 120" role="img" aria-label={`${F.tenpo.from} 年、天保暦で角度で分ける形に。${F.tenpo.meiji6} 年、太陽暦へ。いまも暦要項が ${F.yokoMonth} 月の官報に出る`}>
        <line className="rd-dr-base" x1="24" y1="62" x2="296" y2="62" />
        <path className="rd-dr-base" d="M290 57l6 5-6 5" />
        <circle className="rd-dr-sun" cx="70" cy="62" r="5" />
        <circle className="rd-dr-ring rd-dr-ring-key" cx="160" cy="62" r="5" />
        <circle className="rd-dr-ring" cx="250" cy="62" r="5" />
        <T x={70} y={44} k="rd-dt-key">
          {F.tenpo.from}
        </T>
        <T x={70} y={84}>
          天保暦
        </T>
        <T x={70} y={98} k="rd-dt-faint">
          角度で分ける
        </T>
        <T x={160} y={44} k="rd-dt-key">
          {F.tenpo.meiji6}
        </T>
        <T x={160} y={84}>
          太陽暦へ
        </T>
        <T x={160} y={98} k="rd-dt-faint">
          言葉は残る
        </T>
        <T x={250} y={44} k="rd-dt-strong">
          いま
        </T>
        <T x={250} y={84}>
          暦要項
        </T>
        <T x={250} y={98} k="rd-dt-faint">
          {F.yokoMonth} 月の官報
        </T>
      </svg>
    ),
  },
  季節: { caption: "昼の長さの谷と、寒さの谷はずれている（模式図）", fig: <SeasonDoor /> },
  文化: {
    caption: "いちばん暗いころに、陽が初めて生じると考えた",
    fig: (
      <svg viewBox="0 0 320 120" role="img" aria-label="一陽来復：陰がきわまったところに、陽が初めて生じる">
        <path className="rd-dr-shade" d="M20 80Q160 118 300 80Z" />
        <line className="rd-dr-base" x1="20" y1="80" x2="300" y2="80" />
        <path className="rd-dr-sunfill" d="M146 80a14 14 0 0 1 28 0Z" />
        {[-60, -35, -12, 12, 35, 60].map((d) => {
          const a = ((90 - d) * Math.PI) / 180;
          return <line key={d} className="rd-dr-ray" x1={160 + Math.cos(a) * 20} y1={80 - Math.sin(a) * 20} x2={160 + Math.cos(a) * 30} y2={80 - Math.sin(a) * 30} />;
        })}
        <T x={160} y={32} k="rd-dt-title">
          一陽来復
        </T>
        <T x={160} y={104} k="rd-dt-faint">
          陰がきわまる
        </T>
      </svg>
    ),
  },
  くらし: {
    caption: "冬至のころ、朝と夕方は別々の日に折り返す",
    fig: (
      <svg viewBox="0 0 320 120" role="img" aria-label="模式図：冬至のころ、朝の日の出はまだ遅くなり、夕方の日の入りはもう遅くなっている">
        {([
          [96, "朝の日の出", "まだ遅くなる", "rd-dr-clock", -7.5],
          [224, "夕方の日の入り", "もう遅くなっている", "rd-dr-clock rd-dr-clock-key", 7.5],
        ] as const).map(([x, name, say, k, hx]) => (
          <g key={x} className={k}>
            <circle cx={x} cy="52" r="30" />
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i * 30 * Math.PI) / 180;
              return <line key={i} className="rd-dr-base" x1={x + Math.sin(a) * 26} y1={52 - Math.cos(a) * 26} x2={x + Math.sin(a) * 29} y2={52 - Math.cos(a) * 29} />;
            })}
            <line className="rd-dr-hand" x1={x} y1="52" x2={x + hx} y2="65" />
            <line className="rd-dr-hand rd-dr-hand-min" x1={x} y1="52" x2={x} y2="30" />
            <path d={`M${x + 33} 40a18 18 0 0 1 0 24M${x + 30} 61l3 3 3-4`} />
            <T x={x} y={98} k={x > 160 ? "rd-dt-key" : "rd-dt-strong"}>
              {name}
            </T>
            <T x={x} y={112} k="rd-dt-faint">
              {say}
            </T>
          </g>
        ))}
      </svg>
    ),
  },
};

/** 角の丸い帯（SVG の path。rx を使わず、両端を半円に）。 */
const pill = (x1: number, x2: number, y: number, h: number) => {
  const r = h / 2;
  const w = Math.max(0, x2 - x1 - h);
  return `M${(x1 + r).toFixed(1)} ${y}h${w.toFixed(1)}a${r} ${r} 0 0 1 0 ${h}h${(-w).toFixed(1)}a${r} ${r} 0 0 1 0 ${-h}z`;
};

/**
 * くらしの節の「四つの時期」：夕方の折り返し（南・北）・冬至・朝の折り返し（北・南）・寒さの底（平年値）を、横の暦（11 月半ば〜2 月半ば）の上に。
 * 帯の端は TOJI_FACTS の言葉の範囲（setTurn・riseTurn・normals.bottom の from/to）。冬至の縦の線は TOJI_FACTS の冬至の日。日付の字は図に書かない（本文の言葉の範囲を描く模式図）。
 */
export function TurnsFigure() {
  const X0 = 14, W = 312, SPAN = 92, START = 14; // 11/15 から 92 日
  const day = W / SPAN;
  const x = (md: string) => X0 + (fromNov1(md) - START) * day;
  const band = (r: { from: string; to: string }, y: number) => pill(x(r.from), x(r.to) + day, y, 8);
  const mid = (r: { from: string; to: string }) => (x(r.from) + x(r.to) + day) / 2;
  const sol = x(F.solstice.date.slice(5)) + day / 2;
  const { setTurn: st, riseTurn: rt } = F;
  const cold = F.normals.bottom;
  const months: [string, string][] = [["12-01", "12月"], ["01-01", "1月"], ["02-01", "2月"]];
  return (
    <svg
      viewBox="0 0 340 172"
      role="img"
      aria-label={`模式図：夕方の折り返しは冬至より前、南で${st.south.words}ごろ、北で${st.north.words}ごろ。朝の折り返しは冬至より後、北で${rt.north.words}ごろ、南で${rt.south.words}ごろ。寒さの底は平年値で${cold.words}。`}
    >
      <line className="rd-dr-mid" x1={sol} y1="12" x2={sol} y2="150" />
      <T x={sol} y={8} k="rd-dt-key">
        冬至
      </T>
      <T x={X0} y={28} k="rd-dt-strong" a="start">
        夕方の折り返し
      </T>
      <path className="rd-dr-pill-key" d={band(st.south, 36)} />
      <path className="rd-dr-pill-key" d={band(st.north, 36)} />
      <T x={mid(st.south)} y={58} k="rd-dt-faint">
        南
      </T>
      <T x={mid(st.north)} y={58} k="rd-dt-faint">
        北
      </T>
      <T x={sol + 10} y={78} k="rd-dt-strong" a="start">
        朝の折り返し
      </T>
      <path className="rd-dr-pill-sub" d={band(rt.north, 86)} />
      <path className="rd-dr-pill-sub" d={band(rt.south, 86)} />
      <T x={mid(rt.north)} y={108} k="rd-dt-faint">
        北
      </T>
      <T x={mid(rt.south)} y={108} k="rd-dt-faint">
        南
      </T>
      <T x={x(cold.to) + day} y={126} k="rd-dt-strong" a="end">
        寒さの底（平年値）
      </T>
      <path className="rd-dr-pill-cold" d={band(cold, 132)} />
      <line className="rd-dr-base" x1={X0} y1="150" x2={X0 + W} y2="150" />
      <T x={X0} y={166} k="rd-dt-faint" a="start">
        11月
      </T>
      {months.map(([md, label]) => (
        <g key={md}>
          <line className="rd-dr-base" x1={x(md)} y1="150" x2={x(md)} y2="155" />
          <T x={x(md) + 3} y={166} k="rd-dt-faint" a="start">
            {label}
          </T>
        </g>
      ))}
    </svg>
  );
}

/** 本文の中の図（記事データの k: "fig"）。caption は図の言いたいことの 1 行（本文より先へ言わない）。 */
export const ARTICLE_FIG: Record<"turns", { fig: ReactNode; caption: string }> = {
  turns: { fig: <TurnsFigure />, caption: "折り返す日は、別々にやってくる（模式図。帯は本文の言葉が指す範囲）" },
};
