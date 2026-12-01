// フロントガラスの記録（2026-12-01 渡辺さん「記録から始めましょう」、inbox-3）：朝に見た車のフロントガラスの様子を、1日1件。
// フロントガラスが凍りそうな日のバッジ（理論の計算は調査 #683）の答え合わせに使う。凍っていなかった朝の記録も同じだけ大事
// （凍った朝だけでは、空振りが分からない）。研究扱い（kind 'research-frost' に同意した人だけ）。場所は観測所の番号だけ。
// 画面の言葉と、Worker が受け取るときの確かめは、この1か所から。

/** 見た様子。 */
export const FROST_STATES = [
  { id: "frozen", label: "凍っていた", help: "霜・氷" },
  { id: "wet", label: "濡れていた", help: "露" },
  { id: "dry", label: "乾いていた", help: "" },
] as const;
export type FrostState = (typeof FROST_STATES)[number]["id"];

/** 見た時刻のおおよそ（日が当たると融けるので、見た時刻で意味が変わる）。 */
export const FROST_SEEN = [
  { id: "before6", label: "6時より前" },
  { id: "h6", label: "6〜7時" },
  { id: "h7", label: "7〜8時" },
  { id: "after8", label: "8時より後" },
] as const;
export type FrostSeen = (typeof FROST_SEEN)[number]["id"];

/** 車を置いていた所（屋根があると夜空へ熱が逃げにくく、凍りにくい）。 */
export const FROST_SHELTERS = [
  { id: "open", label: "屋根なし" },
  { id: "roof", label: "屋根あり" },
] as const;
export type FrostShelter = (typeof FROST_SHELTERS)[number]["id"];

/** 何日前の朝まで記録できるか（思い出して書く分。11/28・11/30 のような、あとからの記録のため）。 */
export const FROST_DAYS_BACK = 14;

export const isFrostState = (v: unknown): v is FrostState => typeof v === "string" && FROST_STATES.some((s) => s.id === v);
export const isFrostSeen = (v: unknown): v is FrostSeen => typeof v === "string" && FROST_SEEN.some((s) => s.id === v);
export const isFrostShelter = (v: unknown): v is FrostShelter => typeof v === "string" && FROST_SHELTERS.some((s) => s.id === v);
export const frostLabel = (id: string) => FROST_STATES.find((s) => s.id === id)?.label ?? id;
export const seenLabel = (id: string | null) => (id ? (FROST_SEEN.find((s) => s.id === id)?.label ?? id) : null);
export const shelterLabel = (id: string | null) => (id ? (FROST_SHELTERS.find((s) => s.id === id)?.label ?? id) : null);
