// 月のふりかえり（AI の試作、管理者だけ、2026-11-30）：月の概要の数字から、2〜3文のふりかえりを AI に書かせる。
//
// 1日の概要では、言い回しの AI に出番が無かった（短い形にしたので、決まりで作るほうが正しい）。月のふりかえりは材料が多く、
// どれが目立つかを選んで文につなぐ所に AI の出番がある（渡辺さん「資産として残したい」「いい物に仕上げれますか」）。
// 守ることは今までと同じ：
//   1. 端末が送るのは数字だけ（ReviewWire）。文は送らない。事実の文（facts）は、ここで決まりから作る。
//   2. AI の文は検査する（verifyReview）：数字は事実にある物だけ、「前年同曜日より／ここ5年より ○○ 高い」の組は事実と同じ、
//      長さ・文の数・助言や感想・英字。通らない文は出さない。
//   3. まずは管理者の見比べだけ（保存しない・ほかの人には出さない）。良いと分かってから、表に出すかを決める。
import { half, numbersOf } from "./insights/verify";
import { hasStatJudgement } from "./judgement";
import { formatNumber } from "./numbers";

export interface ReviewValue {
  /** その月（その日々）の値。 */
  v: number;
  /** 前年同曜日の値。 */
  prev?: number | null;
}
/** ここ5年との比べ（shared/recent.ts の recentCompare と同じ数。終わった日だけ・2/29 を除く・項目ごとにそろった年だけ）。 */
export interface RecentWireItem {
  /** 比べた日々の値（月の値と違うことがある：今日を入れないため）。 */
  v: number;
  /** ここ5年（加重平均）。 */
  base: number;
  /** 使えた年のいちばん低い・高い値。 */
  lo: number;
  hi: number;
  /** 使えた年の数（3〜5）。 */
  years: number;
}
export interface ReviewWire {
  /** "2026-11" */
  month: string;
  /** 比べた日の数と、最後の日（"2026-11-29"）。 */
  days: number;
  upTo: string;
  temp?: ReviewValue;
  max?: ReviewValue;
  min?: ReviewValue;
  rain?: ReviewValue & { days?: number; prevDays?: number };
  sun?: ReviewValue;
  /** ここ5年（12/1 から平年の代わり：DS-12）。比べた日の数と、項目ごとの比べ。 */
  recent?: { days: number; temp?: RecentWireItem; rain?: RecentWireItem; sun?: RecentWireItem };
  hot25?: number;
  hot30?: number;
  frost?: number;
  /** いちばん暑い日・寒い日・雨の多い日。 */
  hottest?: { date: string; v: number };
  coldest?: { date: string; v: number };
  wettest?: { date: string; v: number };
}

export class ReviewWireError extends Error {}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

/** 受け取った物を確かめて、数字だけにする（文字は月と日付だけ）。 */
export function readReviewWire(body: unknown): ReviewWire {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.month !== "string" || !/^\d{4}-\d{2}$/.test(b.month)) throw new ReviewWireError("月を確認してください。");
  if (!isNum(b.days) || b.days < 1 || b.days > 31 || typeof b.upTo !== "string" || !DAY.test(b.upTo)) throw new ReviewWireError("日の数を確認してください。");
  const val = (x: unknown, lo: number, hi: number): ReviewValue | undefined => {
    const o = x as Record<string, unknown> | undefined;
    if (!o || !isNum(o.v) || o.v < lo || o.v > hi) return undefined;
    const opt = (y: unknown) => (isNum(y) && y >= lo && y <= hi ? y : null);
    return { v: o.v, prev: opt(o.prev) };
  };
  const rec = (x: unknown, lo: number, hi: number): RecentWireItem | undefined => {
    const o = x as Record<string, unknown> | undefined;
    const ok = (y: unknown): y is number => isNum(y) && y >= lo && y <= hi;
    if (!o || !ok(o.v) || !ok(o.base) || !ok(o.lo) || !ok(o.hi) || !isNum(o.years) || o.years < 3 || o.years > 5 || o.lo > o.hi) return undefined;
    return { v: o.v, base: o.base, lo: o.lo, hi: o.hi, years: Math.round(o.years) };
  };
  const rc = b.recent as Record<string, unknown> | undefined;
  const recent = rc && isNum(rc.days) && rc.days >= 1 && rc.days <= 366 ? { days: Math.round(rc.days), temp: rec(rc.temp, -50, 50), rain: rec(rc.rain, 0, 10000), sun: rec(rc.sun, 0, 5000) } : undefined;
  const count = (x: unknown) => (isNum(x) && x >= 0 && x <= 31 ? Math.round(x) : undefined);
  const day = (x: unknown, lo: number, hi: number) => {
    const o = x as Record<string, unknown> | undefined;
    return o && typeof o.date === "string" && DAY.test(o.date) && isNum(o.v) && o.v >= lo && o.v <= hi ? { date: o.date, v: o.v } : undefined;
  };
  const rain = val(b.rain, 0, 5000);
  const r = b.rain as Record<string, unknown> | undefined;
  return {
    month: b.month,
    days: Math.round(b.days),
    upTo: b.upTo,
    temp: val(b.temp, -50, 50),
    max: val(b.max, -50, 50),
    min: val(b.min, -50, 50),
    rain: rain ? { ...rain, days: count(r?.days), prevDays: count(r?.prevDays) } : undefined,
    sun: val(b.sun, 0, 500),
    recent: recent && (recent.temp || recent.rain || recent.sun) ? recent : undefined,
    hot25: count(b.hot25),
    hot30: count(b.hot30),
    frost: count(b.frost),
    hottest: day(b.hottest, -50, 50),
    coldest: day(b.coldest, -50, 50),
    wettest: day(b.wettest, 0, 2000),
  };
}

