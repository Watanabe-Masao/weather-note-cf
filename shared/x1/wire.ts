// X1：端末から Worker へ送る、前後の日との比べの材料（Project『X1_引き渡し_01_構想書第4.1版』7 章、完了の条件 C10）。
// 決まり（shared/insights/wire.ts と同じ）：文は送らない。値を意味・知り方・根拠のまま送り、Worker は形・範囲・組み合わせを確かめ
// （外れたら断る、H-05）、同じ処理（shared/x1）で主張を作り直す。送る欄は決まった一覧の値だけ。わけの文（why）も送らない。
// 送らない物：取得時刻（fetchedAt。主張の鍵にも向きにも効かない）。使った時刻は 1〜T 時なので T から作り直す。
import { addDays, isDay } from "../dates";
import { type Ask, sideKey, type X1Input } from "./near";
import { tOf, type Got, type Quantity, type X1Maker, type X1Value } from "./types";

/** 1 つの日の答え。s：ok（値あり）・w（まだ）・n（無い）・r（断った）。 */
export interface WireX1Side {
  d: string;
  a: Ask;
  s: "ok" | "w" | "n" | "r";
  /** 以下は s が ok のときだけ。q 量、v 値、k 程度（f 幅なし・l 下限）、m 作った人、i 発表の時刻、p 確定前、T。 */
  q?: Quantity;
  v?: number;
  k?: "f" | "l";
  m?: X1Maker;
  i?: string;
  p?: 1;
  T?: number;
}

export interface WireX1 {
  /** 地点（アメダスの番号、5 桁）。 */
  st: string;
  /** 時計（T を決める）と読み取りの時点（ms）。 */
  now: number;
  at: number;
  sides: WireX1Side[];
}

const OBSERVED_MAKERS: readonly X1Maker[] = ["jma-fixed", "jma", "amedas", "jma-forecast", "forecast"];
/** 量ごとの、頼む種類・知り方・細かさ・作ってよい人（組み合わせの決まり）。 */
const QUANTITY: Record<Quantity, { ask: Ask; how: "observed" | "forecast"; digits: 0 | 1; makers: readonly X1Maker[] }> = {
  upToT: { ask: "T", how: "observed", digits: 1, makers: OBSERVED_MAKERS },
  day: { ask: "D", how: "observed", digits: 1, makers: OBSERVED_MAKERS },
  daytime: { ask: "F", how: "forecast", digits: 0, makers: ["VPFD51"] },
  dayForecast: { ask: "F", how: "forecast", digits: 0, makers: ["VPFW50"] },
  dayOpenMeteo: { ask: "F", how: "forecast", digits: 1, makers: ["forecast"] },
};
const ASKS: readonly Ask[] = ["T", "D", "F"];
const MISS_WORD = { w: "まだ", n: "無い", r: "断った" } as const;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const DAY_MS = 86_400_000;
/** 日本時間の日付。 */
const jstDate = (t: number) => new Date(t + 9 * 3_600_000).toISOString().slice(0, 10);

/** 端末：比べの材料を、送る形に。 */
export function toWireX1(x: X1Input): WireX1 {
  const sides: WireX1Side[] = [];
  for (const [key, g] of x.sides) {
    const [d, a] = key.split("|") as [string, Ask];
    if (g.state !== "ok") {
      sides.push({ d, a, s: g.state === "wait" ? "w" : g.state === "none" ? "n" : "r" });
      continue;
    }
    const v = g.value;
    sides.push({
      d,
      a,
      s: "ok",
      q: v.meaning.quantity,
      v: v.knowing.v,
      k: v.knowing.kind === "lower" ? "l" : "f",
      m: v.basis.maker,
      ...(v.basis.issuedAt === undefined ? {} : { i: v.basis.issuedAt }),
      ...(v.knowing.provisional ? { p: 1 as const } : {}),
      ...(v.meaning.T === undefined ? {} : { T: v.meaning.T }),
    });
  }
  return { st: x.station, now: x.now, at: x.readAt, sides };
}

/**
 * Worker：受け取った物を確かめて、比べの材料に組み直す。外れたら、わけの文を返す（呼ぶ側が WireError にする）。
 * date は見ている日、today は送ってきた今日（shared/insights/wire.ts で確かめた後の物）。
 */
