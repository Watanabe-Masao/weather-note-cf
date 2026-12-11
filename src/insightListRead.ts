// まとめの文（気づき）の並べ方で、どの文を出すか・AI の言い回しを使うか・数字を太くする所を決める所（段1 比べ、rd-1a）。
// 部品（src/ui/InsightList.tsx）は受け取って描くだけ。12/12 に部品の中から移しただけで、決め方は変えていない。
import type { Insight, Picked } from "../shared/insights";

export interface ListMode {
  /** 先頭の1文だけを出す（1日のまとめの概要） */
  leadOnly: boolean;
  /** 先頭の下を短い形（何が／どうか）で並べる（比較日のまとめ・発表と実績） */
  compact: boolean;
}

/** 何も出さないか：先頭の文も区切りも無い */
export const listEmpty = (picked: Picked): boolean => !picked.lead && picked.sections.length === 0;

/** 文で出している候補（AI の言い回しが掛かる所）。短い形で出す候補（compact で rows がある）には掛からない */
export function sentenceItems(picked: Picked, m: ListMode): Insight[] {
  return [...(picked.lead ? [picked.lead] : []), ...(m.leadOnly ? [] : picked.sections.flatMap((s) => s.items).filter((i) => !(m.compact && i.rows)))];
}

/** AI の言い回しを使っているか：文で出している所のどれかに、検査を通った言い回しがある */
export const isReworded = (ai: Map<string, string> | null | undefined, items: Insight[]): boolean => !!ai && items.some((i) => ai.has(i.text));

/** 出す文：言い回しを使っていて「元の文を見る」でなければ言い回し（無い文は元のまま） */
export const sayText = (text: string, ai: Map<string, string> | null | undefined, reworded: boolean, rule: boolean): string =>
  reworded && !rule ? (ai!.get(text) ?? text) : text;

/** 先頭の行に出すもの：短い形か先頭だけのときは見出しの形（head）があればそれ、ほかは文 */
export const leadUsesHead = (lead: Insight, m: ListMode): boolean => (m.leadOnly || m.compact) && !!lead.head;

/** 見出しの形に添えた条件（R-08）を、見出しのすぐ下に出すか：見出しの形で出していて、短い形の値の行が無いとき */
export const leadNoteShown = (lead: Insight, m: ListMode): boolean => !!lead.note && leadUsesHead(lead, m) && !(m.compact && lead.rows);

/** 先頭の判断のすぐ下に、その元の値の行を出すか（短い形のときだけ） */
export const leadRowsShown = (lead: Insight, m: ListMode): boolean => m.compact && !!lead.head && !!lead.rows;

/** 数字（と単位・符号）と「雨なし」を拾う。奇数番目が太くする所（拾い読みで数字に目が行くように） */
export const emphParts = (v: string): string[] => v.split(/([+−]?\d+(?:\.\d+)?(?:〜\d+(?:\.\d+)?)?(?:℃|mm|時間|回|日)|雨なし)/);
