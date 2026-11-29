// まとめの文の「言い回し（AI、β）」で、端末から Worker へ送る物（2026-11-29）。
//
// 決まり：**文は送らない。** 送るのは、気づきの候補を作る材料になった数字だけ（日付・実績か予報か・最高・最低・雨・日照・風）。
// Worker は形と範囲を確かめ（外れたら断る）、shared/insights の同じコードでルールの文を作り直してから AI に渡す。
// 第三者が AI を好きな文で動かす道を作らない。台風の文（自由な文）は送れないので、台風の日は言い回しを頼まない。
import { addDays } from "../dates";
import type { WeatherRow } from "../types";
import type { DayInput, PairInput, Sky } from "./types";

export const WIRE_V = 1;

/** 1日分：d 日付、t 実績（a）か予報（f）、あとは数字（無ければ省く）。 */
export interface WireDay {
  d: string;
  t: "a" | "f";
  max?: number;
  min?: number;
  rain?: number;
  sun?: number;
  wind?: number;
  gust?: number;
  windMax?: number;
}

export interface WireDayInput {
  v: 1;
  scope: "day";
  date: string;
  today: string;
  days: WireDay[];
}

export interface WirePairInput {
  v: 1;
  scope: "pair";
  target: string;
  compare: string;
  /** 見ている日の呼び方（決まった4つのどれか）。 */
  name: "今日" | "明日" | "昨日" | "対象日";
  /** 比較日が今年以外か（日付の書き方に年を付けるか）。 */
  year: boolean;
  tw: (WireDay | null)[];
  cw: (WireDay | null)[];
  ts: Sky;
  cs: Sky;
  typhoon?: { target: boolean; compare: boolean } | null;
}

export type WireInput = WireDayInput | WirePairInput;

/** 数字の項目と、受け取る範囲（外れたら断る）。表に出る値の広さより十分に広い。 */
const FIELDS = {
  max: [-60, 60],
  min: [-60, 60],
  rain: [0, 3000],
  sun: [0, 24],
  wind: [0, 120],
  gust: [0, 150],
  windMax: [0, 120],
} as const;
type Field = keyof typeof FIELDS;
const NAMES = Object.keys(FIELDS) as Field[];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SKIES: Sky[] = ["sun", "cloud", "rain", null];
const ROLES = ["今日", "明日", "昨日", "対象日"] as const;
const WEEK = "日月火水木金土";

export class WireError extends Error {}
const bad = (what: string): never => {
  throw new WireError(what);
};

