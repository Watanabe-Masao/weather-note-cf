// 主張：10 分ごとの観測の表から、いつ始まり、いつ終わり、何回あったか（12/28 渡辺さんの札「この順で全部進める」の 1 番目。記事から出た型の候補）。
// 毎日の記事の材料が使う。edgeTimeOf だけは、今日のページの札（edgeTimeCard.ts）も使う。
//   rainMarksOf ：雨の記録の続き。0.5mm に届かない雨（表の 0.0）も数える。
//   sunMarksOf  ：日が差した時間の続きと、10 分に足りなかった所。
//   windRunsOf  ：風向（北寄り・東寄り・南寄り・西寄り）の、1 時間以上の続き。
//   edgeTimeOf  ：日の最高・最低が、気象庁の予報の時間帯（最高 9〜18 時・最低 0〜9 時）の外で出たか。
// 決まり（何が壊れるか、から）：
//   - 表の 1 行は、その時刻までの 10 分の値。続きの from はいちばん初めの 10 分の始まり、to は終わりの 10 分の終わりで書く（表の時刻は終わりの方）。
//   - 雨の「--」は降っていない、「0.0」は降ったが 0.5mm に届かない。同じ 0 として混ぜない。
//   - 欠けた 10 分は「分からない」に数え、続きはそこで切る。雨なし・日照 0・静穏にしない。
//   - 風の続きは、向きの組が 1 回でも外れたら切る。1 時間に届かない続きは出さず、回数だけを言う。
//   - 時間帯の外で出たわけ（寒気が入った、など）は言わない。
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import { windDirOfWord, type WindDirId } from "../ids/windDir";
import { type BandSet, JMA_MAX, JMA_MIN } from "../timeBands";

const ROWS = 144;
/** 10 分ごとの表の 1 行。time はその 10 分の終わり（"00:10"〜"24:00"）。 */
export interface TenRow {
  time: string;
  temp: number | null;
  /** 雨の量（mm）。"dry" は降っていない。0 は 0.5mm に届かない雨。null は欠け。 */
  rain: number | "dry" | null;
  /** 日が差した分（0〜10）。"night" は表が空欄（日の出前と日の入り後）。null は欠け。 */
  sun: number | "night" | null;
  direction: WindDirId | "calm" | null;
}
/** 表の字から数。準正常（ )）は使い、資料不足（ ]）と知らない書き方は欠けにする。 */
export const tenNumber = (s: string): number | null => (/^-?\d+(\.\d+)?( ?\))?$/.test(s) ? parseFloat(s) : null);
/** 表の字から 1 行を作る。知らない書き方は欠けにする。 */
export function tenRowOf(x: { time: string; temp: string; rain: string; sun: string; direction: string }): TenRow {
  return { time: x.time, temp: tenNumber(x.temp), rain: /^--( ?\))?$/.test(x.rain) ? "dry" : tenNumber(x.rain), sun: x.sun === "" ? "night" : tenNumber(x.sun), direction: windDirOfWord(x.direction) };
}

const minuteOf = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
const clockOf = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** 表の i 番目（0 から）の時刻（"00:10"〜"24:00"）。 */
export const tenTimeOf = (i: number) => clockOf((i + 1) * 10);
const startOf = (r: TenRow) => clockOf(minuteOf(r.time) - 10);
/** 00:10 から 24:00 までの 144 回が、1 つずつ順に並んでいるか。何番目かで時刻を数える型は、先にこれを確かめる（数だけを見ると、同じ時刻が 2 つで 1 つ抜けた表が通り、70 分を 1 時間と言う）。 */
export const isFullTen = (rows: readonly Pick<TenRow, "time">[]) => rows.length === ROWS && rows.every((r, i) => r.time === clockOf((i + 1) * 10));

/** 1 日の中にある時刻か（"00:00"〜"23:59" と、一日の終わりの "24:00"）。 */
const isClock = (t: string) => /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/.test(t);

