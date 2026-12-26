// 主張：一日の中の天気の移り変わり（12/26 渡辺さん「3時間の塊で作る」）。画面にはまだつながない（毎日の記事の材料が使う）。
// 気象庁の 1 時間ごとの天気の記録（1〜24 時、観測の終わった日）から、空がどの順に、いつ替わったかを返す。
//   塊（kind が空の名前）：同じ空が minH 時間以上続いた所。同じ空の塊のあいだが minH 時間より短ければ、切らずに「間の短い変化」（shorts）に残す。
//   入れ替わり（kind が mixed）：どの空も minH 時間続かないまま、minH 時間以上たった所。
//   変わり目（turns）：違う塊のあいだ・一日の端の、minH 時間より短い所。どの塊にも入れない。
//   一日の形（form）：塊と入れ替わりの並びから、必ずちょうど 1 つ。minH を 1 時間変えると形が変わる日が 3〜4 割あった（高知の 36 日、12/26）ので、
//   形の名前を結論にせず、塊の時刻のほうを使う。
// 決まり（何が壊れるか、から）：
//   - 記録の無い・読めない時刻があれば、一日の形は「分からない」。塊も、その時刻をまたがない。
//   - 空は日の天気の種類と同じ読み方（shared/dayKinds.ts）。雷雨は雨に入れ、雷の時刻を別に残す。
//   - 「雨」の記録は感雨器なので、0.5mm に届かない雨も入る。雨の降った時刻と量は、雨の降り方の型（rainShape.ts）だけが言う。
//     ここは、0.5mm 以上の 1 時間が 1 つも無い雨（塊・短い変化・変わり目のどれでも）に weak の印を付けるだけ。
//   - 一日の端の塊は、前の日から・次の日へ続くかが分からない（edges）。
//   - 「一時・時々・のち」は、気象庁が長さの割合で決めている言葉なので、この型の結果に使わない。
//   - 晴れとくもりの決め方は地点で違う（自動の判別と目視）。確かめた地点だけを受ける。
import { type DayKind, dayKindOfText } from "../dayKinds";
import { familyOf, skiesOf, weatherOf } from "../ids/weather";
import type { WeatherRow } from "../types";
import { meets, TH } from "../weatherThresholds";

/** 塊とみる長さ（時間）。雨の降り方の型の切れ目（RAIN_SHAPE.gapH）と同じ値（食い違えば試験が落ちる）。 */
export const SKY_FLOW = { minH: 3 } as const;
/** 記録の決まり方を確かめた地点（高知：自動の判別）。 */
export const SKY_FLOW_STATIONS: readonly string[] = ["47893"];

/** 一日の形：一日同じ・一度変わる・いったん変わって戻る・順に変わる・何度も変わる・定まらない・分からない。 */
export const SKY_FORMS = ["same", "once", "back", "order", "many", "unsettled", "unknown"] as const;
export type SkyForm = (typeof SKY_FORMS)[number];

/** 続く時刻のまとまり：from 時の記録から to 時の記録まで（両端を含む。1〜24）。 */
export interface SkySpan {
  from: number;
  to: number;
}
interface SkyMarks {
  /** 雷の記録がある時刻。 */
  thunder: number[];
  /** 雨だけ：0.5mm 以上の 1 時間が 1 つも無いか（量の分からない時間があり、ほかも 0.5mm 未満なら null）。 */
  weak?: boolean | null;
}
/** 塊にならない短い空（塊の中の短い変化・変わり目）。 */
export type SkyShort = SkySpan & SkyMarks & { kind: DayKind };
export interface SkyPart extends SkySpan, SkyMarks {
  kind: DayKind | "mixed";
  /** 塊の中の短い変化（入れ替わりでは空）。 */
  shorts: SkyShort[];
  /** 一日の端に接しているか（その先へ続くかは分からない）。 */
  edges: ("start" | "end")[];
}
export type SkyFlowClaim =
  | {
      kind: "ok";
      station: string;
      date: string;
      form: SkyForm;
      parts: SkyPart[];
      turns: SkyShort[];
      /** 記録の無い・読めない時刻。 */
      missing: number[];
      provisional: boolean;
    }
  | { kind: "none"; why: "station" | "forecast" | "noValue" };

const HOURS = 24;

/** 同じ空の続き（分からない時刻は null のまま 1 つの続きになる）。 */
function runsOf(sky: readonly (DayKind | null)[]): (SkySpan & { kind: DayKind | null })[] {
  const runs: (SkySpan & { kind: DayKind | null })[] = [];
  sky.forEach((kind, i) => {
    const last = runs.at(-1);
    if (last && last.kind === kind) last.to = i + 1;
    else runs.push({ kind, from: i + 1, to: i + 1 });
  });
  return runs;
}

