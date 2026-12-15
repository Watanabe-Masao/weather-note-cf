// 解析の公開の入口（WPE M3a、12/7）：利用者に結果を出す経路は、ここだけを呼ぶ。資産ごとの関数を1つずつ置く（汎用の実行の仕組みは作らない）。
// どれも、入口（gate.ts の checkUse：用途は入力から・公開の承認・段・状態・依存・確かめた範囲・構成資産の値）を通してから走らせ、
// 断ったら結果を返さない（気象の答えにしない）。由来は本番の日々のデータとして付ける（traceable。再現の証拠は作らない）。
import { MS_H, strictMsOf } from "./grid";
import { checkUse, dataUseOf, type UseAnswer, type UseRequest } from "./gate";
import type { FetchState, Traced } from "./provenance";
import { RAIN_COOL, rainCoolComponentParams, type RainCoolResult, runRainCoolTraced } from "./rainCool";
import type { WeatherRow } from "../types";
import { meaningOf } from "./ledger";
import { OPS } from "./registry";
import { type DayFacts, type DayRow, type HourDay, seriesOfDayRows, seriesOfHours } from "./series";
import { opName, run, usable } from "./op";
import { allowedMissing, PERIOD_DAYS } from "./needed";
import type { Outcome } from "./types";
import { runTempFall, TEMP_FALL, tempFallDef, type TempFallResult } from "./tempFall";
import type { Series } from "./types";

export const RAIN_COOL_NAME = `${RAIN_COOL.id}@${RAIN_COOL.version}`;
export const TEMP_FALL_NAME = TEMP_FALL;

/**
 * 降水と気温の下がりの重なり（recipe.rainCool@1）を、公開の経路で走らせる。パラメータは登録の値だけ（画面からは変えない）。
 * rain：対象の期間の時別の降水量。temp：対象の期間の 2 時間前からの時別の気温（seriesOfHours で、実際の行から作ったもの）。
 */
export function rainCoolPublic(
  rain: Series,
  temp: Series,
  target: { from: string; to: string },
  req: Pick<UseRequest, "dataUse" | "claimUse" | "fetchedAt" | "now">,
  fetched: { rain?: FetchState[]; temp?: FetchState[] } = {},
): { answer: UseAnswer; traced?: Traced<RainCoolResult> } {
  const params = { rainAt: RAIN_COOL.params.rainAt.value, lag: RAIN_COOL.params.lag.value };
  const answer = checkUse(RAIN_COOL_NAME, { ...req, channel: "public", inputs: [rain, temp], params, componentParams: rainCoolComponentParams() });
  if (!answer.ok) return { answer };
  return { answer, traced: runRainCoolTraced(rain, temp, target, { kind: "production" }, {}, fetched) };
}

/** 1日の時別の値（画面の store の getHours）。fetchedAt は取得の時刻（ms）、fixed はその日の値が確定しているか。 */
export interface DayHours {
  rows: readonly WeatherRow[];
  fetchedAt?: number;
  fixed: boolean;
}

const nextDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const jst = (ms: number | undefined) => (typeof ms === "number" && Number.isFinite(ms) ? new Date(ms + 9 * 3_600_000).toISOString().slice(0, 16) : undefined);

/** その日の入力を確かめた結果（dayInputs）。断るときは why だけ。 */
type DayInputs =
  | { why: string }
  | { target: { from: string; to: string }; prevDate: string; days: HourDay[]; fetchedAt: string; opts: { where: string; fetchedAt: string; pending?: string[] } };

/**
 * その日（確定した過去の観測）と前の日の時別の値を、それぞれの日の事実で確かめる（M3a と M3b の共通。12/8 M3b 設計審査 M3b-D02）。
 * 前の日は、2時間の変化を求めるために借りる（前の日の 22時〜）。vars は確かめる変数（雨と気温・気温だけ）。
 * 取得の時刻（M3a 第1回実装審査 R02）：それぞれの日の値を、その日の取得の時刻で確かめる（取得より後の観測の点は断る）。
 *   両方がそろった時刻（遅い方）を、組み合わせの基準の時刻にする。早い方を共通にすると、前の日だけ先に取っていたとき正しい値まで断ってしまう。
 * 前の日が確定していなければ（R03）、前の日の値は使わず「まだ」にする（その値に頼る組は判定できない）。その日は確定していなければ断る。
 * 取得の時刻が分からない値は、取得の時点で有ったと確かめられないので、その日なら断り、前の日なら確定していないときと同じく使わない
 *   （画面の store は、取得した値には取得の時刻を付ける。付いていない値を、実行の時刻で確かめたことにしない）。
 * 観測でも取得の時刻での確かめは要る（区間ごとの asOf の契約に広げないだけ）。
 */
