// いつもと違う時間に出た日の札の中身（12/29 渡辺さん「2℃以上違う日だけ出す」）：昨日の最高が日中（9〜18時）の外、最低が朝（0〜9時）の外で出たか。
// 時間帯と、外か中かの決まりは tenMinutes.ts の edgeTimeOf のまま。どれだけ違えば札に出すかは重さの線（shared/weight/edgeTimeCard.ts）が決める。
// 決まり：
//   - 話すのは締まった昨日だけ。10 分ごとの気温が 1 つでも欠けていれば出さない（朝や日中のいちばんが、欠けた所にあったかもしれない）。
//   - 比べるのは、日の最高（最低）と、時間帯の中の 10 分ごとの気温のいちばん高い（低い）値。わけ（寒気が入った、など）は言わない。
//   - 日ごとの値（気象庁の表）と違うときは出さない（同じ日の値が、画面の中で 2 通りに見えないように）。
//   - 10 分ごとの気温に、日の最高より高い（最低より低い）値があるときも出さない（どちらかが誤り。差は大きさだけで出すので、気づかずに文になる）。
//   - 図の点は、10 分ごとの 144 個（upTo は 0 時から何分までか。時間帯の中のいちばんに part の印）と、そのあとに日の最高（最低）の 1 個（top）。
import { addDays } from "../dates";
import type { Day, PastDay, TenDay } from "../facts";
import type { PlotPoint } from "../plotted";
import { r1 } from "../wpe/ops/standing";
import { type EdgeItem, edgeHoursOf, edgeTimeOf, tenTimeOf } from "./tenMinutes";

/** 気温は 10 分でこれより大きくは動かないとみて、「00:00」が一日のどちらの端かを決める幅（℃）。 */
const NEAR = 0.5;
/**
 * 気象庁の記録は、一日の終わりに出た値の時刻も「00:00」と書く（2026-11-24 の最低 8.5℃ が、24 時の気温 8.6℃ で「00:00」）。
 * 気象庁の決まりで、24 時 00 分の値はその日だけに入り、次の日の 0 時 00 分とはしない（気象観測統計指針 2.2.2 日の統計）。日の最高・最低も 0:01 から数え直される（控えの 2026-11-14〜12-28 で、0:10 の記録にある時刻は 0:01〜0:10 だけ。締めの「00:00」は 3 回で、どれも 24 時の気温と合った）。
 * それでも、値の合わない記録を出さないように、24:00 の気温とは近く、0:10 の気温とは離れているときだけ「24:00」に直す。どちらとも決まらなければ「00:00」のまま（edgeTimeOf が断る）。
 */
const endOfDay = (at: string | null, v: number, temps: readonly number[]) => {
  const near = (t: number) => r1(Math.abs(t - v)) <= NEAR;
  return at === "00:00" && near(temps.at(-1)!) && !near(temps[0]!) ? "24:00" : at;
};

export interface EdgeTimeSay {
  item: EdgeItem;
  v: number;
  /** 出た時刻。 */
  hour: number;
  minute: number;
  /** ちょうどの時刻か（「1時」と言い、「1時0分」と言わない）。 */
  clock: "sharp" | "past";
  /** 時間帯（時）と、その中でいちばん高い（低い）値。 */
  from: number;
  to: number;
  inside: number;
  /** 日の値と、時間帯の中の値の差（℃、0 以上）。 */
  gap: number;
}
export interface EdgeTimeCard {
  say: EdgeTimeSay;
  points: PlotPoint[];
}

export function edgeTimeCardOf(today: Day, ten: readonly TenDay[], past: readonly PastDay[], item: EdgeItem): EdgeTimeCard | null {
  const date = addDays(today, -1);
  const day = ten.find((d) => d.date === date);
  const edge = day?.[item];
  if (!day || !edge) return null;
  const temps = day.temps.filter((v): v is number => v !== null);
  if (temps.length !== day.temps.length) return null;
  const daily = past.find((d) => d.date === date)?.[item];
  if (typeof daily === "number" && r1(daily) !== r1(edge.v)) return null;

  const beats = (a: number, b: number) => (item === "max" ? a > b : a < b);
  if (temps.some((t) => beats(t, edge.v))) return null;

  const rows = temps.map((temp, i) => ({ time: tenTimeOf(i), temp, rain: null, sun: null, direction: null }));
  const c = edgeTimeOf({ item, v: edge.v, minute: endOfDay(edge.at, edge.v, temps), rows });
  if (c.kind !== "ok" || !c.outside) return null;
  const { from, to } = edgeHoursOf(item);
  const list = temps.map((v, i) => ({ v, upTo: (i + 1) * 10 }));
  const inside = list.filter((p) => p.upTo >= from * 60 && p.upTo <= to * 60).reduce((a, b) => (beats(b.v, a.v) ? b : a));
  const [hour, minute] = c.at[0]!.split(":").map(Number) as [number, number];
  const point = { date, how: "observed" as const };
  return {
    say: { item, v: edge.v, hour, minute, clock: minute === 0 ? "sharp" : "past", from, to, inside: inside.v, gap: r1(Math.abs(edge.v - inside.v)) },
    points: [...list.map((p) => ({ ...point, ...p, ...(p === inside ? { mark: "part" as const } : {}) })), { ...point, v: edge.v, upTo: hour * 60 + minute, mark: "top" }],
  };
}