/** 並びから一日の形。 */
function formOf(kinds: readonly SkyPart["kind"][]): SkyForm {
  if (kinds.length === 1) return kinds[0] === "mixed" ? "unsettled" : "same";
  if (kinds.length === 2) return "once";
  if (kinds.length === 3) return kinds[0] === kinds[2] && kinds[0] !== "mixed" ? "back" : "order";
  return "many";
}

/** rows は、その日の 1 時間ごとの行（n は 1〜24）。取り違え（別の日・同じ時刻が 2 つ）は投げる。 */
export function skyFlowOf(x: { station: string; date: string; rows: readonly WeatherRow[] }): SkyFlowClaim {
  if (!SKY_FLOW_STATIONS.includes(x.station)) return { kind: "none", why: "station" };
  const at = new Map<number, WeatherRow>();
  for (const r of x.rows) {
    if (r.date !== x.date || !Number.isInteger(r.n) || r.n < 1 || r.n > HOURS) throw new Error(`天気の移り変わり：その日の時別の行ではない（${r.date} の ${r.n}）`);
    if (at.has(r.n)) throw new Error(`天気の移り変わり：同じ時刻の行が 2 つある（${r.date} の ${r.n} 時）`);
    at.set(r.n, r);
  }
  if (x.rows.some((r) => r.type !== "actual")) return { kind: "none", why: "forecast" };
  const sky = Array.from({ length: HOURS }, (_, i) => dayKindOfText(at.get(i + 1)?.weather));
  const missing = sky.flatMap((k, i) => (k ? [] : [i + 1]));
  if (missing.length === HOURS) return { kind: "none", why: "noValue" };

  const runs = runsOf(sky);
  const within = ({ from, to }: SkySpan) => runs.flatMap((r) => (r.kind && r.from >= from && r.to <= to ? [{ kind: r.kind, from: r.from, to: r.to }] : []));
  const known = ({ from, to }: SkySpan) => !missing.some((h) => h >= from && h <= to);
  const long = ({ from, to }: SkySpan) => to - from + 1 >= SKY_FLOW.minH;

  // 塊：長い続き。同じ空の塊のあいだが短くて、全部の時刻が分かっていれば、つなぐ。
  const blocks: (SkySpan & { kind: DayKind })[] = [];
  for (const { kind, from, to } of runs) {
    if (!kind || !long({ from, to })) continue;
    const last = blocks.at(-1);
    const gap = last && { from: last.to + 1, to: from - 1 };
    if (last && gap && last.kind === kind && !long(gap) && known(gap)) last.to = to;
    else blocks.push({ kind, from, to });
  }

  const thunderAt = (h: number) => {
    const w = weatherOf(at.get(h)?.weather);
    return !!w && skiesOf(w).some((s) => familyOf(s) === "thunder");
  };
  const marksOf = (kind: SkyPart["kind"], span: SkySpan): SkyMarks => {
    const hours = Array.from({ length: span.to - span.from + 1 }, (_, i) => span.from + i);
    const mm = hours.map((h) => at.get(h)?.rain);
    const wet = mm.some((v) => typeof v === "number" && meets(TH.hourRainLikely, v));
    return { thunder: hours.filter(thunderAt), ...(kind === "rain" ? { weak: wet ? false : mm.some((v) => typeof v !== "number") ? null : true } : {}) };
  };
  const shortsIn = (span: SkySpan): SkyShort[] => within(span).map((r) => ({ ...r, ...marksOf(r.kind, r) }));
  const partOf = (kind: SkyPart["kind"], span: SkySpan): SkyPart => ({
    kind,
    ...span,
    ...marksOf(kind, span),
    shorts: kind === "mixed" ? [] : shortsIn(span).filter((r) => r.kind !== kind),
    edges: [...(span.from === 1 ? (["start"] as const) : []), ...(span.to === HOURS ? (["end"] as const) : [])],
  });

  const parts: SkyPart[] = [];
  const turns: SkyShort[] = [];
  let next = 1;
  const fill = (gap: SkySpan) => {
    if (gap.to < gap.from) return;
    if (long(gap) && known(gap)) parts.push(partOf("mixed", gap));
    else turns.push(...shortsIn(gap));
  };
  for (const { kind, ...span } of blocks) {
    fill({ from: next, to: span.from - 1 });
    parts.push(partOf(kind, span));
    next = span.to + 1;
  }
  fill({ from: next, to: HOURS });

  return {
    kind: "ok",
    station: x.station,
    date: x.date,
    form: missing.length ? "unknown" : formOf(parts.map((p) => p.kind)),
    parts,
    turns,
    missing,
    provisional: x.rows.some((r) => r.provisional === true),
  };
}