const f1 = (v: number) => formatNumber(v, 1);
const f0 = (v: number) => formatNumber(v, 0);
/** 「前年同曜日より0.2℃低い。」（差が表示の桁で 0 なら「…と同じ。」）。 */
function versus(who: string, v: number, other: number | null | undefined, unit: string, fmt: (v: number) => string, words: [string, string]): string {
  if (other == null) return "";
  const d = +(+fmt(v) - +fmt(other)).toFixed(1);
  return d === 0 ? `${who}と同じ。` : `${who}より${fmt(Math.abs(d))}${unit}${d > 0 ? words[0] : words[1]}。`;
}

/** 事実の文（決まりで作る）。AI に渡すのも、検査の元にするのも、画面に並べるのも、この文。 */
export function reviewFacts(w: ReviewWire): string[] {
  const label = `${+w.month.slice(0, 4)}年${+w.month.slice(5)}月`;
  const out: string[] = [`${label}の${w.days}日分（${md(w.upTo)}まで）の記録です。`];
  const hi: [string, string] = ["高い", "低い"];
  const many: [string, string] = ["多い", "少ない"];
  if (w.temp) out.push(`平均気温は${f1(w.temp.v)}℃。${versus("前年同曜日", w.temp.v, w.temp.prev, "℃", f1, hi)}`);
  if (w.max && w.min) out.push(`最高気温の平均は${f1(w.max.v)}℃、最低気温の平均は${f1(w.min.v)}℃。`);
  if (w.rain) out.push(`雨の量は${f0(w.rain.v)}mm${w.rain.days != null ? `（1mm以上の雨の日は${w.rain.days}日${w.rain.prevDays != null ? `、前年同曜日は${w.rain.prevDays}日` : ""}）` : ""}。${versus("前年同曜日", w.rain.v, w.rain.prev, "mm", f0, many)}`);
  if (w.sun) out.push(`日照時間は${f0(w.sun.v)}時間。${versus("前年同曜日", w.sun.v, w.sun.prev, "時間", f0, many)}`);
  // ここ5年（shared/recent.ts）：画面と同じ数・同じ丸め。差と幅の言葉はここで決まりから作り、AI はこの文の数と言い方だけを使える。
  const r = w.recent;
  if (r && (r.temp || r.rain || r.sun)) {
    const yw = (n: number) => (n >= 5 ? `${n}年` : `比べられた${n}年`);
    const one = (name: string, x: RecentWireItem | undefined, unit: string, fmt: (v: number) => string, words: [string, string]) => {
      if (!x) return "";
      const a = +fmt(x.v);
      const place = a > +fmt(x.hi) ? `${yw(x.years)}のどの年より${words[0]}` : a < +fmt(x.lo) ? `${yw(x.years)}のどの年より${words[1]}` : `${yw(x.years)}の幅の中`;
      return `${name}は${fmt(x.v)}${unit}で、${versus("ここ5年", x.v, x.base, unit, fmt, words).replace(/。$/, "")}（${place}）。`;
    };
    out.push(`ここ5年と比べたのは、終わった${r.days}日分です。${one("平均気温", r.temp, "℃", f1, hi)}${one("雨の量", r.rain, "mm", f0, many)}${one("日照時間", r.sun, "時間", f0, many)}`);
    out.push("ここ5年は、過去5年の同じ日々を、近い年を少し重くして平均した値です（平年ではありません）。");
  }
  const counts = [w.hot30 != null && w.hot30 > 0 ? `真夏日（最高30℃以上）は${w.hot30}日` : "", w.hot25 != null && w.hot25 > 0 ? `夏日（最高25℃以上）は${w.hot25}日` : "", w.frost != null && w.frost > 0 ? `冬日（最低0℃未満）は${w.frost}日` : ""].filter(Boolean);
  if (counts.length) out.push(`${counts.join("、")}。`);
  if (w.hottest) out.push(`いちばん暑かった日は${md(w.hottest.date)}（最高気温${f1(w.hottest.v)}℃）。`);
  if (w.coldest) out.push(`いちばん寒かった日は${md(w.coldest.date)}（最低気温${f1(w.coldest.v)}℃）。`);
  if (w.wettest && w.wettest.v >= 1) out.push(`雨がいちばん多かった日は${md(w.wettest.date)}（${f1(w.wettest.v)}mm）。`);
  return out;
}

