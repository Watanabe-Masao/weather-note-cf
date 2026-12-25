// 端末の保存の点検（src/data/storageAudit.ts）の結果を、管理者ページで貼れる文にする。
import type { StorageAudit } from "../data/storageAudit";

/** 管理者ページで貼れる形の文（メインのスレッドに貼る）。 */
export function auditText(a: StorageAudit, today: string): string {
  return [
    `端末の保存の点検（読むだけ、${today}）：日 ${a.days} 件・時間 ${a.hours} 件`,
    `L1 取得元ごとの時刻なし：日 ${a.noOriginTimes.days}・時間 ${a.noOriginTimes.hours}`,
    `L2 元の文字の無い未公表の印：${a.markWithoutRaw} 行`,
    `L3 今の決まりでは確定でない「確定」：日 ${a.staleFixed.days}・時間 ${a.staleFixed.hours}`,
    `L4 食い違った予報の天気の組：${a.mixedSky} 行`,
    `L5 予報で埋まった天気の候補（見分けられない）：確定 ${a.lentSkyCandidates.fixed}・それ以外 ${a.lentSkyCandidates.variable} 時間`,
    `L6 期限切れの気象庁の予報：${a.expiredOfficial} 地点`,
  ].join("\n");
}
