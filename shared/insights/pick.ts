// 選び方（README 7.5）：点数の境目を越えた候補はすべて出す。数で切るのは書くものの 3 種類のうち「新たな視点」だけで、1 画面 2 件まで
// （12/13 渡辺さん J2。入れたのは 12/19、段3 の残り）。いちばん大事な1つを先頭に、残りは区切りごと。
import { P } from "./params";
import { roleOf } from "./roles";
import type { Insight, Picked, Section } from "./types";

const DAY_ORDER: Section[] = ["back", "ahead", "month", "day"];
const PAIR_ORDER: Section[] = ["premise", "other", "week"];
const ISSUE_ORDER: Section[] = ["issue"];

/**
 * 新たな視点（roles.ts の view）を点数の高い順に P.views 件までにする（must を先に、同点は先に作った物）。ほかの種類は切らない。
 * 発表と実績（issue）は、比べの画面の別の枠で、中身が全部 view（4 つの問いの答えではない）なので切らない（その枠の中身が無くなるため）。
 */
export function capViews(shown: Insight[], kind: "day" | "pair" | "issue"): Insight[] {
  if (kind === "issue") return shown;
  // 種類は日付で変わるのは台風・強風だけ（緊急か基本か）で、どちらも view ではないので、日付は渡さなくてよい。
  const views = shown.filter((i) => roleOf(i.kind, "", "") === "view");
  if (views.length <= P.views) return shown;
  const keep = new Set([...views].sort((p, q) => Number(!!q.must) - Number(!!p.must) || q.score - p.score).slice(0, P.views));
  return shown.filter((i) => roleOf(i.kind, "", "") !== "view" || keep.has(i));
}

export function pick(all: Insight[], kind: "day" | "pair" | "issue"): Picked {
  const shown = capViews(all.filter((i) => i.must || i.score >= P.show), kind);
  let lead: Insight | null;
  if (kind === "pair") lead = shown.find((i) => i.kind === "pair.sky") ?? null;
  // 発表と実績：その日の種類の結論（当たったか／ここまでの実績／どう動いてきたか）が先頭。
  else if (kind === "issue") lead = shown.find((i) => i.section === "day") ?? null;
  else {
    // 台風・強風は先頭。ほかは点数のいちばん高い1つ（同点は先に作った物）。
    lead = shown.find((i) => i.kind === "day.typhoon") ?? shown.find((i) => i.kind === "day.wind") ?? null;
    // 先頭は、今日（選んでいる日）のこと：先の日が主語になる比べ（明日・来週・この先・次の日の朝）は先頭にしない
    // （渡辺さん 11/29。11/30 の朝に一度外したが、実機を見て同じ日に戻した：「ここは今日又は選択している日のことを書きましょう」）。
    // その中でいちばん目立つ1つ。出すのは見出しの形（head：判断1つ）。
    // 新たな視点は先頭にしない（基本の答えのあとに置く種類。12/19 渡辺さん 案 A「先頭は基本から選ぶ」：日ごとの画面で
    // 「前後1か月でいちばん低い」が気温の札より上に割り込んでいた）。基本・即時が無ければ先頭は無し。
    if (!lead) for (const i of shown) if (i.section !== "ahead" && roleOf(i.kind, "", "") !== "view" && (!lead || i.score > lead.score)) lead = i;
  }
  const order = kind === "pair" ? PAIR_ORDER : kind === "issue" ? ISSUE_ORDER : DAY_ORDER;
  const sections = order
    .map((section) => ({ section, items: shown.filter((i) => i !== lead && i.section === section).sort((p, q) => Number(!!q.must) - Number(!!p.must) || q.score - p.score) }))
    .filter((s) => s.items.length > 0);
  return { lead, sections };
}

/** 区切りの小さな見出し。 */
export function sectionLabel(section: Section, today: boolean): string {
  switch (section) {
    case "back": return today ? "昨日・先週と" : "1日前・1週前と";
    case "ahead": return today ? "この先は" : "1日後・1週後は";
    case "month": return "この1か月では";
    case "day": return today ? "今日は" : "この日は";
    case "premise": return "比べる条件";
    case "other": return "ほかの違い";
    case "week": return "前後7日";
    case "issue": return "発表を通して見ると";
  }
}

/**
 * ひと目で見る面（長押しの「その日の要約」）の文：同じ候補から、大事な順に `limit` 文まで（11/30 渡辺さん）。
 * まとめ（概要）は文の数を切らないが、要約のカードはひと目で読む物なので、数で切る決まりを残す。
 *   1. その日の先頭の1文（概要の先頭と同じ：台風・強風、その日のことでいちばん目立つ1つ。見出しの形があればその形）
 *   2. 比較日があれば、比べる条件でいちばん大事な1つ（曜日・祝日・台風・実績と予報、雨の有無）
 *   3. 残りは、その日の候補を点数の高い順に
 */
export function glance(day: Insight[], pair: Insight[] | null, limit = 3): string[] {
  const d = pick(day, "day");
  const rest = d.sections.flatMap((s) => s.items).sort((p, q) => q.score - p.score);
  const p = pair ? pick(pair, "pair") : null;
  const premise = p ? (p.sections.flatMap((s) => s.items).sort((x, y) => Number(!!y.must) - Number(!!x.must) || y.score - x.score)[0] ?? null) : null;
  return [d.lead, premise, ...rest]
    .filter((i): i is Insight => i != null)
    .slice(0, limit)
    // 条件を下の行に分けた見出し（note あり）は、1 行で読む要約のカードでは、条件まで含めた文（text）で。
    .map((i, n) => (n === 0 && i === d.lead && !i.note ? (i.head ?? i.text) : i.text));
}

/** 文が入る項目の欄（1日のまとめの概要：気温の話は気温の欄に、11/30）。欄を押すと、その数字の面へ移る。 */
export type Where = "temp" | "rain" | "wind" | "sky";
/**
 * その文の項目：雨は雨の欄、風は風の欄、日差しは空・光の欄、ほか（最高・最低の比べ、
 * 1か月の順位・流れ、朝晩の差）は気温の欄。台風の文と、比較・発表と実績の文には無い（null）。
 */
export function whereOf(kind: string): Where | null {
  if (!kind.startsWith("day.") || kind === "day.typhoon") return null;
  if (kind === "day.rain") return "rain";
  if (kind === "day.wind") return "wind";
  if (kind === "day.sunshine") return "sky";
  return "temp";
}
