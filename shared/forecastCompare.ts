// 予報どうし・予報と実績を「比べてよいか」の決まり（2026-12-20 渡辺さん、外部レビュー FH01〜08・再審査 FC-01〜07・FC2-01〜05）。
// 発表と実績の面は、ここの答えからだけ、印・差・当たり外れの文を作る（段階 2〜4 で寄せる。このファイルは段階 1：まだどこからも呼ばない）。
//
// 責務は 4 つ（5 つ目の「表し方」は画面と文の側）：
//   1 値の札（ValueFact）   ：値と、それが何の値か（対象の日・地点・項目・統計量・時間帯・粒度）、質、由来。数は質が悪くても消さない。
//   2 相手の選び方（Selection）：どの相手と比べることにしたか。間に欠けた発表があったか、日が隣り合うかは、ここが持つ。
//   3 成立の判定（compatibility）：2 つの札が、同じ定義の値か。
//   4 比べの答え（Comparison）：比べられる／参考だけ／比べられない／分からない。差を持つのは「比べられる」だけ。
//
// 決まり：
//   - 差の向きは 1 つ：delta = subject.v − baseline.v（compare の第 1 引数 − 第 2 引数）。文や印の側で符号を返さない。
//   - 「間の発表が欠けている」は値の比べの成立とは別（値は比べられる。続いた変化とは言えない）。Selection が持つ。
//   - 毎正時の値から数えた実績（粒度 hourly）と、連続の値（予報の最高・日の統計値）は「参考だけ」。差も当たり外れも出さない。
//   - 資料不足（DS-10）の値は、数と印を札に残し、比べは「分からない」。数えから外して注で断る（shared/availability.ts と同じ）。
//   - 取り消された発表は、その発表だけを使わない。前の別の発表を無効にはしない。取れなかった・記録なしの発表の後ろに残る値は、
//     「最後に確かめられた値」で、「いちばん新しい」とは言わない（carried.later）。
//   - 降水確率の「6 時間ごとの最大」は 1 日の確率ではない（統計量 pop.6h.max）。時間帯の集まりが同じものどうしだけ比べる。
//
// まだやらないこと：その時点で見えていた値の再現（訂正の公表時刻は記録に無い。最新の情報に強くする構想 L1・L2）。

import type { Kind, Slot, SlotState, V } from "./forecastHistoryModel";
import { roundJma } from "./numbers";
import { popDayMax } from "./popDay";
import { digitsOf } from "./shownDigits";
import { CLOCK_6H, CLOCK_DAY, hoursOf, JMA_MAX, JMA_MIN } from "./timeBands";
import type { WeatherRow } from "./types";

/** 何を数えた値か。同じ統計量どうしだけ比べる。 */
export type Stat = "temp.max" | "temp.min" | "pop.day" | "pop.6h.max";
export type Unit = "degC" | "percent";
/** 連続の値（気象庁の予報・日の統計値）か、毎正時の標本から数えた値か。 */
export type Grain = "continuous" | "hourly";
/** 値の質。insufficient＝気象庁の「]」（資料不足、DS-10）。 */
export type FactQuality = "normal" | "insufficient";
/** 数が無いわけ。 */
export type NoNumber = "absent" | "none" | "invalid" | "cancelled" | "missing" | "failed" | "notIssued" | "incomplete";
/** 時間帯：その日の 0:00（日本時間）からの分。[from, to)。 */
export type Span = readonly [from: number, to: number];

export type Origin =
  | { from: "forecast"; kind: Kind; at: string; key: string; revised: boolean }
  | { from: "observed"; table: "daily" | "hourly" };

export interface ValueFact {
  /** 数。質が悪くても消さない（資料不足の 18.0 は 18.0 のまま）。無いときは null とわけ。 */
  v: number | null;
  why: NoNumber | null;
  /** 対象の日と地点（アプリの地点の番号。予報の区域・地点はここに結んだもの）。 */
  day: string;
  station: string;
  stat: Stat;
  unit: Unit;
  /** 対象の時間帯の集まり（始まりの順、重なりなし）。 */
  spans: readonly Span[];
  grain: Grain;
  quality: FactQuality;
  origin: Origin;
}

export type Comparison =
  | { state: "comparable"; delta: number; direction: "up" | "down" | "same" }
  | { state: "reference"; reason: "sampled-extreme" }
  | { state: "incomparable"; reason: "different-target" | "different-period" | "different-statistic" | "different-unit" }
  | { state: "unknown"; reason: "missing" | "invalid" | "cancelled" | "insufficient-quality" };

