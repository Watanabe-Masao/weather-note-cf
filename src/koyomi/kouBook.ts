// 暦の本の組み（七十二候の糸・節気の扉・候のページの終わり）で使う、画面によらない決まり（docs/koyomi.md 3d、12/22 UI 担当の見本
// koyomi-head/暦の骨組み_見本_目次・節気の扉・候のページ_navy.png）。
import type { KouNote } from "./kouNotes";
import type { SeasonName } from "../../shared/seasonCalendar";
import { kouIndex, ORDER } from "./kouOrder";
import { SEASON_START_TERM } from "./koyomiNow";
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

/**
 * 糸の枠：その候の最初の糸と、左に置く候（一行が受けている候）と次。
 * 一年は巡るので、糸の端では反対の端へつなぐ（12/22：「糸はここまで」が七十二候の糸の並びと食い違って見えた）。
 * 1 つの候だけの糸は無いが、あれば前も次も null。
 */
export function threadFrameOf(name: string): { thread: KouThread; prev: string | null; next: string | null } | null {
  const thread = threadsOf(name)[0];
  if (!thread) return null;
  const i = thread.kou.indexOf(name);
  const n = thread.kou.length;
  const other = (j: number) => (n > 1 ? thread.kou[(j + n) % n] : null);
  return { thread, prev: receivedFrom(thread, name) ?? other(i - 1), next: thread.kou[i + 1] ?? other(i + 1) };
}

/** 七十二候の糸で、選んだ糸に乗る候か（null はすべて）。 */
export const onThread = (id: string | null, name: string): boolean => id === null || (KOU_THREADS.find((t) => t.id === id)?.kou.includes(name) ?? false);

/**
 * 糸の候を、画面の順（小寒の初候から）に並べ、最初と最後の節気を添える。
 * KOU_THREADS の kou は冬至の初候から並ぶので、そのまま端を読むと「冬至から大雪まで」のように画面と逆になる（12/22 実機）。
 */
export function threadReach(t: KouThread): { kou: string[]; from: string; to: string } {
  const kou = [...t.kou].sort((a, b) => kouIndex(a) - kouIndex(b));
  return { kou, from: ORDER[kouIndex(kou[0])].term, to: ORDER[kouIndex(kou[kou.length - 1])].term };
}

/** 範囲の言い方：「大雪から冬至まで」。1 つの節気の中だけなら「大雪のうち」。 */
export const reachWords = (r: { from: string; to: string }): string => (r.from === r.to ? `${r.from}のうち` : `${r.from}から${r.to}まで`);

/** 節気ごとの暦の季節（小寒から）。四立（SEASON_START_TERM）の節気から切り替わる。 */
export const TERM_SEASON: readonly SeasonName[] = (() => {
  let now: SeasonName = "冬"; // 小寒・大寒は立冬からの冬
  return TERMS.map((t) => (now = (Object.keys(SEASON_START_TERM) as SeasonName[]).find((x) => SEASON_START_TERM[x].ja === t.term) ?? now));
})();

/** 暦の上で季節が始まる節気か（立春・立夏・立秋・立冬）。 */
export const startsSeason = (term: string): boolean => Object.values(SEASON_START_TERM).some((x) => x.ja === term);
