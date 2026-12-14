// 月のふりかえり（AI の試作、管理者だけ、2026-11-30）：月の概要の数字から、2〜3文のふりかえりを AI に書かせる。
//
// 1日の概要では、言い回しの AI に出番が無かった（短い形にしたので、決まりで作るほうが正しい）。月のふりかえりは材料が多く、
// どれが目立つかを選んで文につなぐ所に AI の出番がある（渡辺さん「資産として残したい」「いい物に仕上げれますか」）。
// 守ることは今までと同じ：
//   1. 端末が送るのは数字だけ（ReviewWire）。文は送らない。事実の文（facts）は、ここで決まりから作る。
//   2. AI の文は検査する（verifyReview）：数字は事実にある物だけ、「前年同曜日より／ここ5年より ○○ 高い」の組は事実と同じ、
//      長さ・文の数・助言や感想・英字。通らない文は出さない。
//   3. まずは管理者の見比べだけ（保存しない・ほかの人には出さない）。良いと分かってから、表に出すかを決める。
import { half, numbersOf, ROLE } from "./insights/verify";
import { hasStatJudgement } from "./judgement";
import { formatLower, formatNumber } from "./numbers";

export interface ReviewValue {
  /** その月（その日々）の値。 */
  v: number;
  /** 前年同曜日の値（古い形。今の端末は pair を送る）。 */
  prev?: number | null;
  /** v は下限（欠けた日があり、取れた日の分。合計だけ：P5c-2b、集計の契約 2-5）。事実の文は「少なくとも」。 */
  lower?: true;
  /** 平均が欠けた日を除いた推定のとき：使えた日と予定の日（「30日中29日の平均」）。 */
  used?: number;
  of?: number;
  /** 前年同曜日との組でそろえた比べ（P5c-2）：両方の年に値のある days 日での両側の値。days < of なら事実の文に「N日で比べて」。 */
  pair?: { a: number; b: number; days: number; of: number };
}
/** ここ5年との比べ（shared/recent.ts の recentCompare と同じ数。終わった日だけ・期間は各年の暦の日すべて（2/29 も入る、ref.recent5@3）・項目ごとにそろった年だけ）。days は見ている側の比べた日の数。 */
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
  rain?: ReviewValue & { days?: number; daysLower?: true; prevDays?: number };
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
    const nDays = (y: unknown) => (isNum(y) && Number.isInteger(y) && y >= 1 && y <= 366 ? y : undefined);
    const used = nDays(o.used);
    const of = nDays(o.of);
    const pr = o.pair as Record<string, unknown> | undefined;
    const pd = pr ? nDays(pr.days) : undefined;
    const pof = pr ? nDays(pr.of) : undefined;
    const pair = pr && opt(pr.a) != null && opt(pr.b) != null && pd != null && pof != null && pd <= pof ? { a: pr.a as number, b: pr.b as number, days: pd, of: pof } : undefined;
    return {
      v: o.v,
      prev: opt(o.prev),
      ...(o.lower === true ? { lower: true as const } : {}),
      ...(used != null && of != null && used < of ? { used, of } : {}),
      ...(pair ? { pair } : {}),
    };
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
    rain: rain ? { ...rain, days: count(r?.days), ...(r?.daysLower === true ? { daysLower: true as const } : {}), prevDays: count(r?.prevDays) } : undefined,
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
/** 下限は見せる桁で切り捨てる（切り上げると下限より大きく言う。12/13 段2 の審査 SA-01、画面の lowerText と同じ決まり）。 */
const lf = (x: { v: number; lower?: true }) => (x.lower ? formatLower(x.v, 1) : f1(x.v));
/** 「前年同曜日より0.2℃低い。」（差が表示の桁で 0 なら「…と同じ。」）。 */
function versus(who: string, v: number, other: number | null | undefined, unit: string, fmt: (v: number) => string, words: [string, string]): string {
  if (other == null) return "";
  const d = +(+fmt(v) - +fmt(other)).toFixed(1);
  return d === 0 ? `${who}と同じ。` : `${who}より${fmt(Math.abs(d))}${unit}${d > 0 ? words[0] : words[1]}。`;
}

/**
 * 前年同曜日との比べの文（P5c-2b）：組でそろえた比べ（pair）があればそれで、組が欠けていれば「（両方の年に値のある N日で比べて）」を添える。
 * pair が無く prev だけなら古い形（そろった値どうし）。どちらも無ければ比べない。
 */