function dayInputs(where: string, date: string, hours: { prev: DayHours; day: DayHours }, vars: readonly string[], req: Pick<UseRequest, "now">): DayInputs {
  const prevDate = nextDay(date, -1);
  const target = { from: `${date}T00:00`, to: `${nextDay(date, 1)}T00:00` };
  if (!hours.day.fixed) return { why: `${date} の値が確定していない` };
  // 取得の時刻が分からない値は、取得の時点で有ったと確かめられない（第1回実装審査の対応確認 2 章）：その日なら断る、前の日なら使わない（判定できない）
  const dayAt = jst(hours.day.fetchedAt);
  if (!dayAt) return { why: `${date} の値の取得の時刻が分からない` };
  const prevAt = hours.prev.fixed ? jst(hours.prev.fetchedAt) : undefined;
  // それぞれの日を、その日の取得の時刻で確かめる
  const parts: { label: string; days: HourDay[]; frame: { from: string; to: string }; fetchedAt: string }[] = [{ label: date, days: [{ date, rows: hours.day.rows }], frame: target, fetchedAt: dayAt }];
  if (prevAt) parts.push({ label: prevDate, days: [{ date: prevDate, rows: hours.prev.rows }], frame: { from: `${prevDate}T22:00`, to: target.from }, fetchedAt: prevAt });
  for (const p of parts)
    for (const v of vars) {
      const s = seriesOfHours(v, p.days, p.frame, { where, fetchedAt: p.fetchedAt });
      const u = req.now ? dataUseOf([s], undefined, req.now) : dataUseOf([s]);
      if (!("use" in u) || u.use !== "past-observed") return { why: `${p.label} の値：${"why" in u ? u.why : `用途が ${u.use}`}` };
    }
  // 両方がそろった時刻（遅い方）を、組み合わせの基準にする
  const fetchedAt = parts.map((p) => p.fetchedAt).sort().at(-1)!;
  const days: HourDay[] = [
    { date: prevDate, rows: hours.prev.rows },
    { date, rows: hours.day.rows },
  ];
  return { target, prevDate, days, fetchedAt, opts: { where, fetchedAt, ...(prevAt ? {} : { pending: [prevDate] }) } };
}

/**
 * その日（確定した過去の観測）の、降水と気温の下がりの重なり。画面は時別の行を渡すだけで、系列は実際の行から作る（seriesOfHours）。
 * その日と前の日の確かめは dayInputs（M3b と共通）。
 */
export function rainCoolOfDay(
  where: string,
  date: string,
  hours: { prev: DayHours; day: DayHours },
  req: Pick<UseRequest, "now"> = {},
): { answer: UseAnswer; traced?: Traced<RainCoolResult>; fetchedAt?: string } {
  const d = dayInputs(where, date, hours, ["hour.rain", "hour.temp"], req);
  if ("why" in d) return { answer: { ok: false, asset: RAIN_COOL_NAME, refused: "data-use", why: d.why } };
  const rain = seriesOfHours("hour.rain", d.days, d.target, d.opts);
  const temp = seriesOfHours("hour.temp", d.days, { from: `${d.prevDate}T22:00`, to: d.target.to }, d.opts);
  return { ...rainCoolPublic(rain, temp, d.target, { dataUse: "past-observed", claimUse: "fact", fetchedAt: d.fetchedAt, ...req }), fetchedAt: d.fetchedAt };
}

/**
 * 気温の下がり（temp.fallSharp@2、研究済みの型）を、公開の経路で、その日に終わる組すべてで求める（WPE M3b、12/8 設計審査）。
 * temp：対象の期間の 2 時間前から終わりまでの時別の気温（seriesOfHours で、実際の行から作ったもの）。
 * 入口で、実際に使う幅と閾値を定義から読み、研究で選んだ値と照らす（M3b-P01）。材料の temp.change@2 は未公開のまま、構成資産としてだけ使う。
 */