const DAY: Span = [CLOCK_DAY.bands("", null)[0].from, CLOCK_DAY.bands("", null)[0].to];
const span = (b: { from: number; to: number }): Span => [b.from, b.to];
const TEMP_SPAN = { max: span(JMA_MAX.bands("", null)[0]), min: span(JMA_MIN.bands("", null)[0]) } as const;
const POP_SPANS: readonly Span[] = CLOCK_6H.bands("", null).map(span);
const DIGITS: Record<Unit, number> = { degC: digitsOf("℃"), percent: digitsOf("%") };

/** 並びのいちばん大きい・小さい数（空でない並びだけに使う）。 */
const highest = (ns: readonly number[]) => ns.reduce((m, n) => (n > m ? n : m));
const lowest = (ns: readonly number[]) => ns.reduce((m, n) => (n < m ? n : m));

const numOf = (v: V | null | undefined): number | null => {
  if (!v || v.s !== "value") return null;
  const n = typeof v.v === "number" ? v.v : v.v === "" ? Number.NaN : Number(v.v);
  return Number.isFinite(n) ? n : null;
};
/** 値の無いわけ：項目なし／値なし／読めない値。 */
const whyOf = (v: V | null | undefined): NoNumber => (!v || v.s === "absent" ? "absent" : v.s === "none" ? "none" : "invalid");
const STATE_WHY: Record<Exclude<SlotState, "ok">, NoNumber> = { cancelled: "cancelled", missing: "missing", failed: "failed", notIssued: "notIssued" };

/** 時間帯の集まりを、始まりの順に並べ、同じものを 1 つにする。重なりがあれば null（判定できない）。 */
export function normalSpans(spans: readonly Span[]): readonly Span[] | null {
  const sorted = [...spans].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: Span[] = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && last[0] === s[0] && last[1] === s[1]) return null;
    if (last && s[0] < last[1]) return null;
    out.push(s);
  }
  return out;
}

export type ForecastField = "max" | "min" | "pop";

/**
 * 発表の値の札。週間：日の最高・最低（0〜24時）、日の降水確率。府県：日中の最高（9〜18時）・朝の最低（0〜9時）、
 * 降水確率は対象の 6 時間ごとの値の最大（発表より前の時間帯は対象外で、時間帯の集まりに入らない）。
 * 対象の時間帯のうち 1 つでも値が無ければ、最大は言わない（none）。0〜100 の外は invalid。
 * only：府県の降水確率を、その時間帯の集まりだけで数え直す（後の発表と同じ時間帯にそろえて比べるため。足りない時間帯があれば、
 * 集まりが違う札になり、比べの答えは「比べられない」のまま）。
 */
export function forecastFact(s: Slot, field: ForecastField, at: { day: string; station: string }, only?: readonly Span[]): ValueFact {
  const weekly = s.kind === "VPFW50";
  const origin: Origin = { from: "forecast", kind: s.kind, at: s.at, key: s.key, revised: s.copies.some((c) => c.info_type === "訂正") };
  const base = { day: at.day, station: at.station, grain: "continuous" as const, quality: "normal" as const, origin };
  const pop = field === "pop";
  const stat: Stat = pop ? (weekly ? "pop.day" : "pop.6h.max") : field === "max" ? "temp.max" : "temp.min";
  const unit: Unit = pop ? "percent" : "degC";
  const whole = { ...base, stat, unit };
  const none = (why: NoNumber, spans: readonly Span[] = []): ValueFact => ({ ...whole, v: null, why, spans });
  if (s.state !== "ok") return none(STATE_WHY[s.state]);
  const v = s.values;
  if (!v) return none("absent");
  if (!pop) {
    const spans = [weekly ? DAY : TEMP_SPAN[field]];
    const n = numOf(v[field]);
    return n == null ? none(whyOf(v[field]), spans) : { ...whole, v: n, why: null, spans };
  }
  const inRange = (n: number) => n >= 0 && n <= 100;
  if (weekly) {
    const n = numOf(v.popDay);
    if (n == null) return none(whyOf(v.popDay), [DAY]);
    return inRange(n) ? { ...whole, v: n, why: null, spans: [DAY] } : none("invalid", [DAY]);
  }
  // null＝発表より前の時間帯（対象外）。対象の時間帯だけを集まりに入れる。only があれば、そのうち only にある時間帯だけ。
  const mine = popSlots(s).filter((x): x is { q: V; span: Span } => x.q != null && (!only || only.some((o) => o[0] === x.span[0] && o[1] === x.span[1])));
  const spans = mine.map((x) => x.span);
  if (!mine.length) return none("absent");
  const nums = mine.map((x) => numOf(x.q));
  const bad = mine.find((_, i) => nums[i] == null);
  if (bad) return none(whyOf(bad.q), spans);
  if (!nums.every((n) => inRange(n!))) return none("invalid", spans);
  const top = popDayMax(nums, (n) => n);
  return top ? { ...whole, v: top.v, why: null, spans } : none("none", spans);
}

