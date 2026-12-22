// 天気の id（2026-12-22 渡辺さん「天気の正本化」「取得された値は一度 id に変換され、アプリはそのコードを利用する」）。
//
// 天気は出どころごとに書き方が違う：気象庁の予報は番号（100 晴…）、Open-Meteo は WMO の番号（0 快晴…）、アメダスは別の番号
// （0 晴れ…）、気象庁の天気概況は番号の無い文（「曇一時雨、雷を伴う」）。ここで 1 度だけアプリの id に直し、絵・空・数え・
// 比べ・言葉の分け方は、この id だけを読む（文を自分で読まない。見張りは test/ids/no-source-reading.test.ts）。
//
// 形：空の様子（SkyId）を、「のち」で区切った段に並べる。段ごとに主の空と、時々・一時で入る従。文に添えられた「雷を伴う」
// 「あられを伴う」は also。id の文字はこの形をそのまま書いたもの：
//   曇一時雨後晴、雷を伴う → cloudy^rain>sunny+thunder（~ 時々、^ 一時、> のち、+ を伴う）
// 元の文は行（row.weather・row.dayWeather・raw）に残し、id は表を直せば過ぎた日の分も直る。読めない文は推測せず null（分からない）。

import { weatherWords } from "../weatherWords";

/** 天気の絵の種類（src/ui/WeatherIcon.tsx が描き分ける 8 つ）。id の細かさは、少なくともこれを区別できる（12/22 渡辺さん）。 */
export type WeatherPicture = "sun" | "sunCloud" | "cloud" | "sunRain" | "rain" | "snow" | "fog" | "thunder";
/** 大きな分け方：晴れ・くもり・霧のなかま・雨・雪・雷。 */
export type SkyFamily = "sun" | "cloud" | "mist" | "rain" | "snow" | "thunder";

/**
 * 悪さ（時間帯の印で悪いものを優先して出す。12/3 渡辺さん）：6 雷 ＞ 5 ひょう・あられ ＞ 4 雪のなかま ＞ 3 雨のなかま
 * ＞ 2 霧のなかま ＞ 1 曇 ＞ 0 晴。
 */
const FAMILY_BAD: Record<SkyFamily, number> = { sun: 0, cloud: 1, mist: 2, rain: 3, snow: 4, thunder: 6 };

interface SkyRow {
  /** 画面の言葉（取得元に依らない）。 */
  name: string;
  family: SkyFamily;
  /** ひょう・あられの悪さ（ほかは FAMILY_BAD）。 */
  bad?: 5;
  /** name のほかの、出どころの書き方。name にもここにも無い言葉は読めない。 */
  words?: readonly string[];
  /** 強い雨（絵に「大」の印）。 */
  heavy?: true;
  /** 雨か雪か決まらない（雪の絵。雨としても数える）。 */
  rainToo?: true;
}

const SKY = {
  clear: { name: "快晴", family: "sun" },
  sunny: { name: "晴れ", family: "sun", words: ["晴"] },
  thin: { name: "薄曇り", family: "cloud", words: ["薄曇"] },
  cloudy: { name: "曇り", family: "cloud", words: ["くもり", "曇"] },
  mist: { name: "もや", family: "mist" },
  haze: { name: "煙霧", family: "mist" },
  dustHaze: { name: "ちり煙霧", family: "mist" },
  fog: { name: "霧", family: "mist" },
  drizzle: { name: "霧雨", family: "rain" },
  freezingDrizzle: { name: "着氷性の霧雨", family: "rain" },
  fogOrDrizzle: { name: "霧か霧雨", family: "rain" },
  shower: { name: "にわか雨", family: "rain", words: ["しゅう雨"] },
  // 自動観測の区分。にわか雨と言い切れない（止み間のある雨も入る）ので、別の id にする。
  showerOrBreaks: { name: "にわか雨か止み間のある雨", family: "rain", words: ["しゅう雨または止み間のある雨"] },
  rain: { name: "雨", family: "rain" },
  heavyRain: { name: "大雨", family: "rain", heavy: true },
  rainstorm: { name: "暴風雨", family: "rain" },
  freezingRain: { name: "着氷性の雨", family: "rain" },
  icePellets: { name: "凍雨", family: "rain" },
  precip: { name: "降水", family: "rain" },
  rainOrSnow: { name: "雨か雪", family: "snow", rainToo: true },
  snowOrRain: { name: "雪か雨", family: "snow", rainToo: true },
  drizzleOrSnowGrains: { name: "霧雨か霧雪", family: "snow", rainToo: true },
  sleet: { name: "みぞれ", family: "snow" },
  snowShower: { name: "にわか雪", family: "snow", words: ["しゅう雪"] },
  snowShowerOrBreaks: { name: "にわか雪か止み間のある雪", family: "snow", words: ["しゅう雪または止み間のある雪"] },
  snow: { name: "雪", family: "snow" },
  heavySnow: { name: "大雪", family: "snow" },
  snowstorm: { name: "暴風雪", family: "snow" },
  galeSnow: { name: "風雪強い", family: "snow" },
  blowingSnow: { name: "ふぶき", family: "snow" },
  snowGrains: { name: "霧雪", family: "snow" },
  iceCrystals: { name: "細氷", family: "snow" },
  graupel: { name: "あられ", family: "rain", bad: 5 },
  hail: { name: "ひょう", family: "rain", bad: 5 },
  thunderRain: { name: "雷雨", family: "thunder", rainToo: true },
  rainOrThunder: { name: "雨か雷雨", family: "thunder", rainToo: true },
  thunder: { name: "雷", family: "thunder", words: ["雷電"] },
} as const satisfies Record<string, SkyRow>;

