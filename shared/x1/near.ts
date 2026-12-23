// X1：見ている日と前後の日（1 日・7 日）の比べを、両側の答えからまとめて作る（Project『X1_引き渡し_01_構想書第4.1版』3〜5 章）。
// 端末は店から作った答えを、Worker は送られてきた答え（shared/x1/wire.ts）を入れる。どちらも同じ問いと同じ確かめを通る（構想書 7 章）。
import { claimKeyText } from "../claims/period";
import { addDays } from "../dates";
import type { Claim } from "../claims/types";
import { x1DiffClaim } from "./claim";
import { type Compared, combine, type Diff, type DiffKind, flip, type Offset, type Question, question, roundDiff, shownDiff } from "./question";
import { directionOf } from "./claim";
import { roundJma } from "../numbers";
import type { MaxFlowPairs } from "./state";
import type { Got } from "./types";

/** 問いが片側に頼む値の種類：T＝1〜T 時の最高、D＝日の最高（観測）、F＝予報の最高（量は正本が決める）。 */
export type Ask = "T" | "D" | "F";
export const askOf = (q: Question): Ask => (q.how === "forecast" ? "F" : q.quantity.q === "upToT" ? "T" : "D");

/** 比べの材料：時計（T を決める）、読み取りの時点、日付と頼む種類ごとの答え。 */
export interface X1Input {
  station: string;
  now: number;
  readAt: number;
  /** 鍵は `${date}|${ask}`。 */
  sides: ReadonlyMap<string, Got>;
}
export const sideKey = (date: string, ask: Ask) => `${date}|${ask}`;

export const OFFSETS: readonly Offset[] = [-7, -1, 1, 7];

/** 見ている日の比べに要る、日付と頼む種類の組（端末が店から作る物、Worker が受け取ってよい物）。 */
export function sidesWanted(station: string, seen: string, today: string, now: number): { date: string; ask: Ask }[] {
  const out = new Map<string, { date: string; ask: Ask }>();
  for (const off of OFFSETS) {
    const q = question(station, seen, off, today, now);
    for (const date of [q.later, q.earlier]) out.set(sideKey(date, askOf(q)), { date, ask: askOf(q) });
  }
  return [...out.values()];
}

const MISSING: Got = { state: "none", why: "送られていない" };

/** 4 つの比べ（7 日前・1 日前・1 日後・7 日後の順）。 */
export function nearAll(x: X1Input, seen: string, today: string): Compared[] {
  return OFFSETS.map((off) => {
    const q = question(x.station, seen, off, today, x.now);
    const ask = askOf(q);
    return combine(q, x.sides.get(sideKey(q.later, ask)) ?? MISSING, x.sides.get(sideKey(q.earlier, ask)) ?? MISSING);
  });
}

/** 4 つの比べの主張。 */
export const nearClaims = (x: X1Input, seen: string, today: string): Claim[] => nearAll(x, seen, today).map(x1DiffClaim);

/** 主張を比べるための文字（鍵と値と向き）。送って戻した前と後で同じかを確かめる。 */
export const claimText = (c: Claim): string => `${claimKeyText(c.key)}#${c.value.kind}:${c.value.v ?? ""}:${c.value.why ?? ""}#${c.answer?.dir ?? ""}`;

/**
 * 1 つの比べを、見せる形に（1 日の画面の比べの行・ひと目の差の棒が同じものを使う。12/17 X1 PR 5c）。
 * vsSeen は「その日 − 見ている日」の見せる差（両側を見せる桁に丸めてから引く、N9）。向きが決まらないとき・差が無いときは null。
 */
export interface NearView {
  off: Offset;
  partner: string;
  /** 1〜T 時どうしの T（日の最高・予報どうしは null）。 */
  T: number | null;
  /** 予報どうしの比べ。 */
  fc: boolean;
  /** 相手の値（見せる桁に丸めた数と桁）。無ければ null。 */
  partnerValue: { v: number; digits: 0 | 1 } | null;
  /** 見ている日の側の値（見せる桁に丸めた数。下限なら lower）。ひと目の差の棒の真ん中の線の上に出す（12/18 渡辺さん 案A）。無ければ null。 */
  seenValue: { v: number; digits: 0 | 1; lower: boolean } | null;
  vsSeen: { d: number; kind: Exclude<DiffKind, "unknown"> } | null;
  /** 差が出せないわけ（まだ・無い・断る・向きが決まらない）。 */
  why: "wait" | "none" | "refused" | "range" | null;
}

export function nearView(c: Compared, off: Offset): NearView {
  const ahead = off > 0;
  const T = c.q.quantity.q === "upToT" ? c.q.quantity.T : null;
  const fc = c.q.how === "forecast";
  const pk = c.state === "ok" ? (ahead ? c.later : c.earlier).knowing : ((g) => (g.state === "ok" ? g.value.knowing : null))(ahead ? c.later : c.earlier);
  const partnerValue = pk ? { v: roundJma(pk.v, pk.digits), digits: pk.digits } : null;
  const sk = c.state === "ok" ? (ahead ? c.earlier : c.later).knowing : ((g) => (g.state === "ok" ? g.value.knowing : null))(ahead ? c.earlier : c.later);
  const seenValue = sk ? { v: roundJma(sk.v, sk.digits), digits: sk.digits, lower: sk.kind === "lower" } : null;
  const base = { off, partner: c.q.partner, T, fc, partnerValue, seenValue };
  if (c.state !== "ok") return { ...base, vsSeen: null, why: c.why.state };
  const shown: Diff = shownDiff(c.later, c.earlier);
  if (directionOf(shown) === "unknown") return { ...base, vsSeen: null, why: "range" };
  // later − earlier を「その日 − 見ている日」にそろえる：後ろ向き（相手が前の日）は裏返す、前向きはそのまま。
  const v = ahead ? shown : flip(shown);
  return { ...base, vsSeen: { d: roundDiff(v)!, kind: v.kind as Exclude<DiffKind, "unknown"> }, why: null };
}

/** 最高気温の流れ（昨日 → 今日 → 明日）の 3 つの比べ。seenToday・seenYday は、今日・昨日を見ている日とした材料。 */
export function maxPairsOf(seenToday: X1Input, seenYday: X1Input, today: string): MaxFlowPairs {
  const [prev, next] = [OFFSETS.indexOf(-1), OFFSETS.indexOf(1)];
  const near = nearAll(seenToday, today, today);
  return { past: nearAll(seenYday, addDays(today, -1), today)[prev]!, soFar: near[prev]!, ahead: near[next]! };
}
