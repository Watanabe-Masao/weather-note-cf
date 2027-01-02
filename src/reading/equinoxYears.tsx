// 暦の豆知識「春分の日と秋分の日は、どう決まる？」の図：春分・秋分の瞬間が、年ごとに何日の何時に来るか（渡辺さん 2027-01-02「理論上の計算を図や動かせる図を用いて解説、あくまで予測扱いの豆知識で」）。
//   横は 2 日ぶんの時刻（春分は 3 月 20・21 日、秋分は 9 月 22・23 日）、縦は年。年を送ると点が 1 つずつ増え、毎年およそ 6 時間右へ、うるう年に左へ戻る。0 時の線のどちら側かで日付が決まる。
// 日時の正本は shared/solarTerms.ts：暦要項の写しがある年はその値、無い年は計算（予測）。0 時の前後 2 分の年は日付を言わない。
import { useMemo, useState } from "react";
import { SOLAR_TERM_SOURCES, solarTermOf } from "../../shared/solarTerms";
import { Chip } from "../ui/kit";
import { aboutHours } from "./figWords";
import { Says, Scrub, T } from "./playFigs";

export const YEARS = { from: 2024, to: 2050 } as const;
export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** 2 つの節気：名前、月、横の左の日（右はその次の日）。 */
export const KINDS = [
  { id: "shunbun", ja: "春分", month: 3, left: 20 },
  { id: "shubun", ja: "秋分", month: 9, left: 22 },
] as const;
type Kind = (typeof KINDS)[number];

/**
 * 日時の正本は solarTermOf。ただし計算の年の時刻は、秒を切り捨てず四捨五入する（暦要項と同じ。2041 年の秋分は 0 時 26 分 44 秒＝0 時 27 分ごろ）。
 * 日付は丸める前の瞬間から取る（丸めて 0 時になっても、日は変えない）。発表された年は、発表された時刻のまま。
 * hour は左の日の 0 時からの時間（分まで）。official＝暦要項で発表済みの年。date が null の年は、日付を決められない（0 時のすぐそば）。
 */
export function equinoxYears(kind: Kind) {
  return Array.from({ length: YEARS.to - YEARS.from + 1 }, (_, k) => {
    const year = YEARS.from + k;
    const t = solarTermOf(year, kind.id)!;
    const [hh, mm] = t.at.split(":").map(Number) as [number, number];
    const min = t.source === "naoj" ? hh * 60 + mm : nearestMinute(SOLAR_TERM_SOURCES.compute(year, kind.id)!);
    const h = Math.floor(min / 60), m = min % 60;
    return { year, official: t.source === "naoj", date: t.date, h, m, hour: (Number(t.approx.slice(8, 10)) - kind.left) * 24 + hh + mm / 60 };
  });
}
/** 日本の時刻の、0 時からの分（四捨五入。24 時は 0 時に）。 */
const nearestMinute = (ms: number) => (Math.round(ms / 60_000) + 540) % 1440;
type Row = ReturnType<typeof equinoxYears>[number];

/** 瞬間の時刻。計算の年は「ごろ」を付ける。 */
export const momentWords = (r: Row) => (r.date == null ? "0時のすぐそば" : `${r.h}時${r.m}分${r.official ? "" : "ごろ"}`);
/** 前の年とくらべた進み。うるう年は 1 日ぶん戻る。 */
export function stepWords(rows: readonly Row[], i: number): string {
  if (i === 0) return "年を送ると、点が動きます";
  const d = rows[i]!.hour - rows[i - 1]!.hour;
  return d > 0 ? `前の年より、${aboutHours(d)}おそい` : `うるう年。前の年より、${aboutHours(d)}はやい`;
}