/** 空の様子の id。 */
export type SkyId = keyof typeof SKY;
export const SKY_IDS = Object.keys(SKY) as SkyId[];
const at = (id: SkyId): SkyRow => SKY[id];
/** 空の様子の言葉（画面の書き方）。 */
export const skyName = (id: SkyId): string => at(id).name;

/** 従の入り方：時々・一時。 */
export type Turn = "often" | "once";
export interface WeatherStep {
  main: SkyId;
  subs: readonly { sky: SkyId; turn: Turn }[];
}
export interface Weather {
  /** 形をそのまま書いた文字。同じ天気はいつも同じ id。 */
  id: string;
  /** 「のち」で区切った段（1 つ以上）。 */
  steps: readonly WeatherStep[];
  /** 画面の言葉（「曇り一時雨のち晴れ」）。id の名前だけで作るので、取得元で言い方が変わらない。時刻・場所の言い方（「昼頃から」）が
   * 元の文にあり、id に入らないときだけ、元の文の書き方をそろえたもの（weatherWords）。 */
  words: string;
  /** 「〜を伴う」で添えられた空の様子（雷・みぞれ・あられ・霧…）と激しい雨。 */
  also: readonly SkyId[];
}

// ---- 文 → id -------------------------------------------------------------------------------------------------------

const WORDS = new Map<string, SkyId>(SKY_IDS.flatMap((id) => [at(id).name, ...(at(id).words ?? [])].map((w) => [w, id] as const)));
const skyOfWord = (w: string): SkyId | null => WORDS.get(w) ?? null;

/**
 * 気象庁の番号の表にある、時刻・場所の言い方。「昼頃から・夜は」は後の天気に移ること、「朝夕・明け方・山沿い・海上海岸」は一部の時間・
 * 場所だけのことなので、のち・一時と同じ形にする（くわしい時刻は元の文に残る）。「午後」の「後」を区切りと読まないよう、先に直す。
 */
const plain = (t: string) => t.replace(/[\s　\u200b]/g, "").replace(/のち/g, "後");
const unify = (t: string) =>
  t
    .replace(/(昼頃から|夕方から|午後は|夜は)/g, "後")
    .replace(/^朝の内/, "")
    .replace(/(?:朝夕|朝晩|朝の内|明け方|夕方|日中|山沿い|海上海岸は)(一時|時々)?/g, (_, turn = "一時") => turn);

const TURN: Record<Turn, string> = { often: "時々", once: "一時" };
/** id の形 → 画面の言葉。段の主が前の段と同じなら繰り返さない（「曇りのち時々雨」）。 */
function nameOf(steps: readonly WeatherStep[], also: readonly SkyId[]): string {
  const body = steps.map((s, i) => (i > 0 && s.subs.length && s.main === steps[i - 1]!.main ? "" : skyName(s.main)) + s.subs.map((x) => TURN[x.turn] + skyName(x.sky)).join("")).join("のち");
  return also.length ? `${body}、${also.map(skyName).join("・")}を伴う` : body;
}

