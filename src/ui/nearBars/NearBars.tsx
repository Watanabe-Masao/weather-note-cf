// ひと目の最高気温の比べ（X1 PR 5c、12/17 渡辺さん 21:09「C で。後、スライダーで時間を変えれるように」）：
// 今日（この日）を真ん中の線にした差の棒。左は低い、右は高い。昨日・先週とは 1〜T 時の最高どうし、明日とは予報どうし（斜線）。
// 数は差 1 つ（その日 − 見ている日）で、1 日の画面の比べの行と同じ（shared/x1/near.ts nearView を両方が使う）。
// スライダーで T（何時までの最高で比べるか）を 1 時から今の時まで変えられる。明日との比べ（予報どうし）は T に関わらない。
import { useState } from "react";
import { addDays } from "../../../shared/dates";
import { formatNumber } from "../../../shared/numbers";
import { nearAll, nearView, type NearView } from "../../../shared/x1/near";
import { tOf } from "../../../shared/x1/types";
import type { WeatherStore } from "../../data/store";
import { useX1Hours, x1InputOf } from "../../data/x1/input";
import { DATA } from "../../design/tokens";
import { nearShort } from "../../../shared/insights/day";
import { Slider } from "../kit";
import type { Who } from "../DayBars";
import "./nearBars.css";

const ROWS: { who: Who; off: -7 | -1 | 1 }[] = [
  { who: "week", off: -7 },
  { who: "prev", off: -1 },
  { who: "next", off: 1 },
];
const W = 340;
const ROW_H = 36;
/** 真ん中の線（左は名前の欄）と、差の棒のいちばん長い長さ（両側に差の数の文字の場所を残す）。 */
const MID = 212;
const MAX_LEN = 62;
/** 棒のいちばん長い長さに当たる差。いちばん大きい差が端に収まるよう縮める（3℃ より小さい差は 3℃ の幅で描く）。描くための値で、文には出さない。 */
const span = (views: NearView[]) => views.reduce((m, v) => (Math.abs(v.vsSeen?.d ?? 0) > m ? Math.abs(v.vsSeen!.d) : m), 3);

/** 差が出せないわけの短い言葉。 */
const WHY: Record<NonNullable<NearView["why"]>, string> = { wait: "観測待ち", none: "値が無い", refused: "比べない", range: "向きが決まらない" };

/** 時（日本時間）の 30 分。T をこの時にする時計。 */
const atHour = (date: string, h: number) => Date.parse(`${date}T${String(h).padStart(2, "0")}:30:00+09:00`);

export function NearBars({ store, station, date, today, nameOf }: { store: WeatherStore | null; station: string; date: string; today: string; nameOf: (w: Who) => string }) {
  const nowT = tOf(Date.now());
  const [pick, setPick] = useState<{ date: string; T: number } | null>(null);
  useX1Hours(store, "glance", station, date, today, nowT);
  if (!store) return null;
  // スライダーで選んだ T（この日を開いている間だけ。日を変えたら今の時に戻す）。今の時より先は選べない。
  const T = pick && pick.date === date ? Math.min(pick.T, nowT) : nowT;
  const now = T === nowT ? Date.now() : atHour(today, T);
  const x = x1InputOf(store, station, date, today, now);
  const all = nearAll(x, date, today);
  const views = ROWS.map((r) => ({ ...r, v: nearView(all[[-7, -1, 1, 7].indexOf(r.off)]!, r.off) }));
  // 1〜T 時どうしの比べがあるときだけ、スライダーを出す（過ぎた日どうしは日の最高どうしで、時刻で切らない）。
  const usesT = views.some((r) => r.v.T != null);
  if (views.every((r) => !r.v.vsSeen && !r.v.partnerValue)) return null;
  const k = MAX_LEN / span(views.map((r) => r.v));
  const here = date === today ? "今日" : "この日";
  // 差の言葉は 1 日の画面の比べの行と同じ（shared/insights/day.ts nearShort）。
  const word = (v: NearView) => nearShort(v) || WHY.none;
  const sub = (v: NearView) => (v.T != null ? `${v.T}時まで` : v.fc ? "予報どうし" : "日の最高");
  const label = (r: (typeof views)[number]) => nameOf(r.who).replace("（予報）", "");
  const top = 18;
  const H = top + ROW_H * views.length + 14;
  return (
    <figure className="nb">
      <figcaption className="ds-note">
        真ん中の線が{here}。左は{here}より低い、右は高い（数は その日 − {here}）。{usesT ? `昨日・先週とは${T}時までの最高どうし、` : ""}明日とは予報どうし（斜線）
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="dg-chart" role="img" aria-label={views.map((r) => `${label(r)}（${sub(r.v)}） ${r.v.vsSeen ? `${here}${r.v.fc ? "の予報" : ""}より ${word(r.v)}` : word(r.v)}`).join("、")}>
        <defs>
          <pattern id="nb-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke={DATA.hot} className="dg-hatch" />
          </pattern>
        </defs>
        <line x1={MID} x2={MID} y1={top - 6} y2={H - 10} className="nb-mid" />
        <text x={MID} y={top - 8} textAnchor="middle" className="chart-tick nb-here">
          {here}
        </text>
        {views.map((r, i) => {
          const y = top + i * ROW_H;
          const d = r.v.vsSeen?.d ?? null;
          const color = d == null ? undefined : d > 0 ? DATA.hot : d < 0 ? DATA.cold : undefined;
          const len = d == null ? 0 : Math.abs(d) * k;
          const x0 = d != null && d < 0 ? MID - len : MID;
          return (
            <g key={r.who}>
              <text x={4} y={y + 10} className="nb-who">
                {label(r)}
              </text>
              <text x={4} y={y + 22} className="chart-tick">
                {sub(r.v)}
                {r.v.partnerValue ? ` ${formatNumber(r.v.partnerValue.v, 1)}` : ""}
              </text>
              {d != null && len > 0 && <rect x={x0} y={y + 2} width={len} height={18} fill={r.v.fc ? "url(#nb-hatch)" : color} stroke={color} className="nb-bar" />}
              <text x={d == null ? MID + 8 : d > 0 ? MID + len + 6 : d < 0 ? MID - len - 6 : MID + 8} y={y + 15} textAnchor={d != null && d < 0 ? "end" : "start"} className={d == null ? "chart-tick" : "nb-d"} style={color ? { fill: color } : undefined}>
                {d == null ? WHY[r.v.why ?? "none"] : word(r.v)}
              </text>
            </g>
          );
        })}
      </svg>
      {usesT && nowT > 1 && (
        <div className="nb-t">
          <Slider min={1} max={nowT} step={1} thumbs={[{ value: T, label: "何時までの最高で比べるか", valueText: `${T}時まで`, onChange: (v) => setPick({ date, T: v }) }]} />
          <span className="nb-t-v">{T}時まで</span>
        </div>
      )}
    </figure>
  );
}

/** 開いた日の、比べに使う相手の日（試験の読み口）。 */
export const nearBarDates = (date: string) => ROWS.map((r) => addDays(date, r.off));
