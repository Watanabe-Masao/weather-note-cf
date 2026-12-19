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

/** 出典（12/19 に開いて確かめた）。三春・三夏・三秋・三冬の区切りは、どれも 2 つ以上の資料が同じ節気で言っている。 */
export const KOYOMI_REFS = {
  nipponicaSummer: "日本大百科全書（ニッポニカ）「夏」：初夏＝立夏から芒種の前日、仲夏＝芒種から小暑の前日、晩夏＝小暑から立秋の前日（三夏）",
  nipponicaWinter: "日本大百科全書（ニッポニカ）「冬」：初冬＝立冬から大雪の前日、仲冬＝大雪から小寒の前日、晩冬＝小寒から立春の前日（三冬）",
  nipponicaSpring: "日本大百科全書（ニッポニカ）「春」：立春から立夏の前日まで、初春・仲春・晩春を三春という（区切りの節気は書いていない）",
  kigosai: "季語と歳時記（季語・歳時記の会）https://kigosai.sub.jp/kigoken3.html：初春＝立春から啓蟄の前日、仲春＝啓蟄から清明の前日、晩春＝清明から立夏の前日（初夏〜晩夏も同じ形）",
  tenki: "日本気象協会 tenki.jp 2022-10-17「初秋は“涼”、仲秋は“冷”、晩秋は“寒”」：初秋＝立秋から白露の前日、仲秋＝白露から寒露の前日、晩秋＝寒露から立冬の前日",
  origami: "季語の一覧（origamijapan.net）：12 の呼び名すべてを同じ節気で区切る（補い）",
} as const;

/**
 * 細かい季節の 12 の呼び名。from の節気の日から、次の呼び名の from の節気の前の日まで。
 * 春夏秋冬の始まりは立春・立夏・立秋・立冬（四立）。並びは 1 年の順（晩冬は小寒から、立春の前の日まで）。
 * caution：言葉にするときに読み違えられやすい点（調べて分かったこと。言葉の層で扱う）。
 * 別の区切り：改訂新版 世界大百科事典は、天候による日本の細かい季節（例：初夏 5/22〜6/10、晩夏 8/8〜8/20）を載せている。暦の区切りとは別の物なので、ここでは使わない。
 */
export const KOYOMI_PARTS = [
  { name: "晩冬", season: "冬", part: "晩", from: "shokan", refs: ["nipponicaWinter", "origami"] },
  { name: "初春", season: "春", part: "初", from: "risshun", refs: ["kigosai", "nipponicaSpring", "origami"],
    caution: "「はつはる」と読むと新年・正月の意味（デジタル大辞泉・日本国語大辞典、季語は新年）" },
  { name: "仲春", season: "春", part: "仲", from: "keichitsu", refs: ["kigosai", "origami"] },
  { name: "晩春", season: "春", part: "晩", from: "seimei", refs: ["kigosai", "origami"] },
  { name: "初夏", season: "夏", part: "初", from: "rikka", refs: ["nipponicaSummer", "kigosai", "origami"] },
  { name: "仲夏", season: "夏", part: "仲", from: "boshu", refs: ["nipponicaSummer", "kigosai", "origami"] },
  { name: "晩夏", season: "夏", part: "晩", from: "shousho", refs: ["nipponicaSummer", "kigosai", "origami"] },
  { name: "初秋", season: "秋", part: "初", from: "risshu", refs: ["tenki", "origami"] },
  { name: "仲秋", season: "秋", part: "仲", from: "hakuro", refs: ["tenki", "origami"],
    caution: "「中秋」（旧暦 8 月 15 日、中秋の名月）とは別の言葉" },
  { name: "晩秋", season: "秋", part: "晩", from: "kanro", refs: ["tenki", "origami"],
    caution: "ふだんの言い方では 11 月〜12 月初めを指すこともある（ウィクショナリー）。暦では寒露から立冬の前日（10 月上旬〜11 月上旬）" },
  { name: "初冬", season: "冬", part: "初", from: "rittou", refs: ["nipponicaWinter", "origami"] },
  { name: "仲冬", season: "冬", part: "仲", from: "taisetsu", refs: ["nipponicaWinter", "origami"] },
] as const satisfies readonly {
  name: string; season: SeasonName; part: KoyomiPart; from: SolarTermId; refs: readonly (keyof typeof KOYOMI_REFS)[]; caution?: string;
}[];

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