/** 文を読む。知らない言葉が 1 つでもあれば null（一部だけ読んだ答えを、分かったように出さない）。 */
function parse(text: string): Weather | null {
  const src = plain(text);
  const read = unify(src);
  let dropped = read !== src; // id に入らない言い方があったか（あれば画面の言葉は元の文から）
  const [body, ...tails] = read.split(/、|で(?=[^、]+を伴う)|所により/);
  const also: SkyId[] = [];
  // 添え書き：「〜を伴う」の空の様子（雷・みぞれ・あられ・霧…。いくつでも）と「激しく降る」。ほかの添え書き（暴風を伴う…）は天気の種類ではない。
  for (const tail of tails) {
    if (/激しく降る/.test(tail)) also.push("heavyRain");
    const with_ = /^(.+)を伴う$/.exec(tail)?.[1];
    for (const w of (with_ ?? tail).split(/[・と]/)) {
      const sky = skyOfWord(w);
      if (sky) also.push(sky);
      else dropped = true;
    }
    if (!with_) dropped = true;
  }
  const steps: { main: SkyId; subs: { sky: SkyId; turn: Turn }[] }[] = [];
  for (const part of body!.split("後")) {
    const [head, ...rest] = part.split(/(時々|一時)/);
    const main = head ? skyOfWord(head) : (steps.at(-1)?.main ?? null); // 「曇後時々雨」：区切りの頭が時々・一時なら、主は前の段の空
    const subs: { sky: SkyId; turn: Turn }[] = [];
    for (let i = 0; i < rest.length; i += 2) {
      const word = rest[i + 1]!;
      if (/^(止む|止み間)/.test(word)) {
        dropped = true; // 止む時間は空の様子ではない
        continue;
      }
      if (/^(強く|激しく)降る$/.test(word)) {
        if (main && at(main).family === "rain") also.push("heavyRain");
        dropped = true;
        continue;
      }
      const sky = skyOfWord(word);
      if (!sky) return null;
      subs.push({ sky, turn: rest[i] === "時々" ? "often" : "once" });
    }
    if (!main) return null;
    steps.push({ main, subs });
  }
  const with_ = [...new Set(also)];
  const id = steps.map((s) => s.main + s.subs.map((x) => (x.turn === "often" ? "~" : "^") + x.sky).join("")).join(">") + with_.map((x) => `+${x}`).join("");
  return { id, steps, also: with_, words: dropped ? weatherWords(text)! : nameOf(steps, with_) };
}

const memo = new Map<string, Weather | null>();
/**
 * 天気の入口：行が持つ天気の文（どの取得元でも）→ id の形。番号の取得元は、番号と 1 対 1 の文を通る（番号の表は weatherCode.ts・
 * wmoWeather.ts・amedasWeather.ts、番号ぜんぶの対応は test/ids/weather-id.test.ts が固定する）。無い・読めない文は null。
 */
export function weatherOf(text: unknown): Weather | null {
  if (typeof text !== "string" || !text.trim()) return null;
  let w = memo.get(text);
  if (w === undefined) memo.set(text, (w = parse(text)));
  return w;
}
/** 空の様子 1 つだけの天気。 */
export const plainWeather = (sky: SkyId): Weather => ({ id: sky, steps: [{ main: sky, subs: [] }], also: [], words: skyName(sky) });

// ---- id → 分け方（絵・空・比べ・悪さは、ここの問いだけで決める） ---------------------------------------------------

const all = (w: Weather): SkyId[] => [...w.steps.flatMap((s) => [s.main, ...s.subs.map((x) => x.sky)]), ...w.also];
/** 初めの空（その日・その時間の主）。 */
export const leadSky = (w: Weather): SkyId => w.steps[0]!.main;
const fam = (id: SkyId): SkyFamily => at(id).family;
const badOf = (id: SkyId): number => at(id).bad ?? FAMILY_BAD[fam(id)];
const has = (w: Weather, f: SkyFamily): boolean => all(w).some((x) => fam(x) === f);
/** 降るものか、雷。 */
export const isWetSky = (id: SkyId): boolean => ["rain", "snow", "thunder"].includes(fam(id));
const isRain = (id: SkyId): boolean => fam(id) === "rain" || !!at(id).rainToo;
const isThunder = (id: SkyId): boolean => fam(id) === "thunder";
/** 雨のなかま（雨か雪か決まらないもの・雷雨も）がどこかに入るか。 */
export const anyRain = (w: Weather): boolean => all(w).some(isRain);
/** 雪のなかま（みぞれ・細氷・雨か雪も）か。 */
export const isSnowSky = (id: SkyId): boolean => fam(id) === "snow";
/** 雨・雪・雷がどこかに入るか。 */
export const anyWet = (w: Weather): boolean => all(w).some(isWetSky);
export const anySun = (w: Weather): boolean => has(w, "sun");
/** 天気の悪さ（入っている空のうち、いちばん悪いもの）。 */
export const weatherBadness = (w: Weather): number => Math.max(...all(w).map(badOf));

