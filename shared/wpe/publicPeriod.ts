// 期間の集計の公開の入口（WPE M6 Phase 7、12/18 R4-10 で shared/wpe/public.ts から分けた。中身は変えていない）。
// 月・年のふり返り・週の札など、後から読む画面だけが呼ぶ。集計の演算の中身（registry.ts の OPS）はここから読むので、最初の JS に入らない。
// 入口の確かめ（gate.ts の checkUse）は public.ts と同じで、登録の台帳（opCards.ts）を読む。
import { ranksOf, statsOf } from "./ops/standing";
import { checkUse, dataUseOf, jstNow, type UseAnswer, type UseRequest } from "./gate";
import { meaningOf } from "./ledger";
import { allowedMissing, PERIOD_DAYS } from "./needed";
import { opName, run, usable } from "./op";
import { jst } from "./public";
import { meetsLine } from "./ops/agg";
import { dayDelta, type DayStep, dayStepsOf } from "./ops/dayDelta";
import { OPS } from "./registry";
import { type DayFacts, type DayRow, seriesOfDayRows } from "./series";
import type { Outcome, Series } from "./types";
import type { WeatherRow } from "../types";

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
): { answer: UseAnswer; result?: Outcome; facts?: DayFacts; adoption?: DayAdoption; states?: DayState[] } {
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
  const adoption = adoptionOf(result, series, facts, op);
  return { answer, result, facts, adoption, ...(op.id === "agg.count" ? { states: dayStatesOf(series, op, params as { value: number; below?: number }, result, facts) } : {}) };
}

/**
 * 日ごとの成立・不成立・不明（日数の意味 agg.count だけ。12/21 外部レビュー CNT-R02：数えと、同じ日の続いた日数・否定の文が、
 * 同じ採否から答えるため）。予定の日の順。true＝演算が使った値が線を満たす、false＝使った値が満たさない、null＝使えない日
 * （値が無い・資料不足・予報の行・確定前で使わない日など。why に日の事実のわけ）。true の日の数は演算の日数と同じ（違えば投げる）。
 */
