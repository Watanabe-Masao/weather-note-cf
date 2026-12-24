// 空のイベントの説明と見出しの色（2026-12-24 eventLogo.ts から分けた。中身は同じ）：見出しはいつも使うので、手描きの帯の絵とは分ける。
import { BRAND, type BrandTheme } from "./brand";
import type { SkyEventKind } from "../../shared/skyEvents";

/**
 * 説明の舞台の色（11/20「演出・特別感」、14:24 渡辺さん「ダークにはいいですが、こっちには向きませんね」）：
 * 紺のテーマは夜空の舞台。白と緑のテーマは、そのテーマの地（ロゴの空と同じ組）に、光と線をテーマに合う濃さで。
 * glow：光のにじみ（月・食の色）。line：晴れ間の通り道と瞬間の点（明るい地では濃くして読めるように）。star：星。
 */
export function eventStage(kind: SkyEventKind, blue: boolean, theme: BrandTheme): { dark: boolean; bg: [string, string]; glow: string; line: string; star: string } {
  const glow = kind === "lunar-total" ? "#e0764f" : kind.startsWith("solar") ? "#ffd27a" : blue ? "#cfe3ff" : "#fff1b8";
  if (theme === "navy") return { dark: true, bg: BRAND.navy.bg, glow, line: glow, star: "#ffffff" };
  // 緑の地は白より暗いので、線と時刻の色をもう一段濃く（読めるように）。
  const deep = theme === "mist";
  const line = kind === "lunar-total" ? (deep ? "#963820" : "#b0482c") : kind.startsWith("solar") ? (deep ? "#8f6210" : "#b9801a") : blue ? (deep ? "#2f5ea8" : "#3f74c4") : deep ? "#8a6416" : "#b8892a";
  return { dark: false, bg: BRAND[theme].bg, glow, line, star: BRAND[theme].dot };
}