export function tempFallPublic(
  temp: Series,
  target: { from: string; to: string },
  req: Pick<UseRequest, "dataUse" | "claimUse" | "fetchedAt" | "now">,
): { answer: UseAnswer; result?: TempFallResult } {
  // 系列が対象の期間（と、その前の幅の分）を覆わなければ走らせない（M3b-P03：少ない候補だけで「該当しない」にしない）
  const { win } = tempFallDef();
  const covers = !!temp.frame && strictMsOf(temp.frame.from) <= strictMsOf(target.from) - win * MS_H && strictMsOf(temp.frame.to) >= strictMsOf(target.to);
  if (!covers) return { answer: { ok: false, asset: TEMP_FALL_NAME, refused: "frame", why: `気温の期間（${temp.frame?.from ?? "?"}〜${temp.frame?.to ?? "?"}）が、対象の期間（${target.from}〜${target.to}）と前の ${win} 時間を覆っていない` } };
  const answer = checkUse(TEMP_FALL_NAME, { ...req, channel: "public", inputs: [temp], params: tempFallDef() });
  if (!answer.ok) return { answer };
  return { answer, result: runTempFall(temp, target) };
}

/**
 * その日（確定した過去の観測）の気温の下がり（1日の画面の気温グラフ、M3b）。その日と前の日の確かめは dayInputs（M3a と共通）。
 * 前の日は、2時間の変化を求めるために借りる（前の日の 22時〜）。前の日が確定していなければ、その値に頼る組は判定できない。
 */
export function tempFallOfDay(
  where: string,
  date: string,
  hours: { prev: DayHours; day: DayHours },
  req: Pick<UseRequest, "now"> = {},
): { answer: UseAnswer; result?: TempFallResult; fetchedAt?: string } {
  const d = dayInputs(where, date, hours, ["hour.temp"], req);
  if ("why" in d) return { answer: { ok: false, asset: TEMP_FALL_NAME, refused: "data-use", why: d.why } };
  const temp = seriesOfHours("hour.temp", d.days, { from: `${d.prevDate}T22:00`, to: d.target.to }, d.opts);
  return { ...tempFallPublic(temp, d.target, { dataUse: "past-observed", claimUse: "fact", fetchedAt: d.fetchedAt, ...req }), fetchedAt: d.fetchedAt };
}

/** 期間の集計に渡す 1 日（画面の store の getDay）。fetchedAt は取得の時刻（ms）、fixed はその日の値が確定しているか。 */
export interface AggDay {
  date: string;
  row: WeatherRow | null | undefined;
  fixed: boolean;
  fetchedAt?: number;
}

/**
 * 演算が決めた採否（12/15 意味の鍵の再審査 2 回目 K3-01、渡辺さんの方針「演算が答えと根拠を一緒に返す」）。
 * used：演算が実際に使った点の日（Finding.evidence。結果が足りないときは同じ決まり usable が残した点）と、その日の確定か。
 * excluded：使わなかった日とわけ。系列が外した日（行が無い・予報の行・取得の時刻…）と、演算が外した日（資料不足・品質の外…）の両方。
 * 系列の DayFacts は、品質を見る前の分け方なので、資料不足で合計から外した日も「確定・確定前」に入る。使った日と確定前の印は、こちらから作る。
 */
