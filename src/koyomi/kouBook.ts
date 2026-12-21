// 暦の本の組み（目次・節気の扉・候のページの終わり）で使う、画面によらない決まり（docs/koyomi.md 3d、12/22 UI 担当の見本
// koyomi-head/暦の骨組み_見本_目次・節気の扉・候のページ_navy.png）。
import type { KouNote } from "./kouNotes";
import { ORDER } from "./kouOrder";
import { KOU_THREADS, type KouThread, threadsOf, receivedFrom } from "./kouThreads";

/** 二十四節気の読み（小寒から）。 */
export const SEKKI_YOMI: Readonly<Record<string, string>> = {
  小寒: "しょうかん", 大寒: "だいかん", 立春: "りっしゅん", 雨水: "うすい", 啓蟄: "けいちつ", 春分: "しゅんぶん",
  清明: "せいめい", 穀雨: "こくう", 立夏: "りっか", 小満: "しょうまん", 芒種: "ぼうしゅ", 夏至: "げし",
  小暑: "しょうしょ", 大暑: "たいしょ", 立秋: "りっしゅう", 処暑: "しょしょ", 白露: "はくろ", 秋分: "しゅうぶん",
  寒露: "かんろ", 霜降: "そうこう", 立冬: "りっとう", 小雪: "しょうせつ", 大雪: "たいせつ", 冬至: "とうじ",
};

/** 節気の並び（小寒から）と、その 3 つの候の名前。 */
// 候は 3 つずつ同じ節気に並ぶ（ORDER は小寒の初候から）。数の集計ではなく並べ替えなので、3 つずつ切り分ける。
export const TERMS: readonly { term: string; kou: readonly string[] }[] = ORDER.filter((k) => k.part === "初候").map((k) => ({
  term: k.term,
  kou: ORDER.filter((o) => o.term === k.term).map((o) => o.name),
}));

/** 候のページの終わりの資料：本文の段と暦の小さな話の資料を、出てくる順に一つずつ。 */
export function sourcesOf(note: KouNote): string[] {
  return [...new Set([...note.parts.flatMap((p) => p.sources), ...note.origin.sources])];
}

/** 糸の枠：その候の最初の糸と、左に置く候（一行が受けている候）と次（糸の端なら null）。 */
export function threadFrameOf(name: string): { thread: KouThread; prev: string | null; next: string | null } | null {
  const thread = threadsOf(name)[0];
  if (!thread) return null;
  const i = thread.kou.indexOf(name);
  return { thread, prev: receivedFrom(thread, name), next: thread.kou[i + 1] ?? null };
}

/** 目次で、選んだ糸に乗る候か（null はすべて）。 */
export const onThread = (id: string | null, name: string): boolean => id === null || (KOU_THREADS.find((t) => t.id === id)?.kou.includes(name) ?? false);