const popSlots = (s: Slot) => (s.state === "ok" ? (s.values?.pop6 ?? []) : []).map((q, i) => ({ q, span: POP_SPANS[i] })).filter((x) => x.span != null);

/** 府県の発表の、時間帯ごとの降水確率（対象の時間帯だけ。値なし・0〜100 の外は null）。同じ時間帯どうしを並べて見せるため。 */
export function popBands(s: Slot): { span: Span; v: number | null }[] {
  if (s.kind !== "VPFD51") return [];
  return popSlots(s)
    .filter((x) => x.q != null)
    .map((x) => {
      const n = numOf(x.q);
      return { span: x.span, v: n != null && n >= 0 && n <= 100 ? n : null };
    });
}

/**
 * 実績の気温の札。相手の予報の札（統計量と時間帯）に合わせて作る。
 *   - 0〜24時：日の表の統計値（粒度 continuous）。資料不足の印は質に写す。予報の行は実績にしない。
 *   - それ以外（9〜18時・0〜9時）：1 時間ごとの表の毎正時の値（粒度 hourly）。要る時刻（hoursOf）と 1 つずつ照らし、
 *     欠け・重なり・予報の行・値なしがあれば incomplete。1 つでも資料不足なら質は insufficient。
 */
export function observedTempFact(like: Pick<ValueFact, "stat" | "spans" | "day" | "station">, day: WeatherRow | null | undefined, hours: readonly WeatherRow[] | null | undefined): ValueFact {
  const max = like.stat === "temp.max";
  const base = { day: like.day, station: like.station, stat: like.stat, unit: "degC" as const, spans: like.spans };
  const whole = like.spans.length === 1 && like.spans[0][0] === DAY[0] && like.spans[0][1] === DAY[1];
  if (whole) {
    const origin: Origin = { from: "observed", table: "daily" };
    const field = max ? "max" : "min";
    const raw = day && day.type !== "forecast" ? day[field] : null;
    const n = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
    const quality: FactQuality = day?.quality?.[field] === "insufficient" ? "insufficient" : "normal";
    return { ...base, v: n, why: n == null ? "missing" : null, grain: "continuous", quality, origin };
  }
  const origin: Origin = { from: "observed", table: "hourly" };
  const want = like.spans.flatMap((s) => hoursOf({ from: s[0], to: s[1] }));
  const rows = (hours ?? []).filter((r) => want.includes(r.n));
  const once = want.every((h) => rows.filter((r) => r.n === h).length === 1);
  const temps = rows.map((r) => (r.type !== "forecast" && typeof r.temp === "number" && Number.isFinite(r.temp) ? r.temp : null));
  const quality: FactQuality = rows.some((r) => r.quality?.temp === "insufficient") ? "insufficient" : "normal";
  if (!want.length || !once || temps.some((t) => t == null)) return { ...base, v: null, why: "incomplete", grain: "hourly", quality, origin };
  const nums = temps as number[];
  const best = max ? highest(nums) : lowest(nums);
  return { ...base, v: best, why: null, grain: "hourly", quality, origin };
}

/** 2 つの札が同じ定義の値か（数が有るか・質は見ない。compare が見る）。 */
export function compatibility(a: ValueFact, b: ValueFact): { same: true; grain: "same" | "mixed" } | { same: false; reason: Extract<Comparison, { state: "incomparable" }>["reason"] } {
  if (a.day !== b.day || a.station !== b.station) return { same: false, reason: "different-target" };
  if (a.unit !== b.unit) return { same: false, reason: "different-unit" };
  if (a.stat !== b.stat) return { same: false, reason: "different-statistic" };
  const sa = normalSpans(a.spans);
  const sb = normalSpans(b.spans);
  if (!sa || !sb || !sa.length || sa.length !== sb.length || sa.some((s, i) => s[0] !== sb[i][0] || s[1] !== sb[i][1])) return { same: false, reason: "different-period" };
  return { same: true, grain: a.grain === b.grain ? "same" : "mixed" };
}

