// そらまめくん（介良局の実測）の値が長く止まっているときの状態（2026-12-25 渡辺さん「注意書き ⓘ としてはあり」「対応状況と復旧予定も
// 分かれば」、案1＝確かめた範囲で言う）。文は shared/words/soramameStop.ts。
// - 止まっているかは Worker が決める（shared/airSchedule.ts の soramameStopped）。値が戻れば無くなる。
// - 理由と復旧の予定は、提供元の発表を人が読んで確かめたものだけを NOTICES に足す（id を足すと、言葉も書かないと型が通らない）。

export type NoticeId = "kochiUpdate2027";
export interface SourceNotice {
  id: NoticeId;
  /** 発表された期間（日本時間の日。to は「ごろ」を含む）。 */
  from: string;
  to: string;
  /** 発表を読んで確かめた日。 */
  checked: string;
}
/** 提供元の発表（人が確かめて足す）。 */
export const NOTICES: readonly SourceNotice[] = [
  { id: "kochiUpdate2027", from: "2027-01-12", to: "2027-01-31", checked: "2026-12-25" },
];
/** 県のページで、県内の局がそろって欠測なのを人が確かめた時（"YYYY-MM-DD HH"）。stop は、どの止まりのことか（値のある最後の時）。 */
export const SEEN: readonly { stop: string; at: string }[] = [{ stop: "2026-12-23 09", at: "2026-12-25 09" }];

export interface AtHour {
  month: number;
  day: number;
  hour: number;
}
export interface MeasuredStop {
  /** 値のある最後の 1 時間の終わり＝ここから止まっている。 */
  since: AtHour;
  /** 発表との関係：reason＝その期間に始まった止まり／also＝前から止まっていて、いまはその期間でもある／next＝これから。 */
  notice: { id: NoticeId; as: "reason" | "also" | "next" } | null;
  /** 県内の局がそろって欠測なのを確かめた時。 */
  seen: AtHour | null;
}

const JST = 9 * 3_600_000;
const HOUR = 3_600_000;
/** "YYYY-MM-DD HH"（HH は 1〜24、その 1 時間の終わり）→ 時刻。 */
const endMs = (s: string): number => Date.parse(`${s.slice(0, 10)}T00:00:00+09:00`) + Number(s.slice(11)) * HOUR;
const jst = (ms: number): Date => new Date(ms + JST);
const atHour = (ms: number): AtHour => ({ month: jst(ms).getUTCMonth() + 1, day: jst(ms).getUTCDate(), hour: jst(ms).getUTCHours() });

/** 止まっていると決まった値（MeasuredResponse の stopped）について、いつからと、発表との関係。 */
export function measuredStopOf(newestOut: string, now: number): MeasuredStop {
  const since = endMs(newestOut);
  const today = jst(now).toISOString().slice(0, 10);
  const began = jst(since).toISOString().slice(0, 10);
  const n = NOTICES.find((x) => today <= x.to);
  const seen = SEEN.find((x) => x.stop === newestOut);
  return {
    since: atHour(since),
    notice: n ? { id: n.id, as: today < n.from ? "next" : began < n.from ? "also" : "reason" } : null,
    seen: seen ? atHour(endMs(seen.at)) : null,
  };
}
