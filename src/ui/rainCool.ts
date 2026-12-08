// 降水と気温低下の重なり（WPE M3a、12/7 渡辺さん：まとめの「統計」の面・重なりの無い日も短く・見出しは事実だけ・暫定と出して公開。
// 12/8 M1b B：判定できないわけは WPE の構造（missing）から読む（理由の文字を読み解かない）。
// 12/8 言葉と意味の外部レビュー：見出しを短く（LW-01）・観測間隔と降水の積算区間の重なりと言う（LW-02）・暫定判定に札をそろえる（LW-07）ほか）。
// 計算は WPE の公開の入口（shared/wpe/public.ts の rainCoolPublic）だけ。ここは、その結果を言葉にするだけ（新しい値は作らない）。
// 言わないこと（recipe.rainCool@1 の claimsNot、temp.fallSharp@2 の limits）：原因（雨が冷やした）・前線・夕立・「冷え込み」「急な」。
// 決まり：Project「WPE/M3a_雨と気温の重なり_設計（案）」2 章。
import type { WeatherRow } from "../../shared/types";
import type { UseAnswer } from "../../shared/wpe/gate";
import { RAIN_COOL_NAME, rainCoolOfDay } from "../../shared/wpe/public";
import type { Missing, RainCoolPair, RainCoolResult } from "../../shared/wpe/rainCool";
import type { Evidence } from "../../shared/wpe/types";
import { formatValue } from "../design/format";

export const TITLE = "降水と気温低下の重なり";
/** 札（LW-07）：判定方法の検証状態（観測値の信頼性ではない）。 */
export const TAG = "暫定判定";

/** 画面に出すもの。hidden は何も出さない（今日・先の日・まだ届いていない）。 */
export type RainCoolView =
  | { kind: "hidden" }
  | { kind: "note"; text: string }
  | { kind: "result"; result: RainCoolResult; answer: Extract<UseAnswer, { ok: true }>; fetchedAt?: string } & Words;

const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** 時刻（ISO、区間の終わり）を、その日から見た「14時」「24時」「前日23時」に。 */
export function hourLabel(t: string, date: string): string {
  const d = t.slice(0, 10);
  const h = +t.slice(11, 13);
  if (d === date) return `${h}時`;
  if (d === addDay(date, 1) && h === 0) return "24時";
  if (d === addDay(date, -1)) return `前日${h}時`;
  return `${+t.slice(5, 7)}/${+t.slice(8, 10)} ${h}時`;
}

/** 区間（始まり〜終わり）を「13〜15時」「前日23時〜1時」に。 */
export function spanLabel(start: string, end: string, date: string): string {
  const a = hourLabel(start, date);
  const b = hourLabel(end, date);
  return a.startsWith("前日") || !a.endsWith("時") ? `${a}〜${b}` : `${a.slice(0, -1)}〜${b}`;
}

const deg = (v: number) => `${formatValue(v, "℃", true)}℃`;
/** 数と単位のあいだは改行しない空白（「1.5」と「mm」が分かれない）。 */
const mm = (v: number) => `${formatValue(v, "mm", true)}\u00a0mm`;

/** 重なった時間の、1時間ごとの降水量（根拠の観測値そのまま。足し合わせない）。 */
export function rainsIn(pair: RainCoolPair, evidence: readonly Evidence[]): Evidence[] {
  const c = pair.common ?? { start: pair.rain.start, end: pair.rain.end };
  return evidence.filter((e) => e.key === "rain" && e.t > c.start && e.t <= c.end);
}

/** 判定できないわけ 1 つ：WPE の構造（RainCoolPair の missing）に、気温か雨かを添えたもの（M1b B：理由の文字は読まない）。 */
export interface Reason extends Missing {
  what: "temp" | "rain";
}

/** 判定できない組から、わけの並びに（気温の端・雨の時間の順。WPE の構造をそのまま使う）。 */
export function reasonsOf(u: RainCoolPair): Reason[] {
  return [...(u.rain.missing ?? []).map((m) => ({ what: "rain" as const, ...m })), ...(u.drop.missing ?? []).map((m) => ({ what: "temp" as const, ...m }))];
}

