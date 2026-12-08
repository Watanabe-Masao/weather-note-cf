// 降水と気温の下がりが重なった時間（WPE M3a、12/7 渡辺さん：まとめの「統計」の面・重なりの無い日も短く・見出しは事実だけ・仮の決まりと出して公開）。
// 計算は WPE の公開の入口（shared/wpe/public.ts の rainCoolPublic）だけ。ここは、その結果を言葉にするだけ（新しい値は作らない）。
// 言わないこと（recipe.rainCool@1 の claimsNot、temp.fallSharp@2 の limits）：原因（雨が冷やした）・前線・夕立・「冷え込み」「急な」。
// 決まり：Project「WPE/M3a_雨と気温の重なり_設計（案）」2 章。
import { INSUFFICIENT, NO_VALUE, type NoValueWhy } from "../../shared/availability";
import type { WeatherRow } from "../../shared/types";
import type { UseAnswer } from "../../shared/wpe/gate";
import { RAIN_COOL_NAME, rainCoolOfDay } from "../../shared/wpe/public";
import type { RainCoolPair, RainCoolResult } from "../../shared/wpe/rainCool";
import type { Evidence } from "../../shared/wpe/types";
import { formatValue } from "../design/format";

export const TITLE = "降水と気温の下がりが重なった時間";

/** 画面に出すもの。hidden は何も出さない（今日・先の日・まだ届いていない）。 */
export type RainCoolView =
  | { kind: "hidden" }
  | { kind: "note"; text: string }
  | { kind: "result"; result: RainCoolResult; answer: Extract<UseAnswer, { ok: true }>; fetchedAt?: string; lines: string[]; unknown: string[] };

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

/** 値を使えないわけ（演算の usable の理由の記号）を、画面の名前に。知らない記号は「使えない値」。 */
export function whyWord(code: string): string {
  if (code === "insufficient") return INSUFFICIENT.label;
  if (code === "pending") return "確定前";
  if (code in NO_VALUE) return NO_VALUE[code as NoValueWhy].label;
  if (code === "doubtful") return "疑問値";
  return "使えない値";
}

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
    // 下がりの大きい順（d の小さい順）、同じなら時刻の早い順に並べた先頭（選ぶだけ。値は作らない）
    const [rep] = [...g].sort((a, b) => ((a.drop.d ?? 0) < (b.drop.d ?? 0) ? -1 : (a.drop.d ?? 0) > (b.drop.d ?? 0) ? 1 : a.drop.start < b.drop.start ? -1 : 1));
    return { rep: rep!, others: g.length - 1 };
  });
}

/** 結果を言葉に（2 章の表）。重なりは、まとまりごとに代表の 1 文（groupsOf）。 */
export function linesOf(r: RainCoolResult, date: string): { lines: string[]; unknown: string[] } {
  const lines =
    r.state === "match"
      ? groupsOf(r.matches).map(
          ({ rep: m, others }) =>
            `${spanLabel(m.drop.start, m.drop.end, date)}に気温が ${deg(-(m.drop.d ?? 0))} 下がり、同じ時間に降水がありました（${rainsIn(m, r.evidence)
              .map((e) => `${hourLabel(e.t, date)}\u00a0${mm(e.v)}`)
              .join("・")}）。${others ? `同じまとまりに、ほか ${others} 組の判定結果があります（根拠に全部）。` : ""}`,
        )
      : r.state === "no"
        ? [`この日は、${r.params.win}時間で ${deg(r.params.maxFall)} 以上の気温の下がりと、1時間 ${mm(r.params.rainAt)} 以上の降水が重なった時間はありません。`]
        : [];
  const reasons = [...new Set(r.unknown.flatMap((u) => [u.rain.why, u.drop.why].filter((x): x is string => !!x)))].map((w) =>
    w.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/g, (t) => hourLabel(t, date)).replace(/（([\w:]+)）/g, (_, code: string) => `（${whyWord(code)}）`),
  );
  const unknown = reasons.length
    ? [`${r.state === "match" ? "ほかに、" : ""}使えない値があるため、重なりを判定できない時間があります（${reasons.slice(0, 3).join("・")}${reasons.length > 3 ? " ほか" : ""}）。`]
    : [];
  return { lines, unknown };
}

/** 断られたわけを、短い言葉に。 */
function refusalText(a: Extract<UseAnswer, { ok: false }>): string {
  if (a.refused === "out-of-scope") return "この地点・取得元では、この決まりを確かめていません（高知の気象庁の時別観測で確かめた決まり）。";
  if (a.refused === "data-use") return "この日の観測がそろってから見ます。";
  return `この日は見られません（${a.why}）。`;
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
  if (day.state !== "ready" || prev.state !== "ready") return { kind: "hidden" };
  if (day.kind !== "fixed") return { kind: "note", text: "この日の値が確定してから見ます（速報の値では判定しません）。" };
  const dh = (h: HourInput) => ({ rows: h.rows, fixed: h.kind === "fixed", ...(h.fetchedAt === undefined ? {} : { fetchedAt: h.fetchedAt }) });
  const { answer, traced, fetchedAt } = rainCoolOfDay(station, date, { prev: dh(prev), day: dh(day) }, now ? { now } : {});
  if (!answer.ok || !traced) return { kind: "note", text: refusalText(answer as Extract<UseAnswer, { ok: false }>) };
  return { kind: "result", result: traced.result, answer, ...(fetchedAt ? { fetchedAt } : {}), ...linesOf(traced.result, date) };
}

export { RAIN_COOL_NAME };