export interface DayState {
  t: string;
  state: boolean | null;
  why?: string;
}
function dayStatesOf(series: Series, op: Parameters<typeof usable>[1], line: { value: number; below?: number }, o: Outcome, facts: DayFacts): DayState[] {
  const known = new Map(facts.excluded.map((x) => [x.date, x.why] as const));
  const ok = new Map(usable(series, op).points.map((p) => [p.t, meetsLine(p.v, { value: line.value, below: line.below ?? 0 })] as const));
  const states: DayState[] = series.points.map((p) => (ok.has(p.t) ? { t: p.t, state: ok.get(p.t)! } : { t: p.t, state: null, why: known.get(p.t) ?? ("none" in p.val ? excludedWhy(p.val.none) : "使えない値") }));
  const n = "finding" in o ? (o.finding.claim.n as number) : null;
  if (n != null && states.filter((x) => x.state === true).length !== n) throw new Error("日ごとの成立が日数と合わない");
  return states;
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
  /**
   * 数えた日（日数の意味 agg.count だけ、12/19 今月の雨の日の札 外部設計レビュー MR-05・5 章）：組にした日のうち、演算が線を満たすとして数えた日（台帳の線の向き：以上・未満。両側、日の順）。
   * 画面の図・読み上げが、同じ答えから「どの日を数えたか」を言う（画面で数え直さない）。件数は a・b と同じ。
   */
  counted?: { a: string[]; b: string[] };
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
  // 数えた日：演算と同じ使える点（usable）の上で、演算と同じ線（台帳の params、meetsLine）を満たす日。日数の意味だけ。
  const line = params as { value?: number; below?: number };
  const countedOf = (s: Series) => usable(masked(s), op).points.filter((p) => meetsLine(p.v, { value: line.value!, below: line.below ?? 0 })).map((p) => p.t);
  const countedAB = op.id === "agg.count" && typeof line.value === "number" ? { a: countedOf(sa), b: countedOf(sb) } : null;
  if (countedAB && (countedAB.a.length !== a || countedAB.b.length !== b)) throw new Error(`組でそろえた差：数えた日が日数と合わない（${meaning}）`);
  const counted = countedAB ? { counted: countedAB } : {};
  return { answer, result: { a, b, d: a - b, pairs, expected, used: { a: usedA, b: usedB, provisional }, ...counted } };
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


/** 前の日との差の 1 日（dayDeltaOf）：演算の日ごとの差に、確定前の日（その日か前の日）の印を足したもの。 */
export type DeltaStep = DayStep & { provisional?: true };

/**
 * 前の日との差の公開の入口（12/20 渡辺さん「今つくる」、契約は shared/wpe/ops/dayDelta.ts の頭）：台帳の意味（delta.max・delta.min・delta.temp）だけを受ける。
 * frame は差を見たい日の [from, to)。to の前の日が見ている日。前の日の値に from の前の日を使うので、days にはその日も入れる（無ければ最初の日は absent）。
 * 予報の日（取得の時点でまだ始まっていない日）は系列に入れず、その日を pending（予報）として steps に足す（入口は観測の系列だけを受ける）。
 *   見ている日が予報の日なら viewed は pending で、統計（result の claim）は取得の時点までの日だけの値。
 * 確定前の日（決まり 4、R4-05）は外さずに使い、provisional の印を付ける（その日か前の日が確定前なら）。
 * 入口（checkUse）を通してから走らせる。断ったら結果を返さない。
 */
export function dayDeltaOf(
  meaning: string,
  where: string,
  days: readonly AggDay[],
  frame: { from: string; to: string },
  req: Pick<UseRequest, "now"> = {},
): { answer: UseAnswer; result?: Outcome; steps?: DeltaStep[]; viewed?: DeltaStep; facts?: DayFacts } {
  const m = meaningOf(meaning);
  if (!m) return { answer: { ok: false, asset: meaning, refused: "unknown-meaning", why: `意味の台帳に無い：${meaning}` } };
  if (!m.op.startsWith(`${dayDelta.id}@`)) return { answer: { ok: false, asset: meaning, refused: "unknown-meaning", why: `前の日との差の意味ではない：${meaning}` } };
  const rows: DayRow[] = days.map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, ...(jst(d.fetchedAt) ? { fetchedAt: jst(d.fetchedAt)! } : {}) }));
  const base = { from: prevDay(frame.from), to: frame.to };
  // 取得の時点（実行の時刻と、使った日の取得の時刻のいちばん遅いもの、の早い方）より前に始まった日まで。その後の日は予報の日
  const first = seriesOfDayRows(m.var, rows, base, { where });
  const at = [req.now ?? jstNow(), first.series.asOf?.cutoff].filter((x): x is string => !!x).sort()[0].slice(0, 16);
  let end = base.to;
  while (end > base.from && `${prevDay(end)}T00:00` >= at) end = prevDay(end);
  const ahead: DeltaStep[] = [];
  for (let t = end; t < frame.to; t = nextDay(t)) if (t >= frame.from) ahead.push({ t, d: null, why: "pending", of: "this" });
  if (end <= frame.from) return { answer: { ok: false, asset: m.op, refused: "frame", why: "見たい日がどれも、取得の時点でまだ始まっていない" }, steps: ahead, viewed: ahead.at(-1) };
  const { series, facts } = end === base.to ? first : seriesOfDayRows(m.var, rows, { from: base.from, to: end }, { where });
  const answer = checkUse(m.op, { channel: "public", dataUse: dataUseOfDelta(series, req.now), claimUse: "fact", inputs: [series], params: {}, ...req });
  if (!answer.ok) return { answer };
  const result = run(dayDelta, series);
  const prov = new Set(facts.provisional);
  const steps: DeltaStep[] = [...dayStepsOf(series).map((x) => (prov.has(x.t) || prov.has(prevDay(x.t)) ? { ...x, provisional: true as const } : x)), ...ahead];
  return { answer, result, steps, viewed: steps.at(-1), facts };
}

/** 入力の用途（過去の観測か、今日の途中を含むか）：入口の判定（gate.ts dataUseOf）と同じ物を言う（違う用途を言って断られないように）。 */
function dataUseOfDelta(s: Series, now?: string): UseRequest["dataUse"] {
  const d = dataUseOf([s], undefined, now);
  return "use" in d ? d.use : "past-observed";
}
const nextDay = (t: string) => new Date(Date.parse(`${t}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const prevDay = (t: string) => new Date(Date.parse(`${t}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * 並べるの読み取り（src/lineupRead.ts）：とびとびに並べた日の値の統計値と、v の順位（v が無ければ null）。1 日に 1 つの値を数えるだけで、
 * 気象の判定はしない。どの日を入れるか（欠測・資料不足・測り方の変わり目・読み込み中）は、呼ぶ側が先に決める。
 */
export const placeAmong = (values: number[], v: number | null) => ({ stats: statsOf(values), ranks: v == null ? null : ranksOf(values, v) });