/** わけ 1 つを、利用者に分かる文に（LW-06）。「端」など演算の言葉は使わない。確定していない・取得時刻が分からないは「確認できない」にまとめる。 */
export function reasonText(r: Reason, date: string): string {
  const h = hourLabel(r.t, date);
  const pending = r.code === "pending";
  if (r.what === "temp") {
    if (r.code === "absent" || r.code === "欠測") return `${h}の気温の観測値がありません。`;
    if (pending) return `${h}の気温の値を確認できません（前日の値が確定していない、または取得時刻を確認できない）。`;
    return `${h}の気温は、品質上判定に使えない観測値です。`;
  }
  if (r.code === "absent" || r.code === "欠測") return `${h}までの1時間の降水量が不明です。`;
  if (pending) return `${h}までの1時間の降水量を確認できません。`;
  return `${h}までの1時間の降水量は、品質上判定に使えない観測値です。`;
}

/**
 * 代表の選び方（M3a の本文・M3b のグラフの一文で同じ）：下がりの大きい順（d の小さい順）、同じなら時刻の早い順。選ぶだけで、値は作らない。
 */
export const biggestDropFirst = (a: { d: number | null; start: string }, b: { d: number | null; start: string }) =>
  (a.d ?? 0) < (b.d ?? 0) ? -1 : (a.d ?? 0) > (b.d ?? 0) ? 1 : a.start < b.start ? -1 : a.start > b.start ? 1 : 0;

/**
 * 画面の本文のための組のまとまり（M3a 第1回実装審査 2 章）。表示のためのまとめで、現象の回数を推し量るものではない（解析の結果は変えない）。
 * 2時間の区間を 1時間ずつずらして見るので、同じ下がりが重なった組として何度も出る。気温の下がりの区間が時間で重なる組は 1 つにまとめ、
 * いちばん大きな下がり（同じなら時刻の早い方）を代表にする。時間で離れた組は、別に出す。根拠には全部の組を省かずに出す。
 */
export function groupsOf(matches: readonly RainCoolPair[]): { rep: RainCoolPair; others: number }[] {
  const sorted = [...matches].sort((a, b) => (a.drop.start < b.drop.start ? -1 : a.drop.start > b.drop.start ? 1 : 0));
  const groups: RainCoolPair[][] = [];
  let end = "";
  for (const m of sorted) {
    const g = groups.at(-1);
    if (g && m.drop.start < end) {
      g.push(m);
      if (m.drop.end > end) end = m.drop.end;
    } else {
      groups.push([m]);
      end = m.drop.end;
    }
  }
  return groups.map((g) => {
    const [rep] = [...g].sort((a, b) => biggestDropFirst(a.drop, b.drop));
    return { rep: rep!, others: g.length - 1 };
  });
}

/** 区間の中の 1時間ごとの降水量に、それぞれの 1時間（「19〜20時」）を添える（積算の区間。前の点の時刻から。足し合わせない）。 */
export function rainHours(start: string, end: string, evidence: readonly Evidence[], date: string): { span: string; v: number; t: string }[] {
  const pts = evidence.filter((e) => e.key === "rain" && e.t > start && e.t <= end);
  return pts.map((e, i) => ({ span: spanLabel(i ? pts[i - 1]!.t : start, e.t, date), v: e.v, t: e.t }));
}

/** 画面の言葉（本文と、畳んだ中の詳しい結果）。 */
export interface Words {
  /** 本文：まとまりごとの代表の文。 */
  lines: string[];
  /** 本文の添え（重なりの意味の限り・重なりなしの条件）。 */
  notes: string[];
  /** 本文の判定できないこと（短く。全部は unknownAll）。 */
  unknown: string[];
  /** 詳しい結果：判定できないわけの全部。 */
  unknownAll: string[];
}