/** 1 枚の絵。雷があれば雷、あとは初めの空で決め、晴れと雨・晴れと曇りが混ざる日は 2 つの入った絵。 */
export function pictureOf(w: Weather): WeatherPicture {
  const lead = leadSky(w);
  if (has(w, "thunder")) return "thunder";
  if (fam(lead) === "snow") return "snow";
  const rain = all(w).some(isRain);
  if ((isRain(lead) && anySun(w)) || (fam(lead) === "sun" && rain)) return "sunRain"; // 晴れ間のある雨（#171）
  if (isRain(lead)) return "rain";
  if (fam(lead) === "mist") return lead === "mist" ? "cloud" : "fog";
  if (fam(lead) === "sun") return has(w, "cloud") ? "sunCloud" : "sun";
  return anySun(w) ? "sunCloud" : "cloud";
}

/** 晴れ系・くもり系・雨系（初めの空で決める）。もやは雲の様子を言わないので分けない。 */
export function weatherGroupOf(w: Weather | null): "sun" | "cloud" | "rain" | null {
  if (!w) return null;
  const lead = leadSky(w);
  if (isWetSky(lead)) return "rain";
  if (fam(lead) === "sun") return "sun";
  return lead === "mist" ? (anyWet(w) ? "rain" : null) : "cloud";
}

/** 雲で月や星が見えにくいか（晴れの入らない曇り・霧・雨・雪・雷）。「曇時々晴」は見える時間があるので入れない。 */
export const hidesSky = (w: Weather | null): boolean => !!w && !anySun(w) && all(w).some((x) => x !== "mist");

/** 空の絵の雲の種類。初めの空が主、あとは一部の時間（晴一時雨は、晴れの空ににわか雨）。霧は霧のまま（曇りに換算しない）。 */
export type SkyKind = "clear" | "partly" | "showers" | "cloudy" | "rain" | "snow" | "fog";
export function skyKindOf(w: Weather | null): SkyKind | null {
  if (!w) return null;
  const [lead, ...rest] = all(w) as [SkyId, ...SkyId[]];
  const wet = rest.some(isWetSky);
  if (fam(lead) === "snow") return "snow";
  if (isWetSky(lead)) return "rain";
  if (fam(lead) === "sun") return wet ? "showers" : rest.some((x) => fam(x) === "cloud") ? "partly" : "clear";
  if (fam(lead) === "cloud") return !wet && rest.some((x) => fam(x) === "sun") ? "partly" : "cloudy";
  return lead === "mist" ? (wet ? "rain" : null) : "fog";
}

/** 合成の絵の 1 つの区切り：主の空と、時々・一時で入る従（いちばん悪いもの 1 つ）。 */
export interface WxSeg {
  main: SkyId;
  sub?: SkyId;
}
/**
 * 1 日のまとめと日の予報の、合成の絵の形（2026-12-03 渡辺さん。時間帯には使わない）。段が 4 つ以上なら、最初・間でいちばん悪いもの・
 * 最後の 3 つ（omitted：間を省いた）。雷・大雨は印で添える（絵に雷が出ていれば雷の印は付けない）。
 */
export function compoundOf(w: Weather | null): { segs: WxSeg[]; omitted: boolean; thunder: boolean; heavy: boolean } {
  if (!w) return { segs: [], omitted: false, thunder: false, heavy: false };
  const bad = (s: WxSeg) => Math.max(badOf(s.main), s.sub ? badOf(s.sub) : 0);
  const raw = w.steps.map(({ main, subs }): WxSeg => {
    const sub = subs.map((x) => x.sky).reduce<SkyId | undefined>((best, x) => (best == null || badOf(x) > badOf(best) ? x : best), undefined);
    return sub && sub !== main ? { main, sub } : { main };
  });
  const omitted = raw.length > 3;
  const segs = omitted ? [raw[0]!, raw.slice(1, -1).reduce((best, s) => (bad(s) > bad(best) ? s : best)), raw.at(-1)!] : raw;
  const drawn = segs.some((s) => isThunder(s.main) || (s.sub != null && isThunder(s.sub)));
  return { segs, omitted, thunder: has(w, "thunder") && !drawn, heavy: all(w).some((x) => !!at(x).heavy) };
}
