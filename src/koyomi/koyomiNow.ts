// ヘッダの下の 1 行の暦（12/21 渡辺さん「ここあたりに暦のカレンダーを」）と、暦のカレンダーの 1 年のます。
// 暦だけで、気象の値も演算も読まない。暦の季節の正本は shared/koyomiSeason.ts、節気の日は shared/solarTerms.ts。
// 暦の季節を言うときは、節気の名前か「暦の上では」を付ける（koyomiSeason.ts の棲み分け）。
import { type KoyomiSeason, koyomiSeasonOf } from "../../shared/koyomiSeason";
import { type SeasonName, seasonOf } from "../../shared/seasonCalendar";
import { NAOJ_SOLAR_TERMS, SOLAR_TERMS, type SolarTermMoment, solarTermOf } from "../../shared/solarTerms";

export type KoyomiNow =
  | {
      kind: "ok";
      /** いまの節気（その日を含む節気の期間の始まり）。 */
      term: SolarTermMoment;
      /** 今日が節気の日か。 */
      onDay: boolean;
      /** 次の節気（日付が決まらない年は null）。 */
      next: SolarTermMoment | null;
      /** その次の節気（前後の節気の線の右の端。日付が決まらない年は null）。 */
      after: SolarTermMoment | null;
      season: Extract<KoyomiSeason, { kind: "ok" }>;
    }
  | { kind: "none" };

/** その年とその前の年の節気を日付の順に（日付を決められない節気があれば null）。 */
function termsAround(year: number): SolarTermMoment[] | null {
  const out: SolarTermMoment[] = [];
  for (const y of [year - 1, year, year + 1])
    for (const t of SOLAR_TERMS) {
      const m = solarTermOf(y, t.id);
      if (m == null) return null;
      out.push(m);
    }
  return out;
}

/** その日の節気と暦の季節。日付を決められないとき・計算できないときは none（言わない）。 */
export function koyomiNow(date: string): KoyomiNow {
  const season = koyomiSeasonOf(date);
  if (season.kind !== "ok") return { kind: "none" };
  const list = termsAround(+date.slice(0, 4));
  if (!list) return { kind: "none" };
  let cur = -1;
  for (let i = 0; i < list.length; i++) if (list[i].approx <= date) cur = i;
  if (cur < 0 || cur + 2 >= list.length) return { kind: "none" };
  const term = list[cur];
  // いまの節気の日が決まらない（0 時の近くの計算）ときは言わない。次の節気は決まらなければ添えない。
  if (term.date == null) return { kind: "none" };
  const next = list[cur + 1].date == null ? null : list[cur + 1];
  const after = next && list[cur + 2].date != null ? list[cur + 2] : null;
  return { kind: "ok", term, onDay: term.date === date, next, after, season };
}

/** 暦のカレンダーに出せる年（暦要項の表がある年だけ。計算の年は 0 時の近くで日付が決まらないことがあるので出さない）。 */
export const CALENDAR_YEARS: readonly number[] = Object.keys(NAOJ_SOLAR_TERMS).map(Number).sort((a, b) => a - b);