const UNKNOWN: Record<NoNumber, Extract<Comparison, { state: "unknown" }>["reason"]> = {
  absent: "missing", none: "missing", missing: "missing", failed: "missing", notIssued: "missing", incomplete: "missing", invalid: "invalid", cancelled: "cancelled",
};

/**
 * 比べの答え。delta = subject.v − baseline.v（表示の桁に気象庁の丸めでそろえてから引く）。
 * 順：数も時間帯も無ければ「分からない」→ 定義が違えば「比べられない」→ 数が無い・質が悪ければ「分からない」→ 粒度が違えば「参考だけ」→「比べられる」。
 */
export function compare(subject: ValueFact, baseline: ValueFact): Comparison {
  // 数も時間帯も無い札（取り消し・記録なしの発表など）は、定義を照らせない：先に「分からない」。
  for (const f of [subject, baseline]) if (f.v == null && !f.spans.length) return { state: "unknown", reason: UNKNOWN[f.why ?? "missing"] };
  const c = compatibility(subject, baseline);
  if (!c.same) return { state: "incomparable", reason: c.reason };
  for (const f of [subject, baseline]) if (f.v == null) return { state: "unknown", reason: UNKNOWN[f.why ?? "missing"] };
  if (subject.quality !== "normal" || baseline.quality !== "normal") return { state: "unknown", reason: "insufficient-quality" };
  if (c.grain === "mixed") return { state: "reference", reason: "sampled-extreme" };
  const d = DIGITS[subject.unit];
  const delta = roundJma(roundJma(subject.v!, d) - roundJma(baseline.v!, d), d);
  return { state: "comparable", delta, direction: delta > 0 ? "up" : delta < 0 ? "down" : "same" };
}

/** 相手の選び方。gap：間に、同じ種類の「発表あり」でない回があった（続いた変化とは言えない）。 */
export interface Selection {
  how: "previous-issue" | "previous-day";
  partner: Slot | null;
  gap: boolean;
  /** previous-day：相手の日がちょうど 1 日前か。previous-issue では null。 */
  adjacent: boolean | null;
}

const byTime = (a: Slot, b: Slot) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.kind === b.kind ? (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) : a.kind === "VPFW50" ? -1 : 1);

/** 同じ種類の 1 つ前の「発表あり」。入力の順には頼らない（発表時刻で並べる）。 */
export function previousIssue(all: readonly Slot[], s: Slot): Selection {
  const mine = all.filter((x) => x.kind === s.kind).sort(byTime);
  const before = mine.slice(0, mine.findIndex((x) => x.key === s.key)).reverse();
  const i = before.findIndex((x) => x.state === "ok" && x.values);
  return { how: "previous-issue", partner: i < 0 ? null : before[i], gap: i > 0, adjacent: null };
}

export interface DayCell {
  fact: ValueFact;
  /** この札の後に、同じ日の発表が続いたか：later＝その状態（ok なら項目が対象外になっただけ。failed・missing・cancelled なら「最新」とは言わない）。 */
  carried: { later: SlotState } | null;
}
export interface IssueDayGroup {
  /** 何日前の発表か。 */
  lead: number;
  /** その日の回（発表時刻の順。発表あり以外も含む）。 */
  slots: Slot[];
  /** その日のいちばん新しい「発表あり」。無ければ null（列は残す：記録が無い・取れなかった・届いていない）。 */
  last: Slot | null;
  cells: Record<ForecastField, DayCell | null>;
}

const FIELDS: readonly ForecastField[] = ["max", "min", "pop"];

/**
 * 出した日ごとのまとまり。いちばん古い日からいちばん新しい日まで、回の無い日も 1 つずつ作る（列を消さない）。
 * 項目ごとに、その日のうち数を持ついちばん新しい「発表あり」の札。後ろに回が続いていれば carried に、いちばん後ろの回の状態。
 */
