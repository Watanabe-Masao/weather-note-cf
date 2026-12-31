// 発表と実績の主役の表（12/19 渡辺さん「B」＝上の 7 日の表と同じ形）：伝えたいこと＝この日の予報は、出した日ごとにどう変わり、
// 実績はどうだったか。列＝予報を出した日（項目ごとに、その日のいちばん新しい発表）、右端の列＝実績（過ぎた日だけ）。
// 続いた線にしない（横は時刻でなく「出した日」。線にすると 1 日の流れに見える）。降水確率は棒にしない（棒は雨の量に見える）。数で書く。
//
// 比べの決まりは shared/forecastCompare.ts（12/20 段階 2、渡辺さん「A いまの表に足す」）。ここは答えを表すだけ：
//   - ▲▼＝前の日の発表から。相手が 1 日前で、比べの答えが「比べられる」ときだけ付ける（種類・時間帯が違う、記録の無い日をはさむ、は付けない）。
//   - 上の見出し＝発表の種類（週間予報は 1 日の値、府県予報は日中の最高・朝の最低・残りの時間帯の降水確率）。
//   - 記録の無い日は、列を消さずに、わけを言葉で出す。
//   - 降水確率が 1 日全体の値でないときは、数の下に時間帯を添える。前の日の発表とは、同じ時間帯だけで数え直して比べる。
//   - 数に触れると、どの発表の・どの時間帯の値かと、印が無いわけ（吹き出し FloatNote）。
// 実績の列は、いちばん新しい発表と比べる実績（forecastCompare の actualRange）。府県の時間帯は幅（毎正時の値〜日の値）。
import { type ReactNode, useState } from "react";
import { type ActualRange, compare, type DayCell, type ForecastField, forecastFact, type IssueDayGroup, issueDayGroups, popBands, previousDay, type ValueFact } from "../../../shared/forecastCompare";
import { issueLabel, KIND_SHORT, type Kind, leadLabel, type Slot, STATE_TEXT } from "../../../shared/forecastHistoryModel";
import { formatNumber } from "../../../shared/numbers";
import { FIGURE } from "../../design/figure";
import { UNIT } from "../../design/format";
import { DATA } from "../../design/tokens";
import { FloatNote } from "../figures/FloatNote";
import { Glyph } from "../kit";
import { Val, Wx } from "./parts";

/** 予報の札と比べる実績（shared/forecastCompare.ts actualRange）。 */
type Actual = (forecast: ValueFact) => ActualRange;
const FIELDS = ["max", "min", "pop"] as const;
/** 行の色の名前。値は描くときに DATA から読む（テーマで入れ替わる、design-system 2.0b）。 */
const TONE = { max: "hot", min: "cold", pop: "rain" } as const;
const ROW = { max: "最高", min: "最低", pop: "降水" } as const;
const NAME = { max: "最高", min: "最低", pop: "降水確率" } as const;
const KIND_HEAD: Record<Kind, string> = { VPFW50: "週間予報（1日の値）", VPFD51: "府県予報" };
const HOUR = 60;
const DAY_END = 24 * HOUR;

const shown = (v: number) => formatNumber(v, Number.isInteger(v) ? 0 : 1);
const kindOf = (f: ValueFact): Kind | null => (f.origin.from === "forecast" ? f.origin.kind : null);
/** 時間帯の集まりが 1 日全体（0〜24時）か。 */
export const whole = (f: ValueFact) => f.spans.length > 0 && f.spans[0][0] === 0 && f.spans[f.spans.length - 1][1] === DAY_END;
/** 時間帯の言い方：「12〜24時」。 */
const spanText = (f: ValueFact) => (f.spans.length ? `${f.spans[0][0] / HOUR}〜${f.spans[f.spans.length - 1][1] / HOUR}時` : "");
/** 数の下の断り：24 時まで続く残りの時間帯は「12時〜」。 */
const bandNote = (f: ValueFact) => (f.spans[f.spans.length - 1][1] === DAY_END ? `${f.spans[0][0] / HOUR}時〜` : spanText(f));

/** 時間帯ごとの降水確率の推移（前の日の発表 → この発表）。同じ時間帯どうしなので、向きを言える。 */
export type BandMove = { span: string; before: number | null; now: number | null; dir: "up" | "down" | "same" | null };
export type Move = { mark: "up" | "down" | null; why: string | null; bands?: BandMove[] };

const dirOf = (now: number | null, before: number | null) => (now == null || before == null ? null : now > before ? "up" : now < before ? "down" : "same");
const slotOf = (g: IssueDayGroup, f: ValueFact) => g.slots.find((s) => f.origin.from === "forecast" && s.key === f.origin.key) ?? null;
const said = (d: "up" | "down" | "same", head = "前の日の発表") => (d === "same" ? `${head}と同じ値です` : `${head}より${d === "up" ? "上がりました" : "下がりました"}`);

