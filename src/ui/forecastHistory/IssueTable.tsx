// 発表と実績の主役の表（12/19 渡辺さん「B」＝上の 7 日の表と同じ形）：伝えたいこと＝この日の予報は、出した日ごとにどう変わり、
// 実績はどうだったか。列＝予報を出した日（その日のいちばん新しい発表）、右端の列＝実績（過ぎた日だけ）。
// 続いた線にしない（横は時刻でなく「出した日」。線にすると 1 日の流れに見える）。降水確率は棒にしない（棒は雨の量に見える）。数で書く。
// ▲▼＝前の日の発表から変わった向き。種類が違う発表（週間＝日の値、府県＝日中の最高・朝の最低・残りの時間帯の最大）は別の値なので比べない。
// 実績は、いちばん新しい発表と同じ範囲の値（actual.ts rangedTemps）。
import type { ReactNode } from "react";
import { leadLabel, type Slot } from "../../../shared/forecastHistoryModel";
import { formatNumber } from "../../../shared/numbers";
import { FIGURE } from "../../design/figure";
import { UNIT } from "../../design/format";
import { DATA } from "../../design/tokens";
import { Glyph } from "../kit";
import { axisOf } from "../todayAnswer/tiles";
import { Val, vNum, Wx } from "./parts";

type Field = "max" | "min" | "pop";
type Actual = (kind: Slot["kind"]) => { max: number | null; min: number | null };
type Cell = { v: number | null; kind: Slot["kind"] | null; from: Slot };
export type IssueDay = { lead: number; last: Slot; cells: Record<Field, Cell> };
const FIELDS = ["max", "min", "pop"] as const;
const COLOR = { max: DATA.hot, min: DATA.cold, pop: DATA.rain } as const;
const ROW = { max: "最高", min: "最低", pop: "降水" } as const;
const NAME = { max: "最高", min: "最低", pop: "降水確率" } as const;

/** その発表の降水確率：週間は日の値、府県は残っている 6 時間ごとの値のいちばん大きいもの（下の階段のグラフの「最大」と同じ）。 */
const popOf = (s: Slot): number | null => (s.kind === "VPFW50" ? vNum(s.values?.popDay) : (axisOf((s.values?.pop6 ?? []).map((q) => vNum(q)), 0)?.hi ?? null));
const numOf = (s: Slot, f: Field) => (f === "pop" ? popOf(s) : vNum(s.values?.[f]));

/** 出した日（何日前か）ごとのまとまり。項目ごとに、その日のうち値を持ついちばん新しい発表の値（夕方の発表はその日の最高を持たない）。 */
export function issueDays(slots: Slot[]): IssueDay[] {
  const days: IssueDay[] = [];
  for (const s of slots) {
    if (s.state !== "ok" || !s.values) continue;
    let d = days[days.length - 1];
    if (!d || d.lead !== s.lead) {
      const none = { v: null, kind: null, from: s };
      d = { lead: s.lead, last: s, cells: { max: none, min: none, pop: none } };
      days.push(d);
    }
    d.last = s;
    for (const f of FIELDS) {
      const v = numOf(s, f);
      if (v != null) d.cells[f] = { v, kind: s.kind, from: s };
      else if (d.cells[f].v == null) d.cells[f] = { v: null, kind: null, from: s };
    }
  }
  return days;
}

const shown = (v: number) => formatNumber(v, Number.isInteger(v) ? 0 : 1);

/** 前の日の発表から：上がった・下がった。値が無い・種類が違う・同じ値 なら印なし。 */
function Move({ now, prev }: { now: Cell; prev: Cell | undefined }) {
  const moved = now.v != null && prev?.v != null && prev.kind === now.kind && prev.v !== now.v;
  if (!moved) return <i className="issue-move" aria-hidden />;
  const up = now.v! > prev!.v!;
  return (
    <i className="issue-move" data-move={up ? "up" : "down"} role="img" aria-label={up ? "前の発表より上がった" : "前の発表より下がった"}>
      <Glyph name={up ? "up" : "down"} size="1em" />
    </i>
  );
}

export function IssueTable({ slots, actual, rain = null, icon = null, label }: {
  slots: Slot[];
  /** 実績の最高・最低（過ぎた日だけ）。発表の種類ごとに同じ範囲の値。 */
  actual?: Actual;
  /** その日の雨の量の実績（mm、過ぎた日だけ）。 */
  rain?: number | null;
  /** 実績の日の天気の絵。 */
  icon?: ReactNode;
  label: string;
}) {
  const days = issueDays(slots);
  if (!days.length) return null;
  const kindOf = (f: Field) => days.findLast((d) => d.cells[f].kind)?.cells[f].kind ?? null;
  const act = (f: "max" | "min") => {
    const k = kindOf(f);
    return actual && k ? actual(k)[f] : null;
  };
  return (
    <div className="issue-table" role="group" aria-label={label} style={{ gridTemplateColumns: `auto repeat(${days.length}, minmax(0, 1fr))${actual ? " minmax(0, 1.3fr)" : ""}` }}>
      <div className="issue-col rows" aria-hidden>
        <span className="issue-when" />
        <span className="issue-wx" />
        {FIELDS.map((f) => (
          <span key={f} className="issue-v">
            <span className="issue-row">{ROW[f]}</span>
            <i className="issue-move" />
          </span>
        ))}
      </div>
      {days.map((d, j) => (
        <div key={d.lead} className={`issue-col${d.lead <= 1 ? " near" : ""}`} data-lead={d.lead} role="group" aria-label={`${leadLabel(d.lead)}に出した予報`}>
          <span className="issue-when">{leadLabel(d.lead)}</span>
          <span className="issue-wx">
            <Wx s={d.last} size={FIGURE.issueTable.icon} />
          </span>
          {FIELDS.map((f) => {
            const c = d.cells[f];
            return (
              <span key={f} className="issue-v" data-f={f} style={{ color: COLOR[f] }} aria-label={NAME[f]}>
                {c.v != null ? (
                  <b>
                    {shown(c.v)}
                    {f === "pop" && <small>{UNIT.percent}</small>}
                  </b>
                ) : (
                  <Val v={f === "pop" ? undefined : c.from.values?.[f]} />
                )}
                <Move now={c} prev={days[j - 1]?.cells[f]} />
              </span>
            );
          })}
        </div>
      ))}
      {actual && (
        <div className="issue-col actual" data-actual role="group" aria-label="実績">
          <span className="issue-when">実績</span>
          <span className="issue-wx">{icon}</span>
          {(["max", "min"] as const).map((f) => {
            const v = act(f);
            return (
              <span key={f} className="issue-v" data-f={f} style={{ color: COLOR[f] }} aria-label={NAME[f]}>
                {v != null ? <b>{formatNumber(v, 1)}</b> : <Val v={undefined} />}
                <i className="issue-move" aria-hidden />
              </span>
            );
          })}
          <span className="issue-v" data-f="rain" style={{ color: COLOR.pop }} aria-label="雨の量">
            {rain != null ? (
              <b>{formatNumber(rain, 1)}</b>
            ) : (
              <Val v={undefined} />
            )}
            <i className="issue-move">{rain != null && <small>{UNIT.rain}</small>}</i>
          </span>
        </div>
      )}
    </div>
  );
}
