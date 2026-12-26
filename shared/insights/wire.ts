// まとめの文の「言い回し（AI、β）」で、端末から Worker へ送る物（2026-11-29）。
//
// 決まり：**文は送らない。** 送るのは、気づきの候補を作る材料になった数字だけ（日付・実績か予報か・最高・最低・雨・日照・風）。
// Worker は形と範囲を確かめ（外れたら断る）、shared/insights の同じコードでルールの文を作り直してから AI に渡す。
// 第三者が AI を好きな文で動かす道を作らない。台風の文（自由な文）は送れないので、台風の日は言い回しを頼まない。
import { addDays, isDay } from "../dates";
import { splitOf } from "../daySplit";
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import type { WeatherRow } from "../types";
import type { DayInput, PairInput, Sky } from "./types";
import { fromWireX1, toWireX1, type WireX1 } from "../x1/wire";

/**
 * 版。2（12/14 段2 工程8b）：日ごとに品質の印を足した（q.rain = "none"：気象庁の表の「--」）。前は品質を送らず、Worker が作り直す文で
 * 「雨なし」が「雨が0.0mm」になり、端末の文と食い違っていた（設計 AI の役目「項目ごとの出どころと品質も送る」）。
 * Worker は 1 と 2 の両方を受ける（古い端末が 1 を送ってくる間）。
 */
export const WIRE_V = 2;
/**
 * 3（12/17 X1 PR 4）：見ている日の前後の日との比べの材料（x1、shared/x1/wire.ts）を足した。Worker を先に公開するので、受けるのは 1〜3、
 * 端末が送るのはまだ 2（端末を 3 にするのは画面を X1 にする PR 5。構想書 7 章：どの公開の時点でも端末と Worker の意味が食い違わない）。
 */
const WIRE_ACCEPT = [1, 2, 3];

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
  /** 品質の印（版 2）。今は雨の「--」（現象なし）だけ：「雨なし」と言えるかを決める（DS-10）。 */
  q?: { rain: "none" };
  /** 今日の雨の分け方（shared/daySplit.ts）：h 時までの観測 a mm と、このあとの予報 b mm。古い端末は送らない（そのときは日の量だけで言う）。 */
  r?: { h: number; a: number; b: number };
}

export interface WireDayInput {
  v: 1 | 2 | 3;
  scope: "day";
  date: string;
  today: string;
  days: WireDay[];
  /** 前後の日との比べの材料（版 3 から。無ければ X1 の比べだけを止める）。 */
  x1?: WireX1;
  /**
   * 今日だけ：今の観測の気温（DayInput.nowTemp、小数 1 桁）。明日の朝を「まで下がる」と言うかの決め手（shared/nextMorning.ts、保守 12/20）。
   * 版は上げない（どの版でも省いてよい項目。無い古い形の送りでは、下がるとは言わない側になる）。今日でない日には送れない。
   */
  now?: number;
}