/** 続き 1 つ。from は始まり、to は終わり、n は 10 分の回数。 */
export interface TenSpan {
  from: string;
  to: string;
  n: number;
}
/** 同じ key が続く行をまとめる（key が null の行は、どの続きにも入れずに切る）。 */
function runsOf<K>(rows: readonly TenRow[], keyOf: (r: TenRow) => K | null): { key: K; rows: TenRow[] }[] {
  const out: { key: K; rows: TenRow[] }[] = [];
  let open = false;
  for (const r of rows) {
    const key = keyOf(r);
    const last = out.at(-1);
    if (key !== null && open && last!.key === key) last!.rows.push(r);
    else if (key !== null) out.push({ key, rows: [r] });
    open = key !== null;
  }
  return out;
}
const spanOf = (rows: readonly TenRow[]): TenSpan => ({ from: startOf(rows[0]!), to: rows.at(-1)!.time, n: rows.length });

type None = { kind: "none"; why: "rows" | "noValue" };
export type RainMarksClaim =
  | {
      kind: "ok";
      /** 雨の記録のある 10 分が続いた所（時刻の順）。 */
      spans: TenSpan[];
      /** 0.5mm に届かない雨の回数。 */
      trace: number;
      /** 0.5mm 以上の回数・合計・最初の 10 分の始まり・最後の 10 分の終わり。 */
      wet: { n: number; mm: number; from: string; to: string } | null;
      unknown: number;
    }
  | None;
export function rainMarksOf(rows: readonly TenRow[]): RainMarksClaim {
  if (!isFullTen(rows)) return { kind: "none", why: "rows" };
  const unknown = rows.filter((r) => r.rain === null).length;
  if (unknown === ROWS) return { kind: "none", why: "noValue" };
  const wet = rows.filter((r) => typeof r.rain === "number" && r.rain > 0);
  return {
    kind: "ok",
    spans: runsOf(rows, (r) => (typeof r.rain === "number" ? "rain" : null)).map((g) => spanOf(g.rows)),
    trace: rows.filter((r) => r.rain === 0).length,
    wet: wet.length ? { n: wet.length, mm: roundJma(wet.reduce((a, r) => a + (r.rain as number), 0), digitsOf("mm")), from: startOf(wet[0]!), to: wet.at(-1)!.time } : null,
    unknown,
  };
}

export interface SunSpan extends TenSpan {
  /** 日が差した分の合計。 */
  min: number;
  /** 10 分に足りなかった 10 分（to はその終わりの時刻）。 */
  short: { to: string; min: number }[];
}
export type SunMarksClaim =
  | {
      kind: "ok";
      /** 日照が 1 分以上ある 10 分が続いた所（時刻の順）。 */
      spans: SunSpan[];
      min: number;
      n: number;
      /** 10 分とも差した 10 分が、いちばん長く続いた所（同じ長さが 2 つ以上なら全部）。欠けがあれば null。 */
      longest: TenSpan[] | null;
      unknown: number;
    }
  | None;
const TEN = 10;
export function sunMarksOf(rows: readonly TenRow[]): SunMarksClaim {
  if (!isFullTen(rows)) return { kind: "none", why: "rows" };
  const day = rows.filter((r) => r.sun !== "night");
  const unknown = day.filter((r) => r.sun === null).length;
  if (unknown === day.length) return { kind: "none", why: "noValue" };
  const minutes = (r: TenRow) => (typeof r.sun === "number" ? r.sun : 0);
  const spans = runsOf(rows, (r) => (minutes(r) > 0 ? "sun" : null)).map((g) => ({
    ...spanOf(g.rows),
    min: g.rows.reduce((a, r) => a + minutes(r), 0),
    short: g.rows.filter((r) => minutes(r) < TEN).map((r) => ({ to: r.time, min: minutes(r) })),
  }));
  const full = runsOf(rows, (r) => (minutes(r) === TEN ? "full" : null)).map((g) => spanOf(g.rows));
  const most = Math.max(0, ...full.map((s) => s.n));
  return { kind: "ok", spans, min: spans.reduce((a, s) => a + s.min, 0), n: spans.reduce((a, s) => a + s.n, 0), longest: unknown ? null : full.filter((s) => s.n === most), unknown };
}

