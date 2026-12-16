// ひと目の日の値の棒 4 本（先週・昨日・この日・明日）。src/ui/DayGlance.tsx から移した（12/15、移すだけ。DayGlance.tsx は行の上限に届いていて、
// 差や比べの共通の確かめ（test/quality/comparisons.test.ts）の食い違いを直す場所を空けるため。渡辺さん 21:15「上限を上げずに関数を外へ」）。
import { addDays } from "../../shared/dates";
import { trendOf } from "../../shared/insights/month";
import { P } from "../../shared/insights/params";
import { diff } from "../../shared/insights/words";
import type { AirHour } from "../../shared/airQuality";
import type { WeatherRow } from "../../shared/types";
import { formatNumber, roundJma } from "../../shared/numbers";
import { airDay } from "../airSummary";
import { dayInputOf } from "../data/insightInput";
import type { WeatherStore } from "../data/store";
import { restTempFor } from "./restTemp";
import { num } from "../design/format";
import { DATA } from "../design/tokens";
import { isInsufficient } from "../../shared/availability";
import { todayLead } from "./chartDiff";

export type Item = "temp" | "rain" | "sun" | "wind" | "humidity" | "pressure" | "air";
export type TempKey = "max" | "min" | "temp";
export type Who = "prev" | "week" | "next";
export const OFFSET: Record<Who, number> = { prev: -1, week: -7, next: 1 };