export function EquinoxYearsFig() {
  const [kind, setKind] = useState<Kind>(KINDS[0]);
  const rows = useMemo(() => equinoxYears(kind), [kind]);
  const [i, setI] = useState(2); // はじめは 2026 年（春分が 0 時の 14 分前に来た年。本文の終わりの例）
  const X0 = 48, X1 = 308, TOP = 44, STEP = 6.6;
  const xOf = (h: number) => X0 + ((X1 - X0) * h) / 48;
  const yOf = (k: number) => TOP + 8 + k * STEP;
  const BASE = yOf(rows.length - 1) + 8;
  const now = rows[i]!;
  return (
    <div className="rd-play">
      <div className="rd-picks" role="group" aria-label="見る節気">
        {KINDS.map((k) => (
          <Chip key={k.id} size="sm" on={k === kind} onClick={() => setKind(k)}>
            {k.ja}
          </Chip>
        ))}
      </div>
      <svg viewBox={`0 0 320 ${BASE + 20}`} role="img" aria-label={`横は ${kind.month} 月 ${kind.left} 日と ${kind.left + 1} 日の時刻、縦は年（日本の時刻）。${kind.ja}の瞬間は毎年およそ 6 時間ずつ遅くなり、うるう年に戻る。点が 0 時の線の左なら ${kind.left} 日、右なら ${kind.left + 1} 日`}>
        <T x={160} y={14} k="rd-dt-key">
          {stepWords(rows, i)}
        </T>
        <rect className="rd-dr-shade" x={xOf(24)} y={TOP} width={xOf(48) - xOf(24)} height={BASE - TOP} />
        <T x={xOf(12)} y={TOP - 6} k={now.hour < 24 ? "rd-dt-strong" : "rd-dt-faint"}>
          {`${kind.month}月${kind.left}日`}
        </T>
        <T x={xOf(36)} y={TOP - 6} k={now.hour >= 24 ? "rd-dt-strong" : "rd-dt-faint"}>
          {`${kind.month}月${kind.left + 1}日`}
        </T>
        <line className="rd-dr-base" x1={X0} y1={BASE} x2={X1} y2={BASE} />
        <line className="rd-dr-tick" x1={xOf(24)} y1={TOP} x2={xOf(24)} y2={BASE} />
        {[0, 6, 12, 18, 24, 30, 36, 42, 48].map((h) => (
          <g key={h}>
            <line className="rd-dr-base" x1={xOf(h)} y1={BASE} x2={xOf(h)} y2={BASE + 4} />
            {h % 12 === 0 && (
              <T x={xOf(h)} y={BASE + 16} k="rd-dt-faint">
                {h === 24 ? "日本の夜の0時" : `${h % 24}時`}
              </T>
            )}
          </g>
        ))}
        {rows.slice(0, i + 1).map((r, k) => (
          <g key={r.year}>
            {k > 0 && <line className="rd-dr-before" x1={xOf(rows[k - 1]!.hour)} y1={yOf(k - 1)} x2={xOf(r.hour)} y2={yOf(k)} />}
            {k < i && <circle className={r.official ? "rd-dr-sun" : "rd-dr-ring rd-dr-ring-key rd-dr-ring-fill"} cx={xOf(r.hour)} cy={yOf(k)} r="2.6" />}
          </g>
        ))}
        <circle className={now.official ? "rd-dr-sun" : "rd-dr-ring rd-dr-ring-key rd-dr-ring-fill"} cx={xOf(now.hour)} cy={yOf(i)} r="5" />
        <T x={4} y={yOf(i) + 4} k="rd-dt-strong" a="start">
          {`${now.year}`}
        </T>
      </svg>
      <Scrub count={rows.length} value={i} set={setI} label={(k) => `${rows[k]!.year}年`} ticks={rows.flatMap((r, k) => (isLeap(r.year) ? [k] : []))} name={`${kind.ja}の瞬間`} unit="年" />
      <Says
        date={`${now.year}年${isLeap(now.year) ? "、うるう年" : ""}`}
        cells={[
          [`${kind.ja}の瞬間`, momentWords(now)],
          [`${kind.ja}の日`, now.date == null ? "決められない" : `${kind.month}月${Number(now.date.slice(8, 10))}日`],
          ["日時のもと", now.official ? "発表された暦" : "計算の予想"],
        ]}
        more={i === 0 ? "" : `${stepWords(rows, i)}。`}
      />
    </div>
  );
}