export interface WirePairInput {
  v: 1 | 2 | 3;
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
const SKIES: Sky[] = ["sun", "cloud", "rain", null];
const ROLES = ["今日", "明日", "昨日", "対象日"] as const;
const WEEK = "日月火水木金土";

export class WireError extends Error {}
const bad = (what: string): never => {
  throw new WireError(what);
};


/** 端末：表の行から、送る数字だけを取り出す（小数1桁に丸める：表と同じ桁、鍵がぶれない）。 */
export function toWireDay(row: WeatherRow | null): WireDay | null {
  if (!row) return null;
  const out: WireDay = { d: row.date, t: row.type === "forecast" ? "f" : "a" };
  for (const k of NAMES) {
    const v = row[k];
    if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.round(v * 10) / 10;
  }
  if (row.quality?.rain === "none") out.q = { rain: "none" };
  const s = splitOf(row, "rain");
  if (s) out.r = { h: s.upTo, a: s.seen, b: s.rest, ...(s.at ? { c: s.at } : {}) };
  return out;
}

/** 前後の日との比べの材料があれば版 3 で一緒に送る（12/17 X1 PR 5b。Worker は PR 4 で版 3 を受けるようにして先に公開した）。 */
export function toWire(x: DayInput): WireDayInput {
  const rows = [...x.before, x.row, ...x.after].filter((r): r is WeatherRow => !!r);
  const days = rows.map((r) => toWireDay(r)!);
  const now = x.date === x.today && x.nowTemp != null && Number.isFinite(x.nowTemp) ? { now: roundJma(x.nowTemp, digitsOf("℃")) } : {};
  return x.x1 ? { v: 3, scope: "day", date: x.date, today: x.today, days, x1: toWireX1(x.x1), ...now } : { v: WIRE_V, scope: "day", date: x.date, today: x.today, days, ...now };
}

export function toWirePair(x: PairInput, name: WirePairInput["name"], year: boolean): WirePairInput {
  return { v: WIRE_V, scope: "pair", target: x.target, compare: x.compare, name, year, tw: x.targetWeek.map(toWireDay), cw: x.compareWeek.map(toWireDay), ts: x.targetSky, cs: x.compareSky, typhoon: x.typhoon ?? null };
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
  if (o.q != null) {
    const q = o.q as Record<string, unknown>;
    if (typeof q !== "object" || Object.keys(q).some((k) => k !== "rain") || q.rain !== "none") bad("品質の印が正しくありません。");
    row.quality = { rain: "none" };
  }
  if (o.r != null) {
    const { h, a, b, c, ...more } = o.r as Record<string, unknown>;
    const mm = (v: unknown) => typeof v === "number" && v >= FIELDS.rain[0] && v <= FIELDS.rain[1];
    if (typeof o.r !== "object" || Object.keys(more).length || o.t !== "f" || !Number.isInteger(h) || (h as number) < (c == null ? 1 : 0) || (c != null && (typeof c !== "string" || !/^([1-9]|1\d|2[0-3]|0):[0-5]\d$/.test(c) || Number(c.split(":")[0]) !== h)) || (h as number) > 24 || !mm(a) || !mm(b)) bad("雨の分け方が正しくありません。");
    row.split = { rain: { upTo: h as number, ...(c == null ? {} : { at: c as string }), seen: roundJma(a as number, digitsOf("mm")), rest: roundJma(b as number, digitsOf("mm")) } };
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
  if (!WIRE_ACCEPT.includes(b.v as number)) bad("版が違います。");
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
    // 前後の日との比べの材料：版 3 で、送ってきたときだけ確かめて受ける。古い形（1・2）や、無いときは null（X1 の比べだけ止まる）。
    let x1: DayInput["x1"] = null;
    if (b.x1 != null) {
      if (b.v !== 3) bad("この版では比べの材料を送れません。");
      const got = fromWireX1(b.x1, date, b.today as string);
      if (typeof got === "string") bad(got);
      x1 = got as Exclude<typeof got, string>;
    }
    // 今の観測の気温：今日の送りだけ、気温と同じ範囲で受ける（無ければ null：明日の朝は下がるとは言わない）。
    let nowTemp: number | null = null;
    if (b.now != null) {
      if (date !== b.today) bad("今の気温は今日の送りだけです。");
      if (typeof b.now !== "number" || !Number.isFinite(b.now) || b.now < FIELDS.max[0] || b.now > FIELDS.max[1]) bad("今の気温が範囲の外です。");
      nowTemp = roundJma(b.now as number, digitsOf("℃"));
    }
    return {
      scope: "day",
      input: { date, today: b.today as string, row: at(0), prev: at(-1), next: at(1), prevWeek: at(-7), nextWeek: at(7), before: sorted.filter((r) => r.date < date), after: sorted.filter((r) => r.date > date), typhoon: null, rest: null, x1, nowTemp },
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
