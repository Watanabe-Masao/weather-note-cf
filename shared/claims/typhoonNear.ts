// 台風と観測地点の状態：気象庁の台風の電文から、暴風警戒域に入る予報か、いま強風域・暴風域の中かを決める。
// 文は持たない（shared/words/notices.ts）。今の時刻は呼ぶ側から受け取る。
import { type Stated, stated } from "../stated";
import { analysisLevel, type Announcement, warningHours } from "../typhoonMap";

const H = 3_600_000;

/** 日本時間の日と時。weekday は 0 が日曜。 */
export interface DayHour {
  month: number;
  day: number;
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  hour: number;
}
/** 台風の目安の状態：暴風警戒域に入る予報（いつから）／いま暴風域・強風域の中（いつの解析）。 */
export type TyphoonState = { kind: "warning"; from: DayHour } | { kind: "inside"; area: "storm" | "gale"; at: DayHour };

/** 決めたときの値。待っている間に保存しておく形で、本番の表 typhoon_notify_log の detail に入っている（形を変えると、待っている分を読めない）。 */
type Seen = { kind: "warning"; first: number; issuedAt: string } | { kind: "gale"; level: 1 | 2; at: string };
export interface TyphoonFound {
  /** 1 つの台風で 1 度だけ知らせるための種類。端末では、同じ種類の知らせを上書きする。 */
  kind: Seen["kind"];
  /** 保存する記録。typhoonFrom で戻す。 */
  record: string;
  state: Stated<TyphoonState>;
}

const dayHour = (t: number): DayHour => {
  const d = new Date(t + 9 * H);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() as DayHour["weekday"], hour: d.getUTCHours() };
};
const stateOf = (s: Seen): Stated<TyphoonState> =>
  stated<TyphoonState>(s.kind === "warning" ? { kind: "warning", from: dayHour(s.first) } : { kind: "inside", area: s.level === 2 ? "storm" : "gale", at: dayHour(Date.parse(s.at)) });
const found = (s: Seen): TyphoonFound => ({ kind: s.kind, record: JSON.stringify(s), state: stateOf(s) });

/** 保存した記録から戻す。読めない記録は落ちる（呼ぶ側が待ちのまま残す）。 */
export const typhoonFrom = (record: string): TyphoonFound => found(JSON.parse(record) as Seen);

/** What the latest announcement says for a station: the first hour ahead in its 暴風警戒域, and where it stands now. */
export function typhoonFound(a: Announcement, lat: number, lon: number, now: number): TyphoonFound[] {
  const out: TyphoonFound[] = [];
  const ahead = warningHours(a, lat, lon).filter((t) => t >= now - H);
  if (ahead.length) out.push(found({ kind: "warning", first: ahead[0], issuedAt: a.issuedAt }));
  const level = analysisLevel(a, lat, lon);
  const at = a.times.find((x) => x.hours === 0)?.validAt;
  if (level > 0 && at) out.push(found({ kind: "gale", level: level as 1 | 2, at }));
  return out;
}