export interface DayAdoption {
  used: { date: string; fixed: boolean }[];
  excluded: { date: string; why: string }[];
}
/** 演算が外したわけの印（op.ts usable）を、日の事実のわけの言葉にする。 */
const EXCLUDED_WHY: Record<string, string> = { insufficient: "資料不足", doubtful: "疑問値", absent: "その項目の値が無い", pending: "まだ", undetermined: "判定できない" };
const excludedWhy = (why: string) => EXCLUDED_WHY[why] ?? (why.startsWith("quality:") ? `品質（${why.slice(8)}）` : why.startsWith("bound:") ? `打ち切り（${why.slice(6)}）` : why);
function adoptionOf(o: Outcome, series: Series, facts: DayFacts, op: Parameters<typeof usable>[1]): DayAdoption {
  const usedT = "finding" in o ? o.finding.evidence.map((e) => e.t) : usable(series, op).points.map((p) => p.t);
  const opExcluded = "finding" in o ? o.finding.excluded : o.excluded;
  const fixed = new Set(facts.fixed);
  const known = new Map(facts.excluded.map((x) => [x.date, x.why] as const));
  const excluded = opExcluded.map((x) => ({ date: x.t, why: known.get(x.t) ?? excludedWhy(x.why) }));
  return { used: [...new Set(usedT)].sort().map((date) => ({ date, fixed: fixed.has(date) })), excluded: excluded.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)) };
}

/**
 * 期間の集計の公開の入口（WPE M6 Phase 7 P0c、集計の契約 設計 第3版 3 章・設計審査 M6-P7D-08）：意味の台帳の名前（shared/wpe/ledger.ts）だけを受け、
 * 台帳に無い名前は断る（変数と集め方を自由に受けない）。データは呼ぶ側が日の行・確定・取得の時刻を渡し、系列は実際の行から作る（seriesOfDayRows）。
 * 期間 frame は [from, to)（日付）。月の画面は「終わった日まで」を渡す（集計の契約 Q6）。予報の行は使わない。
 * 入口（checkUse）を通してから走らせる。断ったら結果を返さない。facts は日の種類ごとの日（確定・確定前・使わなかった日とわけ）。
 */
export function aggregateOf(
  meaning: string,
  where: string,
  days: readonly AggDay[],
  frame: { from: string; to: string },
  req: Pick<UseRequest, "now"> = {},
): { answer: UseAnswer; result?: Outcome; facts?: DayFacts; adoption?: DayAdoption } {
  const m = meaningOf(meaning);
  if (!m) return { answer: { ok: false, asset: meaning, refused: "unknown-meaning", why: `意味の台帳に無い：${meaning}` } };
  const op = OPS.find((o) => opName(o) === m.op);
  if (!op) throw new Error(`台帳の演算が登録に無い：${m.op}`);
  const rows: DayRow[] = days.map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, ...(jst(d.fetchedAt) ? { fetchedAt: jst(d.fetchedAt)! } : {}) }));
  // 予定の日は渡された日（選んだ日々の間の日を欠けと数えない：P5c-1 の直し）。
  const { series, facts } = seriesOfDayRows(m.var, rows, frame, { where, dates: days.map((d) => d.date) });
  const params = { ...Object.fromEntries(Object.entries(op.params).map(([k, p]) => [k, (p as { value: number }).value])), ...(m.params ?? {}) };
  const answer = checkUse(m.op, { channel: "public", dataUse: "past-observed", claimUse: "fact", inputs: [series], params, ...req });
  if (!answer.ok) return { answer };
  const result = run(op, series, (m.params ?? {}) as never);
  return { answer, result, facts, adoption: adoptionOf(result, series, facts, op) };
}


/**
 * 組でそろえた差の線（集計の契約 Q8）：欠けた組は予定の組の 10% まで（切り捨て）、下限 2 組。期間の平均の線（PERIOD_DAYS、Q7）と同じ数なので、
 * 同じ定数を使う（needed.ts に新しい定数を足すと、それを読む演算すべての指紋が動くため。数を分けたくなったら、そのときに足す）。
 */
const PAIR_DAYS = PERIOD_DAYS;