export const REVIEW_SYSTEM = [
  "あなたは天気アプリの書き手です。渡された事実だけを使って、その月の天気を日本語で2〜3文にふりかえります。",
  "決まり：",
  "1. 数字は、事実にある数字だけを、そのまま使う。丸めない、計算しない、新しい数字を作らない。",
  "2. 高い・低い、多い・少ない の向きを変えない。「前年同曜日より」「ここ5年より」の相手を取り違えない。「平年」という言葉は使わない（ここ5年は平年ではない）。",
  "3. 目立つ点を選んで書く。事実を全部ならべない。",
  "4. 助言・感想・あいさつ・絵文字は書かない。事実に無い天気の言葉（台風・雪・猛暑など）や、「異常」「記録的」のような判定の言葉を足さない。先のことは書かない。",
  "5. 「です・ます」で書く。説明や前置き、見出しは書かず、文だけを返す。",
].join("\n");

export type ReviewReason = "empty" | "long" | "sentences" | "numbers" | "versus" | "advice" | "judgement" | "latin" | "future";

const ADVICE = /上着|傘|お出かけ|日和|注意|気をつけ|ください|ましょう|おすすめ|洗濯|熱中症|体調|暖かくして|快適|過ごしやす|絶好|残念|嬉し|楽し/;
const FUTURE = /見込み|予報|予想|でしょう|見通し|来月|今後/;
/** 「前年同曜日より0.2℃低い」の組：相手・数字・単位・向き。 */
const VERSUS = /(前年同曜日|前年|昨年|去年|平年|ここ5年)(?:の[^、。]{0,8})?(?:より|に比べて?|と比べて?)(?:も)?\s*(\d+(?:\.\d+)?)\s*(℃|mm|時間|日)\s*(高|低|多|少な)/g;
const pairs = (s: string) =>
  [...half(s).matchAll(VERSUS)].map((m) => `${/平年/.test(m[1]) ? "平年" : /5年/.test(m[1]) ? "ここ5年" : "前年"}|${Number(m[2])}|${m[3]}|${m[4][0]}`);

/** AI の文を検査する。通れば []。 */
export function verifyReview(facts: string[], text: string): ReviewReason[] {
  const t = text.trim();
  if (!t) return ["empty"];
  const out: ReviewReason[] = [];
  if (t.length > 240) out.push("long");
  const n = t.split(/[。！？\n]+/).filter((x) => x.trim()).length;
  if (n > 4) out.push("sentences");
  const known = new Set(numbersOf(facts.join("")));
  if (numbersOf(t).some((x) => !known.has(x))) out.push("numbers");
  const ok = new Set(pairs(facts.join("")));
  // 平年は事実に無い（12/1 から ここ5年：DS-12）。「平年並み」のような言い方も相手の取り違え。
  if (pairs(t).some((p) => !ok.has(p)) || /平年/.test(t)) out.push("versus");
  // 「どの年より」「幅の中」は、事実にその言い方があるときだけ（12/1 独立レビュー：根拠の無い範囲の言葉を通していた）。
  const facts1 = facts.join("");
  for (const m of half(t).matchAll(/(気温|雨|日照|日差し)[^。、]{0,12}(どの年より|幅の中)/g)) {
    const name = m[1] === "日差し" ? "日照" : m[1];
    if (!new RegExp(`${name}[^。]*?${m[2]}`).test(facts1)) out.push("versus");
  }
  if (ADVICE.test(t)) out.push("advice");
  // 統計の判定の言葉（異常・記録的…）は、事実に無ければ足さない（DS-13）。
  if (hasStatJudgement(t) && !hasStatJudgement(facts1)) out.push("judgement");
  if (FUTURE.test(t)) out.push("future");
  if (/[A-Za-z]{3,}/.test(t)) out.push("latin");
  return out;
}
