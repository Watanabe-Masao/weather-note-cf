// 発表と実績の主役の表（12/19 渡辺さん「B」＝上の 7 日の表と同じ形）：伝えたいこと＝この日の予報は、出した日ごとにどう変わり、
// 実績はどうだったか。列＝予報を出した日（項目ごとに、その日のいちばん新しい発表）、右端の列＝実績（過ぎた日だけ）。
// 続いた線にしない（横は時刻でなく「出した日」。線にすると 1 日の流れに見える）。降水確率は棒にしない（棒は雨の量に見える）。数で書く。
//
// 比べの決まりは shared/forecastCompare.ts（12/20 段階 2、渡辺さん「A いまの表に足す」）。ここは答えを表すだけ：
//   - ▲▼＝前の日の発表から。相手が 1 日前で、比べの答えが「比べられる」ときだけ付ける（種類・時間帯が違う、記録の無い日をはさむ、は付けない）。
//   - 上の見出し＝発表の種類（週間予報は 1 日の値、府県予報は日中の最高・朝の最低・残りの時間帯の降水確率）。
//   - 記録の無い日は、列を消さずに、わけを言葉で出す。
//   - 降水確率が 1 日全体の値でないときは、数の下に時間帯を添える。
//   - 数に触れると、どの発表の・どの時間帯の値かと、印が無いわけ（吹き出し FloatNote）。
// 実績の列は、いちばん新しい発表と同じ範囲の値（actual.ts rangedTemps）。実績の質と粒度は段階 3。
import { type ReactNode, useState } from "react";
import { compare, type DayCell, type ForecastField, type IssueDayGroup, issueDayGroups, previousDay, type ValueFact } from "../../../shared/forecastCompare";
import { issueLabel, KIND_SHORT, type Kind, leadLabel, type Slot, STATE_TEXT } from "../../../shared/forecastHistoryModel";
import { formatNumber } from "../../../shared/numbers";
import { FIGURE } from "../../design/figure";
import { UNIT } from "../../design/format";
import { DATA } from "../../design/tokens";
import { FloatNote } from "../figures/FloatNote";
import { Glyph } from "../kit";
import { Val, Wx } from "./parts";

type Actual = (kind: Slot["kind"]) => { max: number | null; min: number | null };
const FIELDS = ["max", "min", "pop"] as const;
const COLOR = { max: DATA.hot, min: DATA.cold, pop: DATA.rain } as const;
const ROW = { max: "最高", min: "最低", pop: "降水" } as const;
const NAME = { max: "最高", min: "最低", pop: "降水確率" } as const;
const KIND_HEAD: Record<Kind, string> = { VPFW50: "週間予報（1日の値）", VPFD51: "府県予報" };
const HOUR = 60;
const DAY_END = 24 * HOUR;

const shown = (v: number) => formatNumber(v, Number.isInteger(v) ? 0 : 1);
const kindOf = (f: ValueFact): Kind | null => (f.origin.from === "forecast" ? f.origin.kind : null);
/** 時間帯の集まりが 1 日全体（0〜24時）か。 */
const whole = (f: ValueFact) => f.spans.length > 0 && f.spans[0][0] === 0 && f.spans[f.spans.length - 1][1] === DAY_END;
/** 時間帯の言い方：「12〜24時」。 */
const spanText = (f: ValueFact) => (f.spans.length ? `${f.spans[0][0] / HOUR}〜${f.spans[f.spans.length - 1][1] / HOUR}時` : "");
/** 数の下の断り：24 時まで続く残りの時間帯は「12時〜」。 */
const bandNote = (f: ValueFact) => (f.spans[f.spans.length - 1][1] === DAY_END ? `${f.spans[0][0] / HOUR}時〜` : spanText(f));

export type Move = { mark: "up" | "down" | null; why: string | null };