/** 組でそろえた差の答え（pairDiffOf）。a・b は組だけで数えた両側の値（平均・合計・日数）、d は a − b。pairs は組の数、expected は予定の組の数。 */
export interface PairDiff {
  a: number;
  b: number;
  d: number;
  pairs: number;
  expected: number;
  /**
   * 使った組（12/14 意味の鍵の独立審査 MK-02）：組にした A の日（日の順）。件数が同じでも、どの組を使ったかで別の答えになる。
   * B の日は比べ方の計画から決まる（shared/claims/plan.ts）。provisional は使った組の日のうち、確定前の日（両側）。
   */
  used: { a: string[]; b: string[]; provisional: string[] };
  /**
   * 相手の無い日（暦の決まり、12/10 渡辺さん 決定 a・設計審査 L-03）：片側にしかない日（2/29）。値があれば a・b に入っている（used）。
   * 組だけの値（matched）は、2/29 を除くと言葉が変わるかの確かめ（内訳）に使う。無ければ組だけの差。
   */
  only?: {
    /**
     * 相手の無い日：使ったか、使ったなら演算が使った値（v。画面の内訳は店を読み直さず、これを言う。実装計画 1d）。
     * 使わなかったなら、そのわけ（why：値はあるが資料不足 insufficient／値が無い absent。注記が「値が無く」と取り違えない。再審査 3 回目 K4-05）。
     */
    a: { date: string; used: boolean; v?: number; why?: "insufficient" | "absent" }[];
    b: { date: string; used: boolean; v?: number; why?: "insufficient" | "absent" }[];
    matched: { a: number; b: number };
    /** 相手の無い日のうち、値を足した確定前の日（暦の差だけの印。共通の日の差には付けない。12/15 意味の鍵の再審査 K2-05・R07）。 */
    provisional: string[];
  };
}

/** 組が足りないときの答え：実際の組の数・予定の組の数と、判明した採用の組（両側の日）。 */
export interface PairShort {
  pairs: number;
  expected: number;
  used: { a: string[]; b: string[] };
}

/**
 * 組でそろえた差の公開の入口（WPE M6 Phase 7 P5c-2、集計の契約 Q8・2-5 の 1）：見ている日々と比べる日々を、並びの順で 1 日ずつ組にし
 * （月の画面なら前年同曜日）、両側に使える値のある組だけで、台帳の意味（平均・合計・日数）を両側に数えて差を返す。
 * 使える値かは演算と同じ決まり（op.ts の usable：欠測・資料不足・品質の外を外す）。片側だけ使える日は、両側とも外す（none: "undetermined"）。
 * 欠けた組が予定の組の 10%（切り捨て）を超えるか、組が 2 つに満たなければ、差は返さない（short）。
 * 新しい演算は足さない：組をそろえるのは入口の仕事で、数えるのは台帳の意味の演算（agg.mean・agg.sum・agg.count）のまま
 * （同じ組の上での平均の差＝差の平均、合計・日数の差も同じ）。設計 2-7 の agg.pairDiff@1 の代わり（P5c-2 の PR に書く）。
 */
