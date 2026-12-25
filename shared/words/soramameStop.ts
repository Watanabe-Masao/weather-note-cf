// 言葉：そらまめくん（介良局の実測）が長く止まっているときの注意書き（2026-12-25 渡辺さん、案1）。状態は shared/claims/soramameStop.ts。
// 決まり：障害・保守とは、提供元の発表を確かめたときだけ言う。発表が無ければ「提供元で欠測」「まだ分かりません」まで。
import type { AtHour, MeasuredStop, NoticeId } from "../claims/soramameStop";
import { type Said, say } from "../said";

const NOTICE: Readonly<Record<NoticeId, { why: Said; from: Said; until: Said; link: Said }>> = {
  kochiUpdate2027: { why: say`県のシステム更新`, from: say`1/12`, until: say`1月末ごろ`, link: say`高知県の予告` },
};
const dayHour = ({ month, day, hour }: AtHour): Said => say`${month}/${day} ${hour}時`;

/** 閉じているときの 1 行。 */
export const stopHeadSaid = (s: MeasuredStop): Said => say`実測は、提供元の値が ${dayHour(s.since)}から止まっています`;
/** 赤い ⓘ のすぐ前に置く短い言葉（12/25 渡辺さん「対応待ち」）。 */
export const STOP_TAG: Said = say`対応待ち`;
/** ⓘ の中の行（上から）。 */
export function stopLinesSaid(s: MeasuredStop): Said[] {
  const n = s.notice && NOTICE[s.notice.id];
  const known = s.notice?.as === "reason" ? n : null;
  return [
    known ? say`理由：${known.why}` : say`理由：提供元で欠測（関連先の対応待ち）`,
    known ? say`復旧の予定：${known.until}` : say`復旧の予定：まだ分かりません`,
    ...(s.seen ? [say`高知県のページでも、県内の局がそろって欠測です（${dayHour(s.seen)}）。`] : []),
  ];
}
/** 発表の行と、そのリンクの名前。 */
export function stopNoticeSaid(s: MeasuredStop): { text: Said | null; link: Said } | null {
  if (!s.notice) return null;
  const { why, from, until, link } = NOTICE[s.notice.id];
  switch (s.notice.as) {
    case "reason":
      return { text: null, link };
    case "also":
      return { text: say`いまは、${why}で止まる期間でもあります（${until}まで）。`, link };
    case "next":
      return { text: say`このほか、${from} から${until}まで、${why}で止まる予定です。`, link };
  }
}