/** 結果を言葉に（LW-02・04・05・06）。重なりは、まとまりごとに代表の文（groupsOf）。 */
export function linesOf(r: RainCoolResult, date: string): Words {
  const lines: string[] = [];
  const notes: string[] = [];
  if (r.state === "match") {
    for (const { rep: m, others } of groupsOf(r.matches)) {
      const c = m.common ?? { start: m.rain.start, end: m.rain.end };
      const rh = rainHours(c.start, c.end, r.evidence, date);
      const rain =
        rh.length === 1 ? `そのうち${rh[0]!.span}には ${mm(rh[0]!.v)} の降水が記録されています。` : `そのうち${spanLabel(c.start, c.end, date)}には降水が記録されています（${rh.map((x) => `${x.span}\u00a0${mm(x.v)}`).join("・")}）。`;
      lines.push(`${spanLabel(m.drop.start, m.drop.end, date)}の間に気温が ${deg(-(m.drop.d ?? 0))} 下がりました。${rain}${others ? `近い時間帯に、ほか ${others} 組の該当区間があります。` : ""}`);
    }
    notes.push("時間の重なりを示すもので、雨によって気温が下がったかは分かりません。");
  } else if (r.state === "no") {
    lines.push("条件に該当する時間はありません。");
    notes.push(`${r.params.win}時間で ${deg(r.params.maxFall)} 以上低下・1時間の降水量 ${mm(r.params.rainAt)} 以上`);
  }
  const seen = new Set<string>();
  const unknownAll: string[] = [];
  for (const u of r.unknown)
    for (const x of reasonsOf(u)) {
      const t = reasonText(x, date);
      if (!seen.has(t)) (seen.add(t), unknownAll.push(t));
    }
  if (r.unknown.length && !unknownAll.length) unknownAll.push("観測値の一部を判定に使えませんでした。");
  const unknown = unknownAll.length
    ? [`${r.state === "match" ? "ほかに、" : ""}判定できない時間があります。${unknownAll.slice(0, 2).join("")}${unknownAll.length > 2 ? `ほか ${unknownAll.length - 2} 件は詳しい結果に。` : ""}`]
    : [];
  return { lines, notes, unknown, unknownAll };
}

/** 断られたわけを、短い言葉に。 */
function refusalText(a: Extract<UseAnswer, { ok: false }>): string {
  if (a.refused === "out-of-scope") return "この地点・取得元では、この決まりを確かめていません（高知の気象庁の時別観測で確かめた決まり）。";
  if (a.refused === "data-use") return "この日の観測がそろってから見ます。";
  return `この日は見られません（${a.why}）。`;
}

/**
 * 画面の時別の値を、公開の入口に渡す形に。来ていない・取得に失敗した日は、行の無い「確定していない日」として渡す
 * （入口はその日の値を使わず、それに頼る組を「判定できない」にする。前の日の取得の失敗で、その日の結果を丸ごと消さない：12/8 指摘）。
 */
export function dayHoursOf(h: HourInput): { rows: readonly WeatherRow[]; fixed: boolean; fetchedAt?: number } {
  if (h.state !== "ready") return { rows: [], fixed: false };
  return { rows: h.rows, fixed: h.kind === "fixed", ...(h.fetchedAt === undefined ? {} : { fetchedAt: h.fetchedAt }) };
}

export interface HourInput {
  state: "empty" | "ready" | "error" | "outside";
  rows: readonly WeatherRow[];
  kind: "fixed" | "variable" | null;
  fetchedAt?: number;
}

/**
 * その日の重なりを、公開の入口（rainCoolOfDay）で求めて、画面に出すものにする。
 * 出すのは過去の日だけ（今日・先の日は何も出さない）。その日の時別の値が確定していなければ、短く断る。
 * 前の日が確定していなければ、前の日の値は使わない（その値に頼る組は「判定できない」になる。R03）。
 * hours(d)：その日の時別の値（store の getHours）。前の日は、2時間の下がりを求めるために借りる。
 */
export function rainCoolView(station: string, date: string, today: string, hours: (d: string) => HourInput, now?: string): RainCoolView {
  if (date >= today) return { kind: "hidden" };
  const prevDate = addDay(date, -1);
  const day = hours(date);
  const prev = hours(prevDate);
  // その日の値が来ていなければ出さない。前の日は、来ていない・取得に失敗しても止めない（その値に頼る組だけ「判定できない」：12/8 指摘）
  if (day.state !== "ready") return { kind: "hidden" };
  if (day.kind !== "fixed") return { kind: "note", text: "この日の値はまだ暫定です。確定してから見ます（暫定の値では判定しません）。" };
  const { answer, traced, fetchedAt } = rainCoolOfDay(station, date, { prev: dayHoursOf(prev), day: dayHoursOf(day) }, now ? { now } : {});
  if (!answer.ok || !traced) return { kind: "note", text: refusalText(answer as Extract<UseAnswer, { ok: false }>) };
  return { kind: "result", result: traced.result, answer, ...(fetchedAt ? { fetchedAt } : {}), ...linesOf(traced.result, date) };
}

export { RAIN_COOL_NAME };