export function issueDayGroups(all: readonly Slot[], at: { day: string; station: string }): IssueDayGroup[] {
  const sorted = [...all].sort(byTime);
  if (!sorted.length) return [];
  const leads = sorted.map((s) => s.lead);
  const far = highest(leads);
  const near = lowest(leads);
  const out: IssueDayGroup[] = [];
  for (let lead = far; lead >= near; lead--) {
    const slots = sorted.filter((s) => s.lead === lead);
    const oks = slots.filter((s) => s.state === "ok" && s.values);
    const cells = Object.fromEntries(
      FIELDS.map((f): [ForecastField, DayCell | null] => {
        const facts = oks.map((s) => forecastFact(s, f, at));
        const i = facts.findLastIndex((x) => x.v != null);
        if (i < 0) return [f, facts.length ? { fact: facts[facts.length - 1], carried: null } : null];
        const from = oks[i];
        const after = slots.slice(slots.indexOf(from) + 1);
        return [f, { fact: facts[i], carried: after.length ? { later: after[after.length - 1].state } : null }];
      }),
    ) as Record<ForecastField, DayCell | null>;
    out.push({ lead, slots, last: oks[oks.length - 1] ?? null, cells });
  }
  return out;
}

/** 前の日のまとまりを相手に選ぶ。値を持つ前のまとまりが 1 日前でなければ adjacent は false（印は付けない。値の比べは別に成り立つ）。 */
export function previousDay(groups: readonly IssueDayGroup[], i: number, field: ForecastField): { selection: Omit<Selection, "partner">; partner: DayCell | null } {
  const before = groups.slice(0, i).reverse();
  const j = before.findIndex((g) => g.cells[field]?.fact.v != null);
  if (j < 0) return { selection: { how: "previous-day", gap: before.length > 0, adjacent: null }, partner: null };
  return { selection: { how: "previous-day", gap: j > 0, adjacent: before[j].lead - groups[i].lead === 1 }, partner: before[j].cells[field] };
}

/**
 * 予報の気温と比べる実績（段階 3、2026-12-20 渡辺さん「B 幅ではさんで言う」）。
 *   - exact  ：連続の値どうし（週間の日の最高・最低 × 日の統計値）。そのまま比べられる。
 *   - bounded：府県の時間帯（9〜18時・0〜9時）。その時間帯の本当の最高は、毎正時の値の最高より低くならず、日の最高より高くならない
 *              （最低は逆：日の最低より低くならず、毎正時の値の最低より高くならない）。この幅 lo〜hi だけを言える。
 *              当たったかは、幅の両端が同じ答えになるときだけ言う（線は言葉の側 shared/insights/issue.ts hitOf）。
 *   - unknown：値が欠ける・資料不足・毎正時の値と日の値が食い違う（幅が逆になる）。
 * どちらの端も気象庁の値。新しい値は作らない。
 */
export type ActualRange =
  | { state: "exact"; v: number }
  | { state: "bounded"; lo: number; hi: number }
  | { state: "incomparable"; reason: Extract<Comparison, { state: "incomparable" }>["reason"] }
  | { state: "unknown"; reason: Extract<Comparison, { state: "unknown" }>["reason"] };

export function actualRange(forecast: ValueFact, day: WeatherRow | null | undefined, hours: readonly WeatherRow[] | null | undefined): ActualRange {
  if (forecast.stat !== "temp.max" && forecast.stat !== "temp.min") return { state: "incomparable", reason: "different-statistic" };
  if (!forecast.spans.length) return { state: "unknown", reason: UNKNOWN[forecast.why ?? "missing"] };
  const usable = (f: ValueFact): Extract<ActualRange, { state: "unknown" }> | null =>
    f.v == null ? { state: "unknown", reason: UNKNOWN[f.why ?? "missing"] } : f.quality !== "normal" ? { state: "unknown", reason: "insufficient-quality" } : null;
  const same = observedTempFact(forecast, day, hours);
  const c = compatibility(same, forecast);
  if (!c.same) return { state: "incomparable", reason: c.reason };
  const bad = usable(same);
  if (bad) return bad;
  const d = DIGITS.degC;
  if (c.grain === "same") return { state: "exact", v: roundJma(same.v!, d) };
  // 毎正時の値から数えた実績：日の統計値（連続の値）ではさむ。
  const whole = observedTempFact({ ...forecast, spans: [DAY] }, day, hours);
  const badWhole = usable(whole);
  if (badWhole) return badWhole;
  const [lo, hi] = forecast.stat === "temp.max" ? [same.v!, whole.v!] : [whole.v!, same.v!];
  if (lo > hi) return { state: "unknown", reason: "invalid" };
  return { state: "bounded", lo: roundJma(lo, d), hi: roundJma(hi, d) };
}