function versusPrev(x: ReviewValue, unit: string, fmt: (v: number) => string, words: [string, string]): string {
  if (x.pair) {
    const s = versus("前年同曜日", x.pair.a, x.pair.b, unit, fmt, words);
    return x.pair.days < x.pair.of ? s.replace(/。$/, `（両方の年に値のある${x.pair.days}日で比べて）。`) : s;
  }
  return versus("前年同曜日", x.v, x.prev, unit, fmt, words);
}
/** 平均の推定の注（「30日中29日の平均」）。 */
const estOf = (x: ReviewValue) => (x.used != null && x.of != null ? `（${x.of}日中${x.used}日の平均）` : "");
/** 下限の印（事実の文の「少なくとも」）。 */
const low = (on: true | undefined) => (on ? "少なくとも" : "");

/** 事実の文（決まりで作る）。AI に渡すのも、検査の元にするのも、画面に並べるのも、この文。 */
export function reviewFacts(w: ReviewWire): string[] {
  const label = `${+w.month.slice(0, 4)}年${+w.month.slice(5)}月`;
  const out: string[] = [`${label}の${w.days}日分（${md(w.upTo)}まで）の記録です。`];
  const hi: [string, string] = ["高い", "低い"];
  const many: [string, string] = ["多い", "少ない"];
  // 下限（欠けた日がある合計・日数）は「少なくとも」、欠けた日を除いた平均は「30日中29日の平均」（P5c-2b、集計の契約 2-5）。
  if (w.temp) out.push(`平均気温は${f1(w.temp.v)}℃${estOf(w.temp)}。${versusPrev(w.temp, "℃", f1, hi)}`);
  if (w.max && w.min) out.push(`最高気温の平均は${f1(w.max.v)}℃${estOf(w.max)}、最低気温の平均は${f1(w.min.v)}℃${estOf(w.min)}。`);
  if (w.rain) out.push(`雨の量は${low(w.rain.lower)}${lf(w.rain)}mm${w.rain.days != null ? `（1mm以上の雨の日は${low(w.rain.daysLower)}${w.rain.days}日${w.rain.prevDays != null ? `、前年同曜日は${w.rain.prevDays}日` : ""}）` : ""}。${versusPrev(w.rain, "mm", f1, many)}`);
  if (w.sun) out.push(`日照時間は${low(w.sun.lower)}${lf(w.sun)}時間。${versusPrev(w.sun, "時間", f1, many)}`);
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
    out.push(`ここ5年と比べたのは、終わった${r.days}日分です。${one("平均気温", r.temp, "℃", f1, hi)}${one("雨の量", r.rain, "mm", f1, many)}${one("日照時間", r.sun, "時間", f1, many)}`);
    out.push("ここ5年は、過去5年の同じ日々を、近い年を少し重くして平均した値です（平年ではありません）。");
  }
  const counts = [w.hot30 != null && w.hot30 > 0 ? `真夏日（最高30℃以上）は${w.hot30}日` : "", w.hot25 != null && w.hot25 > 0 ? `夏日（最高25℃以上）は${w.hot25}日` : "", w.frost != null && w.frost > 0 ? `冬日（最低0℃未満）は${w.frost}日` : ""].filter(Boolean);
  if (counts.length) out.push(`${counts.join("、")}。`);
  if (w.hottest) out.push(`いちばん暑かった日は${md(w.hottest.date)}（最高気温${f1(w.hottest.v)}℃）。`);
  if (w.coldest) out.push(`いちばん寒かった日は${md(w.coldest.date)}（最低気温${f1(w.coldest.v)}℃）。`);
  if (w.wettest && w.wettest.v >= 1) out.push(`雨がいちばん多かった日は${md(w.wettest.date)}（${f1(w.wettest.v)}mm）。`);
  return out;
}

/**
 * AI に渡す事実を決まりで選ぶ（段2 工程8b、J3：選ぶのは決まり、AI は言葉にするだけ）。今月の問いの答え（12/14 工程8a：最高・最低・雨）と、
 * 期間の文だけ。前は事実を全部渡し、AI に「目立つ点を選んで書く」と頼んでいた（選ぶのが AI だった）。
 */
export function reviewChosen(facts: string[]): string[] {
  return facts.filter((f) => /の記録です。$|^最高気温の平均は|^雨の量は/.test(f));
}

export const REVIEW_SYSTEM = [
  "あなたは天気アプリの書き手です。渡された事実だけを使って、その月の天気を日本語で2〜3文にふりかえります。事実は決まりで選んであります。",
  "決まり：",
  "1. 数字は、事実にある数字だけを、そのまま使う。丸めない、計算しない、新しい数字を作らない。",
  "2. 高い・低い、多い・少ない の向きを変えない。「前年同曜日より」「ここ5年より」の相手を取り違えない。「平年」という言葉は使わない（ここ5年は平年ではない）。",
  "3. 事実は決まりで選んである。選び直さない：事実を落とさず、足さず、順番を変えない（言葉をつなぐだけ）。",
  "4. 助言・感想・あいさつ・絵文字は書かない。事実に無い天気の言葉（台風・雪・猛暑など）や、「異常」「記録的」のような判定の言葉を足さない。先のことは書かない。",
  "5. 「です・ます」で書く。説明や前置き、見出しは書かず、文だけを返す。",
].join("\n");