/** 風向の組：16 方位を 4 つに分ける。北寄りは北西〜北東（northDry.ts の昼の風と同じ幅）、南寄りは南東〜南西、東と西は残りの 3 つずつ。 */
export const WIND_SIDES = {
  north: ["nw", "nnw", "n", "nne", "ne"],
  east: ["ene", "e", "ese"],
  south: ["se", "sse", "s", "ssw", "sw"],
  west: ["wsw", "w", "wnw"],
} as const satisfies Record<string, readonly WindDirId[]>;
export type WindSide = keyof typeof WIND_SIDES;
const SIDE_OF = new Map<WindDirId, WindSide>((Object.keys(WIND_SIDES) as WindSide[]).flatMap((s) => WIND_SIDES[s].map((d): [WindDirId, WindSide] => [d, s])));
/** 続きと呼ぶ回数（6 回＝1 時間）。 */
export const WIND_RUN_MIN = 6;
export interface WindRun extends TenSpan {
  side: WindSide;
  /** その間の向きと回数（多い順）。 */
  dirs: { id: WindDirId; n: number }[];
}
export type WindRunsClaim = { kind: "ok"; runs: WindRun[]; /** 1 時間以上の続きに入らなかった回数（静穏を含む）。 */ loose: number; unknown: number } | None;
export function windRunsOf(rows: readonly TenRow[]): WindRunsClaim {
  if (!isFullTen(rows)) return { kind: "none", why: "rows" };
  const unknown = rows.filter((r) => r.direction === null).length;
  if (unknown === ROWS) return { kind: "none", why: "noValue" };
  const runs = runsOf(rows, (r) => (r.direction === null || r.direction === "calm" ? null : SIDE_OF.get(r.direction)!))
    .filter((g) => g.rows.length >= WIND_RUN_MIN)
    .map((g) => ({
      ...spanOf(g.rows),
      side: g.key,
      dirs: WIND_SIDES[g.key].map((id) => ({ id: id as WindDirId, n: g.rows.filter((r) => r.direction === id).length })).filter((d) => d.n).sort((a, b) => b.n - a.n),
    }));
  return { kind: "ok", runs, loose: ROWS - unknown - runs.reduce((a, r) => a + r.n, 0), unknown };
}

export type EdgeItem = "max" | "min";
const EDGE_BAND: Readonly<Record<EdgeItem, BandSet>> = { max: JMA_MAX, min: JMA_MIN };
/** その項目の、気象庁の予報の時間帯（時）。 */
export const edgeHoursOf = (item: EdgeItem): { from: number; to: number } => {
  const b = EDGE_BAND[item].bands("", null)[0]!;
  return { from: b.from / 60, to: b.to / 60 };
};
export type EdgeTimeClaim =
  | { kind: "ok"; item: EdgeItem; v: number; /** minute：分までの記録。ten：10 分ごとの表で、日の値と同じ値だった時刻（全部）。 */ by: "minute" | "ten"; at: string[]; outside: boolean }
  | { kind: "none"; why: "noValue" | "noTime" | "midnight" | "both" };
/**
 * v：日の最高か最低。minute：分までの時刻（無ければ null）。rows：10 分ごとの行（無ければ null）。
 * 分までの時刻の「00:00」は、その日の始まりか終わりか決まらないので断る（表の終わりは "24:00" と書かれるので迷わない）。
 * 一日の中に無い時刻（"25:99" など）は、時刻が無いのと同じに断る。
 */
export function edgeTimeOf(x: { item: EdgeItem; v: number | null; minute: string | null; rows: readonly TenRow[] | null }): EdgeTimeClaim {
  if (x.v === null) return { kind: "none", why: "noValue" };
  if (x.minute === "00:00") return { kind: "none", why: "midnight" };
  if (x.minute && !isClock(x.minute)) return { kind: "none", why: "noTime" };
  const at = x.minute ? [x.minute] : (x.rows && isFullTen(x.rows) ? x.rows : []).filter((r) => r.temp === x.v).map((r) => r.time);
  if (!at.length) return { kind: "none", why: "noTime" };
  const { from, to } = edgeHoursOf(x.item);
  const outs = at.map((t) => minuteOf(t) < from * 60 || minuteOf(t) > to * 60);
  if (new Set(outs).size > 1) return { kind: "none", why: "both" };
  return { kind: "ok", item: x.item, v: x.v, by: x.minute ? "minute" : "ten", at, outside: outs[0]! };
}