export function fromWireX1(body: unknown, date: string, today: string): X1Input | string {
  if (!body || typeof body !== "object") return "比べの材料の形が正しくありません。";
  const b = body as Record<string, unknown>;
  if (typeof b.st !== "string" || !/^\d{5}$/.test(b.st)) return "地点が正しくありません。";
  const station = b.st;
  if (Object.keys(b).some((k) => !["st", "now", "at", "sides"].includes(k))) return "比べの材料に知らない欄があります。";
  const now = b.now;
  const at = b.at;
  if (typeof now !== "number" || !Number.isFinite(now) || jstDate(now) !== today) return "比べの時計が今日ではありません。";
  if (typeof at !== "number" || !Number.isFinite(at) || Math.abs(at - now) > DAY_MS) return "読み取りの時点が正しくありません。";
  if (!Array.isArray(b.sides) || b.sides.length > 10) return "比べの材料の数が正しくありません。";
  const T = tOf(now);
  const sides = new Map<string, Got>();
  for (const raw of b.sides as unknown[]) {
    if (!raw || typeof raw !== "object") return "比べの材料の形が正しくありません。";
    const o = raw as Record<string, unknown>;
    const allowed = ["d", "a", "s", "q", "v", "k", "m", "i", "p", "T"];
    if (Object.keys(o).some((k) => !allowed.includes(k))) return "比べの材料に知らない欄があります。";
    if (!isDay(o.d) || (o.d as string) < addDays(date, -7) || (o.d as string) > addDays(date, 7)) return "比べの日付が正しくありません。";
    if (!ASKS.includes(o.a as Ask)) return "頼んだ値の種類が正しくありません。";
    const d = o.d as string;
    const a = o.a as Ask;
    const key = sideKey(d, a);
    if (sides.has(key)) return "同じ日の材料が 2 つあります。";
    if (o.s === "w" || o.s === "n" || o.s === "r") {
      if (["q", "v", "k", "m", "i", "p", "T"].some((k) => o[k] !== undefined)) return "値の無い材料に値があります。";
      const state = o.s === "w" ? "wait" : o.s === "n" ? "none" : "refused";
      sides.set(key, { state, why: MISS_WORD[o.s] } as Got);
      continue;
    }
    if (o.s !== "ok") return "材料の状態が正しくありません。";
    const q = o.q as Quantity;
    const rule = QUANTITY[q as Quantity];
    if (!rule || rule.ask !== a) return "量と頼んだ種類が合いません。";
    const v = o.v;
    if (typeof v !== "number" || !Number.isFinite(v) || v < -60 || v > 60) return "値が範囲の外です。";
    if (rule.digits === 0 && !Number.isInteger(v)) return "整数の予報に小数があります。";
    if (o.k !== "f" && o.k !== "l") return "分かっている程度が正しくありません。";
    // 下限は締めの前の速報（過ぎた日の日の最高）だけ。予報と 1〜T 時は幅なし。
    if (o.k === "l" && q !== "day") return "下限になれない量です。";
    if (!rule.makers.includes(o.m as X1Maker)) return "作った人と量が合いません。";
    if (o.i !== undefined && (typeof o.i !== "string" || !ISO.test(o.i) || rule.how !== "forecast")) return "発表の時刻が正しくありません。";
    if (o.p !== undefined && (o.p !== 1 || rule.how !== "observed")) return "確定前の印が正しくありません。";
    if (q === "upToT" ? o.T !== T || T < 1 : o.T !== undefined) return "T が時計と合いません。";
    if (rule.how === "observed" ? d > today : d < today) return "知り方と日付が合いません。";
    if (q === "upToT" ? d > today : q === "day" && d >= today) return "観測の量と日付が合いません。";
    const value: X1Value = {
      meaning: { station, item: "max", quantity: q, date: d, ...(q === "upToT" ? { T } : {}) },
      knowing: { v, digits: rule.digits, kind: o.k === "l" ? "lower" : "fixed", how: rule.how, ...(o.p === 1 ? { provisional: true as const } : {}) },
      basis: { maker: o.m as X1Maker, ...(o.i === undefined ? {} : { issuedAt: o.i as string }), ...(q === "upToT" ? { hours: Array.from({ length: T }, (_, i) => i + 1) } : {}), readAt: at },
    };
    sides.set(key, { state: "ok", value });
  }
  return { station, now, readAt: at, sides };
}
