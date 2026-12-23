// 台風と観測地点の状態：気象庁の台風の電文から、暴風警戒域に入る予報か、いま強風域・暴風域の中かを決める。
// 見つけたことを保存する記録（typhoonSeen）と、待っている知らせを今伝えるか・何を伝えるか（typhoonDue）は、どちらもここで決める。
// 文は持たない（shared/words/notices.ts）。今の時刻は呼ぶ側から受け取る。
import type { Clock, StationId, TyphoonWaiting } from "../facts";
import { type Kept, keep, type Stated, stated } from "../stated";
import stations from "../stations.json";
import { analysisLevel, type Announcement, warningHours } from "../typhoonMap";

const H = 3_600_000;
/** A gale entry still worth telling when the hours open (later, the person has lived through it). */
const GALE_FRESH_MS = 12 * H;

const PLACES = new Map((stations as { blockNo: string; lat: number[]; lon: number[] }[]).map((s) => [s.blockNo, { lat: s.lat[0]! + s.lat[1]! / 60, lon: s.lon[0]! + s.lon[1]! / 60 }]));

/** 日本時間の日と時。weekday は 0 が日曜。 */
export interface DayHour {
  month: number;
  day: number;
  weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  hour: number;
}
/** どの台風（「台風32号」の数。番号が読めなければ null で、知らせは失わない）が、どの地点に。 */
interface Where {
  number: number | null;
  station: StationId;
}
/** 台風の目安の状態：暴風警戒域に入る予報（いつから）／いま暴風域・強風域の中（いつの解析）。 */
export type TyphoonState = Where & ({ kind: "warning"; from: DayHour } | { kind: "inside"; area: "storm" | "gale"; at: DayHour });

/** 見つけたこと。待っている間に保存しておく形で、本番の表 typhoon_notify_found の detail に入っている（形を変えると、待っている分を読めない）。 */
type Seen = { kind: "warning"; first: number; issuedAt: string } | { kind: "gale"; level: 1 | 2; at: string };
type Gale = Extract<Seen, { kind: "gale" }>;
/** 保存する物。中は見ずに、表へそのまま入れる。 */
export interface TyphoonSeen {
  /** 1 つの台風で 1 度だけ知らせるための種類（表の kind）。 */
  kind: Kept;
  /** 見つけたことの記録（表の detail）。 */
  detail: Kept;
}

/** 台風の番号（2632 など、年の下 2 桁と号）の号。決めた形でなければ null。 */
const numberOf = (id: string): number | null => (/^\d{4}$/.test(id) && +id.slice(2) > 0 ? +id.slice(2) : null);
const dayHour = (t: number): DayHour => {
  const d = new Date(t + 9 * H);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay() as DayHour["weekday"], hour: d.getUTCHours() };
};

/** What an announcement says for a station: the first hour ahead in its 暴風警戒域, and where it stands now. */
function seenIn(a: Announcement, station: StationId, now: Clock): Seen[] {
  const p = PLACES.get(station);
  if (!p) return [];
  const out: Seen[] = [];
  const ahead = warningHours(a, p.lat, p.lon).filter((t) => t >= now - H);
  if (ahead.length) out.push({ kind: "warning", first: ahead[0]!, issuedAt: a.issuedAt });
  const level = analysisLevel(a, p.lat, p.lon);
  const at = a.times.find((x) => x.hours === 0)?.validAt;
  if (level > 0 && at && Number.isFinite(Date.parse(at))) out.push({ kind: "gale", level: level as 1 | 2, at });
  return out;
}

/** 保存した強風域の記録を読む。決めた形でなければ null。 */
function galeOf(detail: string): Gale | null {
  let s: Partial<Gale> | null;
  try {
    s = JSON.parse(detail) as Partial<Gale> | null;
  } catch {
    return null;
  }
  return s?.kind === "gale" && (s.level === 1 || s.level === 2) && typeof s.at === "string" && Number.isFinite(Date.parse(s.at)) ? { kind: "gale", level: s.level, at: s.at } : null;
}

/** いちばん新しい発表から見つけたこと（保存する）。 */
export const typhoonSeen = (a: Announcement, station: StationId, now: Clock): TyphoonSeen[] => seenIn(a, station, now).map((s) => ({ kind: keep(s.kind), detail: keep(JSON.stringify(s)) }));

/**
 * 待っている知らせで、今伝えること。伝えるのをやめる物は null。
 * 記録は 1 つの台風に 1 行で上書きされないので、読めない記録のときは、いちばん新しい発表から見つけ直す（正しい知らせを失わない）。
 * そこでも見つからなければ落ちる（呼ぶ側が待ちのまま残し、失敗として記録する）。
 * A warning is told as the latest announcement has it; one no longer forecast, or a stale gale entry, is dropped.
 */
export function typhoonDue(w: TyphoonWaiting, latest: Announcement | undefined, station: StationId, now: Clock): Stated<TyphoonState> | null {
  const where: Where = { number: numberOf(w.number), station };
  if (w.kind === "warning") {
    const s = latest && seenIn(latest, station, now).find((x) => x.kind === "warning");
    return s?.kind === "warning" ? stated<TyphoonState>({ ...where, kind: "warning", from: dayHour(s.first) }) : null;
  }
  const kept = galeOf(w.detail);
  const again = kept || !latest ? null : seenIn(latest, station, now).find((x): x is Gale => x.kind === "gale" && now - Date.parse(x.at) <= GALE_FRESH_MS);
  if (!again && now - w.found_at > GALE_FRESH_MS) return null;
  const s = kept ?? again;
  if (!s) throw new TypeError("台風の知らせの、読めない記録");
  return stated<TyphoonState>({ ...where, kind: "inside", area: s.level === 2 ? "storm" : "gale", at: dayHour(Date.parse(s.at)) });
}