/** 前の日の発表からの印と、印が無いわけ（吹き出しに出す文）。印は、相手が 1 日前で「比べられる」ときだけ。 */
export function moveOf(groups: readonly IssueDayGroup[], i: number, field: ForecastField): Move {
  const now = groups[i].cells[field];
  if (!now || now.fact.v == null) return { mark: null, why: null };
  const { selection, partner } = previousDay(groups, i, field);
  if (!partner) return { mark: null, why: null };
  if (!selection.adjacent) return { mark: null, why: "前の日の発表の記録が無いので、上がった・下がったは言いません" };
  const c = compare(now.fact, partner.fact);
  if (c.state === "comparable") return c.direction === "same" ? { mark: null, why: "前の日の発表と同じ値です" } : { mark: c.direction, why: c.direction === "up" ? "前の日の発表より上がりました" : "前の日の発表より下がりました" };
  const pk = kindOf(partner.fact);
  if (c.state === "incomparable" && pk && pk !== kindOf(now.fact)) return { mark: null, why: `前の日は${KIND_SHORT[pk]}予報の値です。別の値なので、上がった・下がったは言いません` };
  if (c.state === "incomparable" && c.reason === "different-period") return { mark: null, why: `前の日は ${spanText(partner.fact)}の値です。時間帯が違うので、上がった・下がったは言いません` };
  return { mark: null, why: "前の日の発表とは比べられません" };
}

/** 何の値か（吹き出しの 1 行目）。 */
function whatOf(f: ValueFact): string {
  if (f.stat === "pop.day") return "1 日の降水確率";
  if (f.stat === "pop.6h.max") return `${spanText(f)}のうち、いちばん高い降水確率`;
  const name = f.stat === "temp.max" ? "最高気温" : "最低気温";
  return whole(f) ? `1 日の${name}` : `${spanText(f)}の${name}`;
}
/** この値のあとに同じ日の発表が続いたとき：その発表がどうだったか。 */
const CARRIED: Partial<Record<Slot["state"], string>> = {
  ok: "この日の後の発表には、この項目がありません",
  failed: "この日の後の発表は取れていません。最後に確かめられた値です",
  missing: "この日の後の発表は記録がありません。最後に確かめられた値です",
  cancelled: "この日の後の発表は取り消されました。その前の発表の値です",
};

/** 列の種類：その日の値の発表の種類。記録の無い日は前の列と同じまとまりに入れる。 */
function headRuns(groups: readonly IssueDayGroup[]): { kind: Kind | null; from: number; n: number }[] {
  const runs: { kind: Kind | null; from: number; n: number }[] = [];
  groups.forEach((g, i) => {
    const kind = g.last?.kind ?? null;
    const last = runs[runs.length - 1];
    if (last && (kind == null || last.kind == null || last.kind === kind)) {
      last.n += 1;
      last.kind ??= kind;
    } else runs.push({ kind, from: i, n: 1 });
  });
  return runs;
}

type Picked = { at: Element; lead: number; field: ForecastField };