/**
 * 前の日の発表からの印と、印が無いわけ（吹き出しに出す文）。印は、相手が 1 日前で「比べられる」ときだけ。
 * 府県の降水確率で時間帯が違うときは、前の日の発表を、この発表と同じ時間帯だけで数え直して比べる（12/20 渡辺さん：
 * 同じ時間帯どうしなら、上がった・下がったを言える）。時間帯ごとの推移も返す。
 */
export function moveOf(groups: readonly IssueDayGroup[], i: number, field: ForecastField): Move {
  const now = groups[i].cells[field];
  if (!now || now.fact.v == null) return { mark: null, why: null };
  const { selection, partner } = previousDay(groups, i, field);
  if (!partner) return { mark: null, why: null };
  if (!selection.adjacent) return { mark: null, why: "前の日の発表の記録が無いので、上がった・下がったは言いません" };
  const c = compare(now.fact, partner.fact);
  if (c.state === "comparable") return { mark: c.direction === "same" ? null : c.direction, why: said(c.direction) };
  const pk = kindOf(partner.fact);
  if (c.state === "incomparable" && pk && pk !== kindOf(now.fact)) return { mark: null, why: `前の日は${KIND_SHORT[pk]}予報の値です。別の値なので、上がった・下がったは言いません` };
  if (c.state === "incomparable" && c.reason === "different-period") {
    const mine = slotOf(groups[i], now.fact);
    const theirs = slotOf(groups[i - 1], partner.fact);
    if (field === "pop" && mine && theirs) {
      const again = compare(now.fact, forecastFact(theirs, "pop", { day: now.fact.day, station: now.fact.station }, now.fact.spans));
      const before = popBands(theirs);
      const bands = popBands(mine).map((b): BandMove => {
        const p = before.find((x) => x.span[0] === b.span[0] && x.span[1] === b.span[1])?.v ?? null;
        return { span: `${b.span[0] / HOUR}〜${b.span[1] / HOUR}時`, before: p, now: b.v, dir: dirOf(b.v, p) };
      });
      if (again.state === "comparable") return { mark: again.direction === "same" ? null : again.direction, why: said(again.direction, `同じ時間帯（${spanText(now.fact)}）で比べると、前の日の発表`), bands };
    }
    return { mark: null, why: `前の日は ${spanText(partner.fact)}の値です。時間帯が違うので、上がった・下がったは言いません` };
  }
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
  const act = (f: "max" | "min"): ActualRange | null => {
    const fact = newest(f);
    return actual && fact ? actual(fact) : null;
  };
  const pi = pick ? groups.findIndex((g) => g.lead === pick.lead) : -1;
  const pc: DayCell | null = pick && pi >= 0 ? groups[pi].cells[pick.field] : null;
  const origin = pc?.fact.origin.from === "forecast" ? pc.fact.origin : null;
  const pm = pick && pi >= 0 ? moveOf(groups, pi, pick.field) : null;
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
                  style={{ color: DATA[TONE[f]] }}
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
                  {m.mark ? (
                    <i className="issue-move" data-move={m.mark} role="img" aria-label={m.mark === "up" ? "前の日の発表より上がった" : "前の日の発表より下がった"}>
                      <Glyph name={m.mark} size="1em" />
                    </i>
                  ) : (
                    !band && <i className="issue-move" aria-hidden />
                  )}
                  {band && (
                    <i className="issue-move" data-band>
                      <small>{band}</small>
                    </i>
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
            const r = act(f);
            // 幅（府県の時間帯の実績）：小さい方の端を数で、大きい方の端を下の行に「〜」で。
            const lo = r?.state === "exact" ? r.v : r?.state === "bounded" ? r.lo : null;
            const hi = r?.state === "bounded" && r.hi !== r.lo ? r.hi : null;
            return (
              <span key={f} className="issue-v" data-f={f} style={{ color: DATA[TONE[f]] }} aria-label={NAME[f]}>
                {lo != null ? <b>{formatNumber(lo, 1)}</b> : <Val v={undefined} />}
                <i className="issue-move" aria-hidden={hi == null || undefined}>{hi != null && <small>〜{formatNumber(hi, 1)}</small>}</i>
              </span>
            );
          })}
          <span className="issue-v" data-f="rain" style={{ color: DATA[TONE.pop] }} aria-label="雨の量">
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
                {pm?.bands?.map((b) => (
                  <span key={b.span} className="issue-band">
                    <span>{b.span}</span>
                    <span>
                      {b.before == null ? "値なし" : `${shown(b.before)}${UNIT.percent}`} → <b style={{ color: DATA[TONE.pop] }}>{b.now == null ? "値なし" : `${shown(b.now)}${UNIT.percent}`}</b>
                    </span>
                    <i className="issue-move" data-move={b.dir === "up" || b.dir === "down" ? b.dir : undefined} style={{ color: DATA[TONE.pop] }}>{(b.dir === "up" || b.dir === "down") && <Glyph name={b.dir} size="1em" />}</i>
                  </span>
                ))}
                {pm?.why && <span>{pm.why}</span>}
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