/** 差の書き方：+3.0 ／ −1.2 ／ ±0.0（丸めた値どうしの差）。 */
const signedText = (d: number, digits = 1) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${formatNumber(Math.abs(d), digits)}`;

/** 日の値の棒4本（先週・昨日・この日・明日）。この日は塗り、予報は斜線。差は この日 − その日。 */
export function DayBars({
  item,
  valueKey: key,
  store,
  station,
  date,
  today,
  rowOf,
  airOf,
  nameOf,
  color,
}: {
  item: Item;
  /** 棒の値の項目（気温は最高・最低・平均のどれか。空気は空）。 */
  valueKey: string;
  store: WeatherStore | null;
  station: string;
  date: string;
  today: string;
  rowOf: (d: string) => WeatherRow | null;
  airOf: Record<Who | "self", AirHour[]>;
  nameOf: (w: Who) => string;
  color: string;
}) {
  const digits = item === "humidity" || item === "pressure" || item === "air" ? 0 : 1;
  const valueOf = (w: Who | "self"): number | null => {
    if (item === "air") {
      const h = airOf[w];
      const d = h.length ? airDay(h) : null;
      return d?.pmMean != null ? roundJma(d.pmMean, 0) : null;
    }
    const r = rowOf(w === "self" ? date : addDays(date, OFFSET[w]));
    const v = num(r?.[key]);
    return v == null ? null : roundJma(v, digits);
  };
  // 資料不足（「]」）の値は「]」を添えて見せ、差を作らない（DS-10・12/15 の決定 (a)、#1102 の食い違い B。札・グラフ・比べの表と同じ）。
  const insOf = (w: Who | "self") => {
    const r = item === "air" ? null : rowOf(w === "self" ? date : addDays(date, OFFSET[w]));
    return !!r && isInsufficient(r, key);
  };
  // 予報か実績かは行の種類で（全体レビュー C-06）。最高・最低の棒は項目の出どころで：今日の観測に替えた値は観測（12/15 再審査 K2-08）。
  const seen = (w: Who) => (key === "max" || key === "min") && !!(rowOf(addDays(date, OFFSET[w]))?.observed as Record<string, unknown> | undefined)?.[key];
  const side = (w: "week" | "prev") => ({ w, name: seen(w) ? nameOf(w).replace("（予報）", "") : nameOf(w), v: valueOf(w), fc: !seen(w) && (rowOf(addDays(date, OFFSET[w]))?.type === "forecast" || addDays(date, OFFSET[w]) > today) });
  const rest = restTempFor(store, station, date, today);
  const bars: { w: Who | "self"; name: string; v: number | null; fc: boolean }[] = [side("week"), side("prev"),
    // 今日ここまでの観測なら、棒の名前で範囲を言う（12/15 21:16 決定 ①、#1102 の食い違い A。比較のグラフの todayLead と同じ決まり）。
    { w: "self", name: date !== today ? "この日" : todayLead(rowOf(date), station, { key, label: "" }, null, null, digits, date, today, rest).soFar ? "今日ここまで" : "今日", v: valueOf("self"), fc: rowOf(date)?.type === "forecast" },
    { w: "next", name: nameOf("next"), v: valueOf("next"), fc: rowOf(addDays(date, 1))?.type === "forecast" || addDays(date, 1) > today },
  ];
  const own = bars[2].v;
  // 向きがまだ決まらない相手（今日ここまでの最高が相手以下など）があれば、図の説明で 1 回だけ「このあと上がることがある」と添える。
  const note = bars.map((b) => (b.w === "self" ? undefined : todayLead(rowOf(date), station, { key, label: "" }, own, b.v, digits, date, today, rest).note)).find(Boolean);
  // 気温：1か月の流れ（はっきりした流れのときだけ、要約の文と同じ計算）。
  let trend: number | null = null;
  if (item === "temp" && own != null) {
    const x = dayInputOf(store, station, date, today, null);
    const tk = key as TempKey;
    const before = x.before.filter((r) => num(r[tk]) != null);
    const t = before.length >= P.month.minDays ? trendOf(before, own, tk) : null;
    if (t?.clear) trend = +(own - t.off).toFixed(1);
  }
  const vals = [...bars.map((b) => b.v), trend].filter((q): q is number => q != null);
  if (!vals.length) return null;
  // 量（雨・日照・風・湿度・PM2.5）は 0 から。高さ（気温・気圧）は値の幅に合わせる。
  const fit = item === "temp" || item === "pressure";
  let lo = 0;
  let hi = Math.max(...vals, 0.1) * 1.25;
  if (fit) {
    const m = Math.min(...vals);
    const M = Math.max(...vals);
    lo = Math.floor(m - (M - m) * 0.5 - 1);
    hi = Math.ceil(M + (M - m) * 0.2 + 1);
  }
  const BW = 340;
  const base = 78;
  const top = 28;
  const y = (q: number) => base - ((q - lo) / (hi - lo || 1)) * (base - top);
  return (
    <figure className="dg-bars">
      <figcaption className="ds-note">
        日の値（色の数は この日 − その日）{trend != null ? "・点線は1か月の流れ" : ""}
        {fit ? "・目盛りは0からではない" : ""}
        {note ? `・今日ここまでの値は、${note}` : ""}
      </figcaption>
      <svg viewBox={`0 0 ${BW} 98`} className="dg-chart" role="img" aria-label={bars.map((b) => `${b.name} ${b.v == null ? "値なし" : `${b.v}${insOf(b.w) ? "]" : ""}`}`).join("、")}>
        <defs>
          <pattern id={`dg-bh-${item}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke={color} className="dg-hatch" />
          </pattern>
        </defs>
        <line x1={24} x2={BW - 24} y1={base} y2={base} className="dg-axis" />
        {bars.map((b, i) => {
          const cx = 50 + i * 80;
          if (b.v == null)
            return (
              <text key={b.w} x={cx} y={base - 6} className="chart-tick" textAnchor="middle">
                —
              </text>
            );
          const me = b.w === "self";
          const d = me || own == null || insOf("self") || insOf(b.w) ? null : diff(own, b.v);
          return (
            <g key={b.w}>
              <rect x={cx - 20} y={y(b.v)} width={40} height={Math.max(1, base - y(b.v))} rx={3} fill={me ? color : b.fc ? `url(#dg-bh-${item})` : "none"} stroke={color} className={b.fc && !me ? "dg-bar fc" : "dg-bar"} />
              <text x={cx} y={y(b.v) - 4} className={me ? "dg-bar-v me" : "dg-bar-v"} textAnchor="middle" style={me ? { fill: color } : undefined}>
                {formatNumber(b.v, digits)}
                {insOf(b.w) ? "]" : ""}
              </text>
              {d != null && (
                <text x={cx} y={y(b.v) - 16} className="chart-tick" textAnchor="middle" style={{ fill: d > 0 ? DATA.hot : d < 0 ? DATA.cold : undefined }}>
                  {signedText(d, digits)}
                </text>
              )}
              <text x={cx} y={94} className="chart-tick" textAnchor="middle">
                {b.name}
              </text>
            </g>
          );
        })}
        {trend != null && (
          <g>
            <line x1={24} x2={BW - 30} y1={y(trend)} y2={y(trend)} className="dg-trend" />
            <text x={BW - 4} y={y(trend) + 3} className="chart-tick" textAnchor="end">
              流れ
            </text>
          </g>
        )}
      </svg>
    </figure>
  );
}