export function IssueTable({ slots, day, station, actual, rain = null, icon = null, label }: {
  slots: Slot[];
  /** 対象の日と地点（値の札に写す）。 */
  day: string;
  station: string;
  /** 実績の最高・最低（過ぎた日だけ）。発表の種類ごとに同じ範囲の値。 */
  actual?: Actual;
  /** その日の雨の量の実績（mm、過ぎた日だけ）。 */
  rain?: number | null;
  /** 実績の日の天気の絵。 */
  icon?: ReactNode;
  label: string;
}) {
  const [pick, setPick] = useState<Picked | null>(null);
  // 記録の始まりより前の日は列にしない（間と後ろの記録の無い日は残す）。
  const every = issueDayGroups(slots, { day, station });
  const groups = every.slice(every.findIndex((g) => g.last));
  if (!every.some((g) => g.last)) return null;
  const newest = (f: "max" | "min") => groups.findLast((g) => g.cells[f]?.fact.v != null)?.cells[f]?.fact ?? null;
  const act = (f: "max" | "min") => {
    const k = newest(f) && kindOf(newest(f)!);
    return actual && k ? actual(k)[f] : null;
  };
  const pi = pick ? groups.findIndex((g) => g.lead === pick.lead) : -1;
  const pc: DayCell | null = pick && pi >= 0 ? groups[pi].cells[pick.field] : null;
  const origin = pc?.fact.origin.from === "forecast" ? pc.fact.origin : null;
  return (
    <div className="issue-table" role="group" aria-label={label} style={{ gridTemplateColumns: `auto repeat(${groups.length}, minmax(0, 1fr))${actual ? " minmax(0, 1.3fr)" : ""}` }}>
      {headRuns(groups).map((r) => (
        <span key={r.from} className="issue-kind" style={{ gridColumn: `${r.from + 2} / span ${r.n}` }}>
          {r.kind ? (r.n > 2 ? KIND_HEAD[r.kind] : `${KIND_SHORT[r.kind]}予報`) : null}
        </span>
      ))}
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
      {groups.map((g, i) =>
        g.last ? (
          <div key={g.lead} className={`issue-col${g.lead <= 1 ? " near" : ""}`} data-lead={g.lead} role="group" aria-label={`${leadLabel(g.lead)}に出した予報`}>
            <span className="issue-when">{leadLabel(g.lead)}</span>
            <span className="issue-wx">
              <Wx s={g.last} size={FIGURE.issueTable.icon} />
            </span>
            {FIELDS.map((f) => {
              const c = g.cells[f];
              const fact = c?.fact;
              const on = pick?.lead === g.lead && pick.field === f;
              const m = moveOf(groups, i, f);
              const band = fact && fact.v != null && f === "pop" && !whole(fact) ? bandNote(fact) : null;
              return (
                <button
                  key={f}
                  type="button"
                  className="issue-v"
                  data-f={f}
                  data-on={on || undefined}
                  style={{ color: COLOR[f] }}
                  aria-label={`${NAME[f]} ${fact?.v != null ? shown(fact.v) : "値なし"}`}
                  onClick={(e) => setPick(on ? null : { at: e.currentTarget, lead: g.lead, field: f })}
                >
                  {fact?.v != null ? (
                    <b>
                      {shown(fact.v)}
                      {f === "pop" && <small>{UNIT.percent}</small>}
                    </b>
                  ) : (
                    <Val v={f === "pop" ? undefined : g.last!.values?.[f]} />
                  )}
                  {band ? (
                    <i className="issue-move" data-band>
                      <small>{band}</small>
                    </i>
                  ) : m.mark ? (
                    <i className="issue-move" data-move={m.mark} role="img" aria-label={m.mark === "up" ? "前の日の発表より上がった" : "前の日の発表より下がった"}>
                      <Glyph name={m.mark} size="1em" />
                    </i>
                  ) : (
                    <i className="issue-move" aria-hidden />
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div key={g.lead} className="issue-col none" data-lead={g.lead} role="group" aria-label={`${leadLabel(g.lead)}に出した予報`}>
            <span className="issue-when">{leadLabel(g.lead)}</span>
            <span className="issue-none">{STATE_TEXT[g.slots[g.slots.length - 1]?.state ?? "missing"]}</span>
          </div>
        ),
      )}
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
            {rain != null ? <b>{formatNumber(rain, 1)}</b> : <Val v={undefined} />}
            <i className="issue-move">{rain != null && <small>{UNIT.rain}</small>}</i>
          </span>
        </div>
      )}
      <FloatNote anchor={pick?.at ?? null} open={!!pick && pi >= 0} onClose={() => setPick(null)} title={origin ? `${issueLabel(origin.at)}の発表・${KIND_SHORT[origin.kind]}予報` : pick ? leadLabel(pick.lead) : null}>
        {pick && pi >= 0 && (
          <span className="issue-note">
            {pc?.fact.v != null ? (
              <>
                <span>{whatOf(pc.fact)}</span>
                {moveOf(groups, pi, pick.field).why && <span>{moveOf(groups, pi, pick.field).why}</span>}
                {pc.carried && CARRIED[pc.carried.later] && <span>{CARRIED[pc.carried.later]}</span>}
                {origin?.revised && <span>訂正のあった発表です（今の版の値）</span>}
              </>
            ) : (
              <span>この日の発表に、この値はありません</span>
            )}
          </span>
        )}
      </FloatNote>
    </div>
  );
}