export type ReviewReason = "empty" | "long" | "sentences" | "numbers" | "binding" | "versus" | "lower" | "advice" | "judgement" | "latin" | "future";

const ADVICE = /上着|傘|お出かけ|日和|注意|気をつけ|ください|ましょう|おすすめ|洗濯|熱中症|体調|暖かくして|快適|過ごしやす|絶好|残念|嬉し|楽し/;
const FUTURE = /見込み|予報|予想|でしょう|見通し|来月|今後/;
/**
 * 「前年同曜日より0.2℃低い」「前年同曜日を18.0mm下回る」の組：相手・数字・単位・向き。向きは符号にそろえる（高・多・上回 → +、低・少な・下回 → −）。
 * 段3 の最初の条件 3（SA-C-07）で「を…上回る・下回る」を足した（前は「より」の形だけで、向きを逆に言い換えた文を通していた）。
 */
const VERSUS = /(前年同曜日|前年|昨年|去年|平年|ここ5年)(?:の[^、。]{0,8})?(?:より|に比べて?|と比べて?|を)(?:も)?\s*(\d+(?:\.\d+)?)\s*(℃|mm|時間|日)\s*(?:も|ほど)?\s*(高|低|多|少な|上回|下回)/g;
const signOf = (w: string) => (/^(高|多|上)/.test(w) ? "+" : "-");
const pairs = (s: string) =>
  [...half(s).matchAll(VERSUS)].map((m) => `${/平年/.test(m[1]) ? "平年" : /5年/.test(m[1]) ? "ここ5年" : "前年"}|${Number(m[2])}|${m[3]}|${signOf(m[4])}`);

/** 数を結ぶ項目の言葉（段2 工程8b）。長い言葉を先に（「雨の日」は「雨」より前、同じ場所なら長い方）。 */
const ITEMS = ["最高気温の平均", "最低気温の平均", "最高気温", "最低気温", "平均気温", "最高", "最低", "平均", "雨の日", "雨の量", "雨", "日照", "日差し", "真夏日", "夏日", "冬日", "晴れの日"];
/** 文の i 文字目の数が、どの項目の数か（すぐ前にある項目の言葉。無ければ ""）。 */
function itemAt(t: string, i: number): string {
  // 文をまたいで、いちばん近い前の項目（「雨の量は67.0mm。前年同曜日より18.0mm多い。」の 18.0 は雨）。日付の数は数えない（boundOf）。
  const from = -1;
  let best = "";
  let pos = -1;
  // 言葉の終わりがいちばん近いもの。終わりが同じなら長い言葉（「最高気温の平均」は「平均」より先）。
  for (const w of ITEMS) {
    const j = t.lastIndexOf(w, i - 1);
    if (j <= from) continue;
    const end = j + w.length;
    if (end > pos || (end === pos && w.length > best.length)) [best, pos] = [w, end];
  }
  const norm: Record<string, string> = { 最高気温: "最高", 最低気温: "最低", 平均気温: "平均", 雨の量: "雨", 雨の日: "雨", 日差し: "日照" };
  return pos < 0 ? "" : (norm[best] ?? best);
}
/** 比べの相手（側）の言葉。前年同曜日・昨年・去年は前年にそろえる。 */
const SIDES: [string, RegExp][] = [
  ["前年", /前年同曜日|前年|昨年|去年/g],
  ["ここ5年", /ここ5年/g],
];
const SIGNS: [string, RegExp][] = [
  ["+", /高[いくめ]|多[いくめ]|上回/],
  ["-", /低[いくめ]|少な[いくめ]|下回/],
];
/** 句（「、」「。」「（」「）」で区切った所）。 */
function clauseOf(t: string, at: number, len: number): [number, number] {
  const stop = /[、。（）()]/;
  let from = at;
  while (from > 0 && !stop.test(t[from - 1]!)) from--;
  let to = at + len;
  while (to < t.length && !stop.test(t[to]!)) to++;
  return [from, to];
}
/**
 * 数と項目の組に、数の役（単位）・側（同じ句の比べの相手）・向き（同じ句の、後ろに無ければ前の、高い・多い・上回る…の符号）を結ぶ
 * （「雨|前年|12|日|」）。段3 の最初の条件 3（SA-C-07）：雨の日の今年と前年同曜日の入れ替え、量と差の入れ替えを落とす。
 */