export function pairDiffOf(
  meaning: string,
  where: string,
  days: { a: readonly AggDay[]; b: readonly AggDay[] },
  frames: { a: { from: string; to: string }; b: { from: string; to: string } },
  req: Pick<UseRequest, "now"> = {},
): { answer: UseAnswer; result?: PairDiff | { short: PairShort } } {
  const m = meaningOf(meaning);
  if (!m) return { answer: { ok: false, asset: meaning, refused: "unknown-meaning", why: `意味の台帳に無い：${meaning}` } };
  const op = OPS.find((o) => opName(o) === m.op);
  if (!op) throw new Error(`台帳の演算が登録に無い：${m.op}`);
  if (days.a.length !== days.b.length) throw new Error(`組でそろえた差：日の数が違う（${days.a.length} と ${days.b.length}）`);
  // 組は位置で対応する。系列はそれぞれ日の順に並べ直すので、A の日の順に組ごと並べたとき B も日の順でないと（対応が単調でないと）、
  // 渡した組と別の組を数える（12/14 意味の鍵の独立審査 MK-05）。今は断る。同じ日が 2 つあるのも断る。
  const order = days.a.map((_, i) => i).sort((i, j) => (days.a[i]!.date < days.a[j]!.date ? -1 : 1));
  if (order.slice(1).some((i, n) => !(days.a[i]!.date > days.a[order[n]!]!.date && days.b[i]!.date > days.b[order[n]!]!.date))) throw new Error("組でそろえた差：組の対応が日の順でない、または同じ日が 2 つある");
  const rows = (ds: readonly AggDay[]): DayRow[] => ds.map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, ...(jst(d.fetchedAt) ? { fetchedAt: jst(d.fetchedAt)! } : {}) }));
  const xa = seriesOfDayRows(m.var, rows(days.a), frames.a, { where, dates: days.a.map((d) => d.date) });
  const xb = seriesOfDayRows(m.var, rows(days.b), frames.b, { where, dates: days.b.map((d) => d.date) });
  const [sa, sb] = [xa.series, xb.series];
  if (sa.points.length !== sb.points.length) throw new Error(`組でそろえた差：期間の日の数が違う（${sa.points.length} と ${sb.points.length}）`);
  const params = { ...Object.fromEntries(Object.entries(op.params).map(([k, p]) => [k, (p as { value: number }).value])), ...(m.params ?? {}) };
  // 両側を別々に確かめる（P5c-2 の直し、12/9）：1 回で 2 つを渡すと、取得の時刻のいちばん早いもの（前年の側を取った時刻）が
  // 今の側の日にも当てられ、今の側の日を「取得より後」として断っていた（前年の月は、今の月より前に取っていることが多い）。
  const ask = (s: Series) => checkUse(m.op, { channel: "public", dataUse: "past-observed", claimUse: "fact", inputs: [s], params, ...req });
  const answer = ask(sa);
  if (!answer.ok) return { answer };
  const answerB = ask(sb);
  if (!answerB.ok) return { answer: answerB };
  const okA = new Set(usable(sa, op).points.map((p) => p.t));
  const okB = new Set(usable(sb, op).points.map((p) => p.t));
  const paired = sa.points.map((p, i) => okA.has(p.t) && okB.has(sb.points[i].t));
  const pairs = paired.filter(Boolean).length;
  const expected = sa.points.length;
  // 組が足りないときも、判明した採用の組を残す（12/15 再審査 2 回目 MK-08・実装計画 R08）。
  if (expected - pairs > allowedMissing(expected, PAIR_DAYS.maxMissingShare) || pairs < PAIR_DAYS.minDays)
    return { answer, result: { short: { pairs, expected, used: { a: sa.points.filter((_, i) => paired[i]).map((p) => p.t), b: sb.points.filter((_, i) => paired[i]).map((p) => p.t) } } } };
  // 片側だけの日は「判定できない」として外す（組にできない。types.ts に新しい理由を足すと、それを読む演算すべての指紋が動くので、既にある理由を使う）。
  const masked = (s: Series): Series => ({ ...s, points: s.points.map((p, i) => (paired[i] ? p : { t: p.t, val: { none: "undetermined" as const } })) });
  const valueOf = (s: Series): number => {
    const o = run(op, masked(s), (m.params ?? {}) as never);
    if (!("finding" in o)) throw new Error(`組でそろえた差：${meaning} が数えられない（組は ${pairs}）`);
    const c = o.finding.claim;
    return (typeof c.v === "number" ? c.v : c.n) as number;
  };
  const a = valueOf(sa);
  const b = valueOf(sb);
  // 確定前の日は側ごとに照らす（12/15 再審査 3 回目 K4-06）：前は両側の確定前の日を 1 つの集まりにしたので、日付が重なる比べ
  // （A＝11/2〜11、B＝11/1〜10）で、B だけ確定前の 11/3 が、A の確定の 11/3 を「確定前」にした。同じ日付が両側で確定前なら 1 つ。
  const provA = new Set(xa.facts.provisional);
  const provB = new Set(xb.facts.provisional);
  const usedA = sa.points.filter((_, i) => paired[i]).map((p) => p.t);
  const usedB = sb.points.filter((_, i) => paired[i]).map((p) => p.t);
  const provisional = [...new Set([...usedA.filter((t) => provA.has(t)), ...usedB.filter((t) => provB.has(t))])].sort();
  return { answer, result: { a, b, d: a - b, pairs, expected, used: { a: usedA, b: usedB, provisional } } };
}

/**
 * 組でそろえた差に、相手の無い日を足す入口（暦の決まり、12/10 渡辺さん「記録は暦で」決定 a、設計審査 L-03）。
 * 組の部分は pairDiffOf と同じ（同じ確かめ・同じ 10% の線。線は組の数で見る）。組が足りなければ（short）、相手の無い日も足さない。
 * 相手の無い日（2/29）は欠けではない：使える値があれば、その側に足して、台帳の意味の演算で数え直す（平均は日数で割り直す）。
 * 使える値が無ければ（欠測・資料不足）入れず、used: false と返す（注で「値が無く、入れていません」と言うため）。
 */
