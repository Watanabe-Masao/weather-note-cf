// 暦の季節（二十四節気で区切る季節）の定義の正本。気象の季節（shared/seasonCalendar.ts seasonOf、気象庁の 3 か月ずつ）とは別の軸。
// 棲み分け（12/19 渡辺さんと決めた案、調査の文書「季節の呼び名（初夏・晩夏など）の定義の調査」）：
// - 何も付けない「冬」「今冬」は気象の季節。期間として数える・比べるのは気象の季節だけ。
// - 暦の季節は、その日の名前として伝えるだけ。言葉には必ず「暦の上では」か節気の名前を付ける（KOYOMI_PREFIX）。
// - 暦で区切って期間を言うときは「立夏から芒種の前の日まで」と節気の名前で言う。
// 気象庁は初夏・晩夏などを定義していない（季節予報用語集）。日付で区切った定義は歳時記の二十四節気のものだけ。
// 暦だけで、気象の値も演算も読まない。
import { type SeasonName, seasonOf } from "./seasonCalendar";
import { type SolarTermId, type SolarTermSources, SOLAR_TERM_SOURCES, calendarDays, solarTermOf } from "./solarTerms";

/** 暦の季節を言うときに必ず付ける言葉（気象の季節と混ざらないため）。 */
export const KOYOMI_PREFIX = "暦の上では";

export type KoyomiPart = "初" | "仲" | "晩";

/** 出典。 */
export const KOYOMI_REFS = {
  nipponica: "日本大百科全書（ニッポニカ）「初夏」「仲夏」「晩夏」（コトバンク）",
  kigosai: "季語と歳時記（季語・歳時記の会）https://kigosai.sub.jp/kigoken3.html",
  origami: "季語の一覧（origamijapan.net）https://origamijapan.net/origami/2021/10/19/kigo-lunar-calendar-list/",
} as const;

/**
 * 細かい季節の 12 の呼び名。from の節気の日から、次の呼び名の from の節気の前の日まで。
 * 春夏秋冬の始まりは立春・立夏・立秋・立冬（四立）。並びは 1 年の順（晩冬は小寒から、立春の前の日まで）。
 */
export const KOYOMI_PARTS = [
  { name: "晩冬", season: "冬", part: "晩", from: "shokan", refs: ["origami"] },
  { name: "初春", season: "春", part: "初", from: "risshun", refs: ["kigosai", "origami"] },
  { name: "仲春", season: "春", part: "仲", from: "keichitsu", refs: ["kigosai", "origami"] },
  { name: "晩春", season: "春", part: "晩", from: "seimei", refs: ["kigosai", "origami"] },
  { name: "初夏", season: "夏", part: "初", from: "rikka", refs: ["nipponica", "kigosai", "origami"] },
  { name: "仲夏", season: "夏", part: "仲", from: "boshu", refs: ["nipponica", "kigosai", "origami"] },
  { name: "晩夏", season: "夏", part: "晩", from: "shousho", refs: ["nipponica", "kigosai", "origami"] },
  { name: "初秋", season: "秋", part: "初", from: "risshu", refs: ["origami"] },
  { name: "仲秋", season: "秋", part: "仲", from: "hakuro", refs: ["origami"] },
  { name: "晩秋", season: "秋", part: "晩", from: "kanro", refs: ["origami"] },
  { name: "初冬", season: "冬", part: "初", from: "rittou", refs: ["origami"] },
  { name: "仲冬", season: "冬", part: "仲", from: "taisetsu", refs: ["origami"] },
] as const satisfies readonly { name: string; season: SeasonName; part: KoyomiPart; from: SolarTermId; refs: readonly (keyof typeof KOYOMI_REFS)[] }[];

export type KoyomiPartName = (typeof KOYOMI_PARTS)[number]["name"];

export type KoyomiSeason =
  | {
      kind: "ok";
      /** 暦の季節（春夏秋冬）と細かい呼び名。 */
      season: SeasonName;
      part: KoyomiPartName;
      /** 呼び名の期間：from の日から to の前の日まで（to は含まない。WPE の期間と同じ形）。 */
      from: string;
      to: string;
      fromTerm: string;
      toTerm: string;
      /** 暦の季節の期間（四立から次の四立の前の日まで）。 */
      seasonFrom: string;
      seasonTo: string;
      /** 暦要項の表か計算か（境目の 4 つのうち 1 つでも計算なら computed）。 */
      source: "naoj" | "computed";
      /** 気象の季節（seasonOf）と名前が食い違う日か。 */
      differsFromMeteo: boolean;
    }
  | { kind: "undetermined" | "failed" };

type Boundary = { date: string | null; approx: string; index: number; ja: string; source: "naoj" | "computed" };

/**
 * その日の暦の季節。境目の節気は表のある年は暦要項、無い年は計算。計算の日時が 0 時の前後 2 分で日付を決められない境目が、
 * その日の前後 1 日に入るか、答えの期間の端になるなら undetermined（言わない）。
 */
export function koyomiSeasonOf(date: string, src: SolarTermSources = SOLAR_TERM_SOURCES): KoyomiSeason {
  const y = +date.slice(0, 4);
  const list: Boundary[] = [];
  for (const year of [y - 1, y, y + 1]) {
    for (let i = 0; i < KOYOMI_PARTS.length; i++) {
      const m = solarTermOf(year, KOYOMI_PARTS[i].from, src);
      if (m == null) return { kind: "failed" };
      list.push({ date: m.date, approx: m.approx, index: i, ja: m.ja, source: m.source });
    }
  }
  // KOYOMI_PARTS は 1 年の順なので、list は日付の順。
  if (list.some((b) => b.date == null && Math.abs(calendarDays(b.approx, date)) <= 1)) return { kind: "undetermined" };
  let cur = -1;
  for (let k = 0; k < list.length; k++) if (list[k].approx <= date) cur = k;
  if (cur < 0 || cur + 1 >= list.length) return { kind: "failed" };
  const idx = list[cur].index;
  // 暦の季節の始まり（初の呼び名、index 1・4・7・10）。晩冬（index 0）は前の年の初冬から。
  const back = idx === 0 ? 2 : (idx - 1) % 3;
  const sFrom = cur - back;
  const sTo = sFrom + 3;
  if (sFrom < 0 || sTo >= list.length) return { kind: "failed" };
  const used = [list[cur], list[cur + 1], list[sFrom], list[sTo]];
  if (used.some((b) => b.date == null)) return { kind: "undetermined" };
  const p = KOYOMI_PARTS[idx];
  return {
    kind: "ok",
    season: p.season,
    part: p.name,
    from: list[cur].date as string,
    to: list[cur + 1].date as string,
    fromTerm: list[cur].ja,
    toTerm: list[cur + 1].ja,
    seasonFrom: list[sFrom].date as string,
    seasonTo: list[sTo].date as string,
    source: used.some((b) => b.source === "computed") ? "computed" : "naoj",
    differsFromMeteo: seasonOf(date).name !== p.season,
  };
}