export const boundOf = (s: string) => {
  const t = half(s);
  return [...t.matchAll(/\d+\/\d+|\d+(?:\.\d+)?/g)]
    // 日付と、相手の名前の中の数（「ここ5年」の 5）は数えない（相手の言葉は側で結ぶ）
    .filter((m) => !m[0].includes("/") && !t.slice(0, m.index!).endsWith("ここ"))
    .map((m) => {
      const at = m.index!;
      const [from, to] = clauseOf(t, at, m[0].length);
      const before = t.slice(from, at);
      const after = t.slice(at + m[0].length, to);
      const side = SIDES.find(([, re]) => before.match(re))?.[0] ?? "";
      const sign = SIGNS.map(([k, re]) => [k, after.search(re)] as const).filter(([, i]) => i >= 0).sort((p, q) => p[1] - q[1])[0]?.[0] ?? SIGNS.find(([, re]) => re.test(before))?.[0] ?? "";
      const role = t.slice(at + m[0].length).match(ROLE)?.[0] ?? "";
      return `${itemAt(t, at)}|${side}|${Number(m[0])}|${role}|${sign}`;
    });
};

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
  // 数を、事実と同じ項目に結んで使う（最高と最低の入れ替え・雨と日照の入れ替えを落とす。段2 工程8b、SA-10）。
  const bound = new Set(facts.flatMap(boundOf));
  if (!out.includes("numbers") && boundOf(t).some((b) => !bound.has(b))) out.push("binding");
  const ok = new Set(pairs(facts.join("")));
  // 平年は事実に無い（12/1 から ここ5年：DS-12）。「平年並み」のような言い方も相手の取り違え。
  if (pairs(t).some((p) => !ok.has(p)) || /平年/.test(t)) out.push("versus");
  // 「どの年より」「幅の中」は、事実にその言い方があるときだけ（12/1 独立レビュー：根拠の無い範囲の言葉を通していた）。
  const facts1 = facts.join("");
  for (const m of half(t).matchAll(/(気温|雨|日照|日差し)[^。、]{0,12}(どの年より|幅の中)/g)) {
    const name = m[1] === "日差し" ? "日照" : m[1];
    if (!new RegExp(`${name}[^。]*?${m[2]}`).test(facts1)) out.push("versus");
  }
  // 下限（「少なくとも」の付いた数）を、合計や確定の数として言い換えない（P5c-2b、集計の契約 2-5）：
  // 事実で「少なくとも」の付いた数を AI が使うなら、すぐ前に「少なくとも」か、すぐ後に「以上」が要る。
  // 数は値で比べる（「54.0」と「54」は同じ数。12/13 雨・日照を 0.1 の桁にしたので、AI が「54」と書くと素通りしていた）。
  // 下限は項目に結ぶ（段2 工程8b、R2-08：雨が「少なくとも1.0」の月に、日照の確定の「1.0時間」まで断っていた）。
  const hf = half(facts1);
  const lowers = new Set([...hf.matchAll(/少なくとも(\d+(?:\.\d+)?)/g)].map((m) => `${itemAt(hf, m.index!)}|${Number(m[1])}`));
  const ht = half(t);
  for (const m of ht.matchAll(/\d+(?:\.\d+)?/g)) {
    if (!lowers.has(`${itemAt(ht, m.index!)}|${Number(m[0])}`) || /[\d.]/.test(ht[m.index! - 1] ?? "")) continue;
    const before = ht.slice(Math.max(0, m.index! - 8), m.index!);
    const after = ht.slice(m.index! + m[0].length, m.index! + m[0].length + 6);
    if (!/少なくとも\s*$/.test(before) && !/^\s*(mm|時間|日)?\s*以上/.test(after)) {
      out.push("lower");
      break;
    }
  }
  // 組で比べた差（「N日で比べて」の付いた比べ）を使うなら、その断り（「日で比べ」）も残す。
  const narrowed = facts.filter((f) => /日で比べて/.test(f)).flatMap((f) => pairs(f));
  if (narrowed.length && pairs(t).some((p) => narrowed.includes(p)) && !/日で比べ/.test(t)) out.push("lower");
  // 「同じ」「並み」も、組で比べた範囲の断りを残す（段2 工程8b、SA-10：「同じ」から日数を落とした文を通していた）。
  if (!out.includes("lower") && /同じ|並み/.test(t) && facts.some((f) => /日で比べて/.test(f) && /同じ|並み/.test(f)) && !/日で比べ/.test(t)) out.push("lower");
  if (ADVICE.test(t)) out.push("advice");
  // 統計の判定の言葉（異常・記録的…）は、事実に無ければ足さない（DS-13）。
  if (hasStatJudgement(t) && !hasStatJudgement(facts1)) out.push("judgement");
  if (FUTURE.test(t)) out.push("future");
  if (/[A-Za-z]{3,}/.test(t)) out.push("latin");
  return out;
}
