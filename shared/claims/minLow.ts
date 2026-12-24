// 今冬のいちばん低い最低気温との比べの状態（言葉は shared/words/minLow.ts、札に出す線は shared/weight/minLow.ts）。
// 主張（shared/claims/periodLow.ts periodLowDiffClaim）から、対象の日・期間が今冬か・見せる差の向きと大きさを決める。差は主張が持つ見せる差のままで、引き直さない。
import { addDays, daysBetween } from "../dates";
import { seasonSoFarFrame } from "../seasonCalendar";
import { type KeyedClaim, keyed } from "./keyText";
import type { Claim } from "./types";

export interface MinLowNow {
  /** 対象の日（1 日の最低でなければ null）。 */
  day: string | null;
  /** 期間が、対象の日を含む季節の初めの日から、対象の日の前の日までか。from は期間の初めの日、days は日数。 */
  since: { from: string; days: number; season: boolean } | null;
  /** 見せる差（対象の日 − 期間のいちばん低い値、両側を見せる桁に丸めてから引いた差）の向きと大きさ。無ければ null。 */
  gap: { way: "above" | "same" | "below"; by: number; digits: number } | null;
  /** 横線までの残りを、確かな数として図に書ける（記録より高く、差が下限ではない）。 */
  measured: boolean;
  /** 期間のいちばん低い値（見せる値）と、その日。 */
  record: { v: number; date: string } | null;
  /** 主張の状態の版。 */
  version: string;
}
/** 主張と鍵の文字と、言葉と図が読む状態。 */
export type MinLowInput = KeyedClaim & { readonly now: MinLowNow };

/**
 * 主張の状態の版（R7-03）：言葉を選んだときの主張の中身を、決まった欄と順の JSON にした物。
 * 同じ鍵でも、両側の値・種類、いちばん低い日と同じ値の日数、採否（予定・使った・不明・速報・使わなかった日）、
 * 期間の取得の時点、今日ここまでの時刻、速報の印、比べの答えのどれかが違えば別の文字列になる（R5-T21・R6-T10・R7-T09〜T14）。
 * 同じ主張を作り直せば同じ文字列（欄の順は下の並びで固定。excluded はここで日付・わけの順に並べ直す：R8-07）。
 * 入れていない物（R8-05・R8-06。主張は過去の時刻の再現を保証しない、仕様 第 3 版 末尾の R7-06）：
 *   どの日が速報か（limited は日数だけ）、対象の日と期間の日の取得の時刻と provider（期間は asOf だけ）、
 *   今日ここまでのいちばん低い値を観測した時刻（言葉で使わない）。excluded の why は自由な文なので、言い回しが変われば state も変わる。
 */
export function lowStateText(c: Claim): string {
  const l = c.conds.lowest;
  const m = c.marks;
  const state = {
    v: 1,
    target: { v: c.conds.pairA ?? null, kind: l?.kinds?.target ?? null },
    low: l ? { v: l.v, kind: l.kinds?.low ?? null, t: l.t, same: l.same } : null,
    diff: { kind: c.value.kind, v: c.value.v },
    adoption: l ? { expected: l.expected, used: l.used, unknownDays: l.unknownDays, limited: l.limited, excluded: (l.excluded ?? []).map((e) => [e.date, e.why]).sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : a[0] + a[1] > b[0] + b[1] ? 1 : 0)) } : null,
    asOf: l?.asOf ?? null,
    soFarUntil: m.soFar ? (m.soFarUntil ?? null) : null,
    provisional: m.provisional === true,
    checked: l?.checked ?? null,
  };
  return `state:${JSON.stringify(state)}`;
}

const wayOf = (d: number) => (d > 0 ? "above" : d < 0 ? "below" : "same");
/** 主張に、鍵の文字と状態を添える。組はここだけで作る。 */
export function minLowOf(claim: Claim): MinLowInput {
  const { key: k, conds, value } = claim;
  const day = k.span.from === k.span.to ? k.span.from : null;
  const shown = conds.lowest?.shown ?? null;
  const gap: MinLowNow["gap"] = shown && { way: wayOf(shown.d), by: Math.abs(shown.d), digits: shown.digits };
  return {
    ...keyed(claim),
    now: {
      day,
      since:
        k.side !== "diff"
          ? null
          : { from: k.against.from, days: daysBetween(k.against.from, k.against.to).length, season: k.against.from === seasonSoFarFrame(k.span.from).from && k.against.to === addDays(k.span.from, -1) },
      gap,
      measured: gap?.way === "above" && value.kind !== "lower",
      record: conds.lowest && typeof conds.pairB === "number" ? { v: conds.pairB, date: conds.lowest.t } : null,
      version: lowStateText(claim),
    },
  };
}