const isDay = (d: unknown): d is string => typeof d === "string" && DAY.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`));

/** 端末：表の行から、送る数字だけを取り出す（小数1桁に丸める：表と同じ桁、鍵がぶれない）。 */
export function toWireDay(row: WeatherRow | null): WireDay | null {
  if (!row) return null;
  const out: WireDay = { d: row.date, t: row.type === "forecast" ? "f" : "a" };
  for (const k of NAMES) {
    const v = row[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 10) / 10;
  }
  return out;
}

export function toWire(x: DayInput): WireDayInput {
  const rows = [...x.before, x.row, ...x.after].filter((r): r is WeatherRow => !!r);
  return { v: 1, scope: "day", date: x.date, today: x.today, days: rows.map((r) => toWireDay(r)!) };
}

export function toWirePair(x: PairInput, name: WirePairInput["name"], year: boolean): WirePairInput {
  return { v: 1, scope: "pair", target: x.target, compare: x.compare, name, year, tw: x.targetWeek.map(toWireDay), cw: x.compareWeek.map(toWireDay), ts: x.targetSky, cs: x.compareSky, typhoon: x.typhoon ?? null };
}

/** Worker：1日分を確かめて、気づきの候補が読む形（WeatherRow）に。知らない項目は捨てる。 */
function rowOf(w: unknown): WeatherRow {
  if (!w || typeof w !== "object") bad("日の形が正しくありません。");
  const o = w as Record<string, unknown>;
  if (!isDay(o.d)) bad("日付が正しくありません。");
  if (o.t !== "a" && o.t !== "f") bad("実績か予報かが正しくありません。");
  const d = o.d as string;
  const row: WeatherRow = { date: d, n: Number(d.slice(8, 10)), type: o.t === "f" ? "forecast" : "actual", provider: "", raw: {}, quality: {} };
  for (const k of NAMES) {
    const v = o[k];
    if (v == null) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < FIELDS[k][0] || v > FIELDS[k][1]) bad(`${k} の値が範囲の外です。`);
    row[k] = Math.round((v as number) * 10) / 10;
  }
  return row;
}

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const weekday = (d: string) => WEEK[new Date(`${d}T00:00:00Z`).getUTCDay()];

/**
 * Worker：受け取った物を確かめて、気づきの候補の入力（DayInput・PairInput）に組み直す。外れたら WireError。
 * 文字として受け取るのは、日付・決まった呼び方・天気の分け方（どれも一覧のどれか）だけ。
 */
export function fromWire(body: unknown): { scope: "day"; input: DayInput } | { scope: "pair"; input: PairInput } {
  if (!body || typeof body !== "object") bad("形が正しくありません。");
  const b = body as Record<string, unknown>;
  if (b.v !== WIRE_V) bad("版が違います。");
  if (b.scope === "day") {
    if (!isDay(b.date) || !isDay(b.today)) bad("日付が正しくありません。");
    const date = b.date as string;
    if (!Array.isArray(b.days) || b.days.length > 70) bad("日の数が正しくありません。");
    const rows = (b.days as unknown[]).map(rowOf);
    const lo = addDays(date, -30);
    const hi = addDays(date, 30);
    const by = new Map<string, WeatherRow>();
    for (const r of rows) {
      if (r.date < lo || r.date > hi || by.has(r.date)) bad("日の範囲が正しくありません。");
      by.set(r.date, r);
    }
    const sorted = [...by.values()].sort((p, q) => (p.date < q.date ? -1 : 1));
    const at = (k: number) => by.get(addDays(date, k)) ?? null;
    return {
      scope: "day",
      input: { date, today: b.today as string, row: at(0), prev: at(-1), next: at(1), prevWeek: at(-7), nextWeek: at(7), before: sorted.filter((r) => r.date < date), after: sorted.filter((r) => r.date > date), typhoon: null },
    };
  }
  if (b.scope === "pair") {
    if (!isDay(b.target) || !isDay(b.compare)) bad("日付が正しくありません。");
    const target = b.target as string;
    const compare = b.compare as string;
    if (!ROLES.includes(b.name as (typeof ROLES)[number])) bad("呼び方が正しくありません。");
    if (typeof b.year !== "boolean") bad("年の付け方が正しくありません。");
    if (!SKIES.includes(b.ts as Sky) || !SKIES.includes(b.cs as Sky)) bad("天気の分け方が正しくありません。");
    const week = (w: unknown, center: string) => {
      if (!Array.isArray(w) || w.length !== 7) bad("週の形が正しくありません。");
      return (w as unknown[]).map((x, i) => {
        if (x == null) return null;
        const r = rowOf(x);
        if (r.date !== addDays(center, i - 3)) bad("週の日付が正しくありません。");
        return r;
      });
    };
    const ty = b.typhoon;
    if (ty != null && (typeof ty !== "object" || typeof (ty as { target: unknown }).target !== "boolean" || typeof (ty as { compare: unknown }).compare !== "boolean")) bad("台風の形が正しくありません。");
    // 比較日の日付の書き方：見出しと同じ（今年以外は年を短く付ける）。文字は Worker が日付から作る。
    const compareLabel = `${b.year ? `’${compare.slice(2, 4)}/` : ""}${md(compare)}（${weekday(compare)}）`;
    return {
      scope: "pair",
      input: {
        target,
        compare,
        targetName: b.name as string,
        compareLabel,
        targetWeek: week(b.tw, target),
        compareWeek: week(b.cw, compare),
        targetSky: b.ts as Sky,
        compareSky: b.cs as Sky,
        typhoon: (ty as PairInput["typhoon"]) ?? null,
      },
    };
  }
  return bad("種類が正しくありません。");
}