export type KoyomiDay = {
  date: string;
  /** 暦の季節（四立で区切る）と気象の季節（気象庁の 3 か月）。 */
  koyomi: SeasonName;
  meteo: SeasonName;
  /** その日が節気の日なら、その名前と時刻（中央標準時、暦要項）。 */
  term: string | null;
  termAt: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** 1 年の月ごとのます（表のある年だけ。無ければ null）。暦の季節は立春・立夏・立秋・立冬の日から切り替わる。 */
export function koyomiYear(year: number): KoyomiDay[][] | null {
  const row = NAOJ_SOLAR_TERMS[year];
  if (!row) return null;
  const termOn = new Map<string, { ja: string; at: string }>();
  SOLAR_TERMS.forEach((t, i) => termOn.set(`${year}-${row[i].slice(0, 5)}`, { ja: t.ja, at: row[i].slice(6) }));
  const at = (id: string) => `${year}-${row[SOLAR_TERMS.findIndex((t) => t.id === id)].slice(0, 5)}`;
  const risshun = at("risshun"), rikka = at("rikka"), risshu = at("risshu"), rittou = at("rittou");
  const koyomiOf = (d: string): SeasonName =>
    d < risshun ? "冬" : d < rikka ? "春" : d < risshu ? "夏" : d < rittou ? "秋" : "冬";
  return Array.from({ length: 12 }, (_, mi) =>
    Array.from({ length: daysIn(year, mi + 1) }, (_, di) => {
      const date = `${year}-${pad(mi + 1)}-${pad(di + 1)}`;
      return { date, koyomi: koyomiOf(date), meteo: seasonOf(date).name, term: termOn.get(date)?.ja ?? null, termAt: termOn.get(date)?.at ?? null };
    }),
  );
}

/** その年の 24 の節気（表の年だけ）。 */
export function termsOfYear(year: number): { ja: string; date: string; at: string }[] | null {
  const row = NAOJ_SOLAR_TERMS[year];
  if (!row) return null;
  return SOLAR_TERMS.map((t, i) => ({ ja: t.ja, date: `${year}-${row[i].slice(0, 5)}`, at: row[i].slice(6) }));
}


/** 四季の始まりの節気（四立）。暦の季節はこの日から。 */
export const SEASON_START_TERM: Record<SeasonName, { id: "risshun" | "rikka" | "risshu" | "rittou"; ja: string; meteoMonth: number }> = {
  春: { id: "risshun", ja: "立春", meteoMonth: 3 },
  夏: { id: "rikka", ja: "立夏", meteoMonth: 6 },
  秋: { id: "risshu", ja: "立秋", meteoMonth: 9 },
  冬: { id: "rittou", ja: "立冬", meteoMonth: 12 },
};

/**
 * 四立の意味（12/21 渡辺さん「違いを知らせるのではなく、違いの意味を伝える」）。暦の季節が先に来る日の吹き出しに添える。
 * 言うのは暦の定義だけ（四立は太陽の通り道＝黄道の上で、二至二分のちょうど間：視黄経 315°・45°・135°・225°）。
 * その日の気温や自然の様子は、ここからは言わない（言うなら観測・平年値の根拠が要る）。
 */
export const SEASON_START_MEANING: Record<SeasonName, string> = {
  春: "立春は暖かくなった日ではなく、太陽の一年の動きをもとに、冬至と春分のちょうど間に置いた春の始まりです。",
  夏: "立夏は暑くなった日ではなく、太陽の一年の動きをもとに、春分と夏至のちょうど間に置いた夏の始まりです。",
  秋: "立秋は涼しくなった日ではなく、太陽の一年の動きをもとに、夏至と秋分のちょうど間に置いた秋の始まりです。",
  冬: "立冬は寒くなった日ではなく、太陽の一年の動きをもとに、秋分と冬至のちょうど間に置いた冬の始まりです。",
};

const SEASON_ORDER: SeasonName[] = ["春", "夏", "秋", "冬"];

/** その年の四季の始まり：暦（四立）と気象（3・6・9・12 月の 1 日）と、暦が何日早いか（表の年だけ）。 */
export function seasonStarts(year: number): { season: SeasonName; term: string; koyomi: string; meteo: string; ahead: number }[] | null {
  const row = NAOJ_SOLAR_TERMS[year];
  if (!row) return null;
  return SEASON_ORDER.map((season) => {
    const s = SEASON_START_TERM[season];
    const koyomi = `${year}-${row[SOLAR_TERMS.findIndex((t) => t.id === s.id)].slice(0, 5)}`;
    const meteo = `${year}-${pad(s.meteoMonth)}-01`;
    return { season, term: s.ja, koyomi, meteo, ahead: (Date.parse(meteo) - Date.parse(koyomi)) / 86_400_000 };
  });
}

/** 気象の季節の最後の日（3 か月の終わり）。 */
export function meteoSeasonEnd(date: string): string {
  const s = seasonOf(date);
  const endMonth0 = s.startMonth - 1 + 3; // 0 始まりの、次の季節の初めの月
  const y = s.startYear + (endMonth0 >= 12 ? 1 : 0);
  const m = endMonth0 % 12;
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
