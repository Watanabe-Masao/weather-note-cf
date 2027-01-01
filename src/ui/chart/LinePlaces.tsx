// 並べるの読み取りの欄：対象日が、並べた日の全体の中でどこにあるか（src/lineupRead.ts）。1 日との差は、列を押したときの詳しい面（GraphReadout）が言う。
import type { KeyboardEvent, ReactNode } from "react";
import { formatNumber, NO_VALUE } from "../../../shared/numbers";
import { HAZY, type Place, VISIBILITY_CAP } from "../../lineupRead";

export interface PlaceRow extends Place {
  label: ReactNode;
  unit: string;
  digits: number;
  color: string;
  /** まとめで、行を押したとき。 */
  onPick?: () => void;
  /** 予報の値（言い切らない）。 */
  forecast: boolean;
  /** 今日ここまでの値（まだ変わりうるので順位を言わない）。 */
  soFar: boolean;
  /** 今日の、時間がそろってから出る値（無いときのわけを言う）。 */
  early: boolean;
}

const W = 100;
/** 並べた日を点で置いた 1 本の目盛り。濃い点が対象日、短い縦線が並べた日の平均。 */
function Dots({ row }: { row: PlaceRow }) {
  const s = row.stats!, all = row.now == null ? row.others : [...row.others, row.now];
  const lo = Math.min(...all), hi = Math.max(...all), x = (v: number) => (hi === lo ? 50 : ((v - lo) / (hi - lo)) * W);
  return (
    <span className="lp-dots" aria-hidden>
      {row.wet == null && row.hazy == null && !row.changed && <i className="lp-mean" style={{ left: `${x(s.mean)}%` }} />}
      {row.others.map((v, i) => <i key={i} className="lp-dot" style={{ left: `${x(v)}%` }} />)}
      {row.now != null && <i className={row.soFar || row.forecast ? "lp-now soft" : "lp-now"} style={{ left: `${x(row.now)}%`, borderColor: row.color, ...(row.soFar || row.forecast ? {} : { background: row.color }) }} />}
    </span>
  );
}

/** 「11日中 低い方から2番目の見込み」。 */
export function placeText(r: PlaceRow): string | null {
  if (r.now == null) return null;
  if (r.changed) return `${+r.changed.slice(0, 4)}年${+r.changed.slice(5, 7)}月に測り方が変わったので、順位は付けません`;
  if (r.soFar) return "今日ここまでの値。順位はまだ決まらない";
  if (r.wet != null && r.now === 0) return `雨の日は${r.others.length}日のうち${r.wet}日`;
  if (r.hazy != null && r.now >= VISIBILITY_CAP) return `${HAZY}は${r.others.length}日のうち${r.hazy}日`;
  return r.word && `${r.of}日中 ${r.word}${r.forecast ? (r.word.endsWith("番目") ? "の見込み" : "見込み") : ""}${r.tie ? "（同じ値あり）" : ""}`;
}

export function LinePlaces({ title, size, rows, waiting, failed, missing, brief = false }: { /** まとめ：平均・範囲を書かない。 */ brief?: boolean; title: ReactNode; size: ReactNode; rows: PlaceRow[]; /** まだ読み込んでいる日の数。 */ waiting: number; failed: number; missing: number }) {
  const f = (r: PlaceRow, v: number) => formatNumber(v, r.digits);
  return (
    <div className="readout-card line-places" aria-live="polite">
      <div className="lp-head">
        <b className="ro-title">{title}</b>
        {size}
      </div>
      {rows.map((r) => {
        const s = waiting ? null : r.stats, text = waiting ? `並べた日を読み込み中（あと${waiting}日）` : placeText(r);
        return (
          <div key={r.key} className="lp-row" {...(r.onPick && { "data-go": "", role: "button", tabIndex: 0, onClick: r.onPick, onKeyDown: (e: KeyboardEvent) => e.key === "Enter" && r.onPick!() })}>
            <span className="lp-name">{r.label}<small>{r.unit}</small></span>
            <span className="lp-value" style={{ color: r.color }}>{r.now == null ? NO_VALUE : f(r, r.now)}</span>
            {s && <Dots row={r} />}
            <span className="lp-said">{text ?? (r.now == null ? r.early ? "今日の値は、時間がそろってから出ます" : "この日の値がありません" : "並べた日が少なく、順位は言えない")}</span>
            {s && !brief && (
              <span className="lp-stats">
                {r.wet != null ? (r.now !== 0 && <>雨の日 <b>{r.wet}</b>日・</>) : r.hazy != null ? ((r.now == null || r.now < VISIBILITY_CAP) && <>{HAZY} <b>{r.hazy}</b>日・</>) : !r.changed && <>平均 <b>{f(r, s.mean)}</b>・</>}
                範囲 <b>{f(r, s.lo)}〜{f(r, s.hi)}</b>
              </span>
            )}
          </div>
        );
      })}
      {failed > 0 && <p className="chart-note">並べた日のうち{failed}日は読み込めませんでした。</p>}
      {!waiting && missing > failed && <p className="chart-note">並べた日のうち{missing - failed}日は値がありません。</p>}
    </div>
  );
}