export function pairDiffWithOnlyOf(
  meaning: string,
  where: string,
  days: { a: readonly AggDay[]; b: readonly AggDay[] },
  only: { a: readonly AggDay[]; b: readonly AggDay[] },
  req: Pick<UseRequest, "now"> = {},
): { answer: UseAnswer; result?: PairDiff | { short: PairShort } } {
  const frameOf = (ds: readonly AggDay[]) => {
    const s = ds.map((d) => d.date).sort();
    const next = new Date(`${s[s.length - 1]}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    return { from: s[0], to: next.toISOString().slice(0, 10) };
  };
  const base = pairDiffOf(meaning, where, days, { a: frameOf(days.a), b: frameOf(days.b) }, req);
  if (!base.result || !("d" in base.result) || (!only.a.length && !only.b.length)) return base;
  const m = meaningOf(meaning)!;
  const op = OPS.find((o) => opName(o) === m.op)!;
  const rows = (ds: readonly AggDay[]): DayRow[] => ds.map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, ...(jst(d.fetchedAt) ? { fetchedAt: jst(d.fetchedAt)! } : {}) }));
  const ser = (ds: readonly AggDay[]) => seriesOfDayRows(m.var, rows(ds), frameOf(ds), { where, dates: ds.map((d) => d.date) });
  // 組の部分の、使える組：pairDiffOf が採用した組（同じ印）をそのまま使う。ここで並べ直した系列の位置から元の日を引き直さない
  // （前は整列のあとの位置で元の日を引いたので、組ごと逆順に渡すと暦の差だけ変わった。12/15 意味の鍵の再審査 K2-07・R09）。
  const used = base.result.used;
  if (!used) throw new Error(`相手の無い日を足した差：${meaning} の使った組が無い`);
  // 使った組は側ごとに持つ（12/15 再審査 2 回目 K3-03・実装計画 R07：前は両側の日を 1 つの集まりにしたので、日付が重なる入力で、
  // 片側で外した日が他方で使った日と一致し、暦の差だけ数え直した。A の側は A の使った日、B の側は B の使った日だけ）。
  const side = (ds: readonly AggDay[], extra: readonly AggDay[], pairedDays: readonly string[]) => {
    const paired = new Set(pairedDays);
    const all = [...ds, ...extra].sort((x, y) => (x.date < y.date ? -1 : 1));
    const { series: s, facts } = ser(all);
    const provisional = new Set(facts.provisional);
    const ok = new Set(usable(s, op).points.map((p) => p.t));
    const extraSet = new Set(extra.map((d) => d.date));
    const used: { date: string; used: boolean; v?: number; why?: "insufficient" | "absent" }[] = [];
    const prov: string[] = [];
    const masked: Series = {
      ...s,
      points: s.points.map((p, i) => {
        const date = all[i].date;
        if (extraSet.has(date)) {
          used.push({ date, used: ok.has(p.t), ...(ok.has(p.t) && "v" in p.val ? { v: p.val.v } : { why: "v" in p.val && p.val.q === "insufficient" ? "insufficient" : "absent" }) });
          if (ok.has(p.t) && provisional.has(date)) prov.push(date);
          return ok.has(p.t) ? p : { t: p.t, val: { none: "undetermined" as const } };
        }
        return paired.has(date) ? p : { t: p.t, val: { none: "undetermined" as const } };
      }),
    };
    const o = run(op, masked, (m.params ?? {}) as never);
    if (!("finding" in o)) throw new Error(`相手の無い日を足した差：${meaning} が数えられない`);
    const c = o.finding.claim;
    return { v: (typeof c.v === "number" ? c.v : c.n) as number, used, prov };
  };
  const A = side(days.a, only.a, used.a);
  const B = side(days.b, only.b, used.b);
  const r = base.result;
  return { answer: base.answer, result: { a: A.v, b: B.v, d: A.v - B.v, pairs: r.pairs, expected: r.expected, used: r.used, only: { provisional: [...A.prov, ...B.prov].sort(), a: A.used, b: B.used, matched: { a: r.a, b: r.b } } } };
}

