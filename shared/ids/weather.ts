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

/**
 * 空の様子の表：大きな分け方ごとに、id → 「画面の言葉|出どころの書き方|…」。はじめの言葉が画面の言葉（取得元に依らない）で、
 * ここに無い言葉は読めない。最初に読む JS に入るので、短い形で持つ。
 */
const SKY = {
  sun: { clear: "快晴", sunny: "晴れ|晴" },
  cloud: { thin: "薄曇り|薄曇", cloudy: "曇り|くもり|曇" },
  mist: { mist: "もや", haze: "煙霧", dustHaze: "ちり煙霧", dustStorm: "砂じん嵐", fog: "霧" },
  rain: {
    drizzle: "霧雨",
    freezingDrizzle: "着氷性の霧雨",
    fogOrDrizzle: "霧か霧雨",
    shower: "にわか雨",
    // 自動観測の区分。にわか雨と言い切れない（止み間のある雨も入る）ので、別の id にする。
    showerOrBreaks: "にわか雨か止み間のある雨",
    rain: "雨",
    strongRain: "強い雨",
    heavyRain: "大雨",
    // 気象庁の番号 308「雨で暴風を伴う」は、観測の「暴風雨」と同じ天気（英語は RAINSTORM）。
    rainstorm: "暴風雨|雨で暴風を伴う|雨、暴風を伴う",
    freezingRain: "着氷性の雨",
    icePellets: "凍雨",
    precip: "降水",
    graupel: "あられ",
    hail: "ひょう",
  },
  snow: {
    rainOrSnow: "雨か雪",
    snowOrRain: "雪か雨",
    drizzleOrSnowGrains: "霧雨か霧雪",
    sleet: "みぞれ",
    snowShower: "にわか雪",
    snowShowerOrBreaks: "にわか雪か止み間のある雪",
    snow: "雪",
    heavySnow: "大雪",
    snowstorm: "暴風雪",
    galeSnow: "風雪強い",
    blowingSnow: "ふぶき",
    highDriftingSnow: "高い地ふぶき",
    snowGrains: "霧雪",
    iceCrystals: "細氷",
  },
  thunder: { thunderRain: "雷雨", rainOrThunder: "雨か雷雨", thunder: "雷|雷電|雷鳴" },
} as const satisfies Record<SkyFamily, Record<string, string>>;

/** 空の様子の id。 */
export type SkyId = { [F in SkyFamily]: keyof (typeof SKY)[F] }[SkyFamily];
/** ひょう・あられ：悪さ 5（ほかは FAMILY_BAD）。 */
const ICE: readonly SkyId[] = ["graupel", "hail"];
/** 強い雨・大雨：絵に「大」の印。気象庁の用語では別の言葉なので、id は分ける。 */
const HEAVY: readonly SkyId[] = ["strongRain", "heavyRain"];
/** 雪・雷のなかまで、雨としても数えるもの（雨か雪か決まらない・雷雨）。 */
const RAIN_TOO: readonly SkyId[] = ["rainOrSnow", "snowOrRain", "drizzleOrSnowGrains", "thunderRain", "rainOrThunder"];

const FAMILY = new Map<SkyId, SkyFamily>();
const NAME = new Map<SkyId, string>();
const WORDS = new Map<string, SkyId>();
for (const [family, rows] of Object.entries(SKY) as [SkyFamily, Record<SkyId, string>][])
  for (const [id, words] of Object.entries(rows) as [SkyId, string][]) {
    FAMILY.set(id, family);
    for (const w of words.split("|")) WORDS.set(w, id);
    NAME.set(id, words.split("|")[0]!);
  }
export const SKY_IDS: readonly SkyId[] = [...NAME.keys()];
/** 大きな分け方。 */
export const familyOf = (id: SkyId): SkyFamily => FAMILY.get(id)!;
/** 空の様子の言葉（画面の書き方）。 */
export const skyName = (id: SkyId): string => NAME.get(id)!;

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

const skyOfWord = (w: string): SkyId | null => WORDS.get(w) ?? null;

/**
 * 気象庁の番号の表にある、時刻・場所の言い方。「昼頃から・夜は」は後の天気に移ること、「朝夕・明け方」は一部の時間のことなので、のち・一時と
 * 同じ形にする（くわしい時刻は言葉に残る）。「山沿い・海上海岸は・所により」は場所の限定で、時間の一時ではないので id に入れない（言葉にだけ残す。
 * 気象庁の表も、123 晴山沿い雷雨・124 晴山沿い雪には晴の絵、231 曇海上海岸は霧か霧雨には曇の絵を当てている）。「午後」の「後」を区切りと読まないよう、先に直す。
 */
/** 空白と、言い方だけの違い（のち＝後、しゅう雨＝にわか雨、または＝か）をそろえる。 */
const plain = (t: string) => t.replace(/[\s　\u200b]/g, "").replace(/のち/g, "後").replace(/しゅう(?=[雨雪])/g, "にわか").replace(/または/g, "か");
const unify = (t: string) =>
  t
    .replace(/(昼頃から|夕方から|午後は|夜は)/g, "後")
    .replace(/^朝の内/, "")
    .replace(/(時々|一時|、)(止む|止み間[^後、]*|(強く|激しく)降る)/g, "") // 止む時間は空の様子ではない。強い雨は parse が also に入れる
    .replace(/、?(?:山沿い|海上海岸は|所により).*$/, "")
    .replace(/(?:朝夕|朝晩|朝の内|明け方|夕方|日中)(一時|時々)?/g, (_, turn = "一時") => turn);

const TURN: Record<Turn, string> = { often: "時々", once: "一時" };
/** id の形 → 画面の言葉。段の主が前の段と同じなら繰り返さない（「曇りのち時々雨」）。 */
function nameOf(steps: readonly WeatherStep[], also: readonly SkyId[]): string {
  const body = steps.map((s, i) => (i > 0 && s.subs.length && s.main === steps[i - 1]!.main ? "" : skyName(s.main)) + s.subs.map((x) => TURN[x.turn] + skyName(x.sky)).join("")).join("のち");
  return also.length ? `${body}、${also.map(skyName).join("・")}を伴う` : body;
}

/** 文を読む。知らない言葉が 1 つでもあれば null（一部だけ読んだ答えを、分かったように出さない）。 */
function parse(text: string): Weather | null {
  const src = plain(text);
  const whole = skyOfWord(src);
  if (whole) return plainWeather(whole);
  const read = unify(src);
  let dropped = read !== src; // id に入らない言い方があったか（あれば画面の言葉は元の文から）
  const [body, ...tails] = read.split(/、|で(?=[^、]+を伴う)/);
  const also: SkyId[] = /雨[^雪後]*(強く|激しく)降る/.test(src) ? ["strongRain"] : [];
  // 添え書き：「〜を伴う」の空の様子（雷・みぞれ・あられ・霧…。いくつでも）と、強い雨。大風・暴風は風のことで、空の様子ではない（言葉にだけ残す）。
  for (const tail of tails) {
    for (const w of (/^(.+)を伴う$/.exec(tail)?.[1] ?? "").split(/[・と]/)) {
      const sky = skyOfWord(w);
      if (sky) also.push(sky);
      else if (w === "大風" || w === "暴風") dropped = true;
      else return null;
    }
  }
  const steps: { main: SkyId; subs: { sky: SkyId; turn: Turn }[] }[] = [];
  for (const part of body!.split("後")) {
    const [head, ...rest] = part.split(/(時々|一時)/);
    const main = head ? skyOfWord(head) : rest.length ? (steps.at(-1)?.main ?? null) : null; // 「曇後時々雨」：区切りの頭が時々・一時なら、主は前の段の空。「後」で終わる文は読めない
    const subs: { sky: SkyId; turn: Turn }[] = [];
    for (let i = 0; i < rest.length; i += 2) {
      const sky = skyOfWord(rest[i + 1]!);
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

/** 入っている空ぜんぶ（はじめが、初めの空）。 */
export const skiesOf = (w: Weather): SkyId[] => [...w.steps.flatMap((s) => [s.main, ...s.subs.map((x) => x.sky)]), ...w.also];
/** 初めの空（その日・その時間の主）。 */
export const leadSky = (w: Weather): SkyId => w.steps[0]!.main;
const badOf = (id: SkyId): number => ICE.includes(id) ? 5 : FAMILY_BAD[familyOf(id)];
const has = (w: Weather, f: SkyFamily): boolean => skiesOf(w).some((x) => familyOf(x) === f);
/** 降るものか、雷。 */
export const isWetSky = (id: SkyId): boolean => ["rain", "snow", "thunder"].includes(familyOf(id));
const isRain = (id: SkyId): boolean => familyOf(id) === "rain" || RAIN_TOO.includes(id);
const isThunder = (id: SkyId): boolean => familyOf(id) === "thunder";
/** 雨のなかま（雨か雪か決まらないもの・雷雨も）がどこかに入るか。 */
export const anyRain = (w: Weather): boolean => skiesOf(w).some(isRain);
/** 雪のなかま（みぞれ・細氷・雨か雪も）か。 */
export const isSnowSky = (id: SkyId): boolean => familyOf(id) === "snow";
/** 雨・雪・雷がどこかに入るか。 */
export const anyWet = (w: Weather): boolean => skiesOf(w).some(isWetSky);
export const anySun = (w: Weather): boolean => has(w, "sun");
/** 天気の悪さ（入っている空のうち、いちばん悪いもの）。 */
export const weatherBadness = (w: Weather): number => Math.max(...skiesOf(w).map(badOf));

/** 1 枚の絵。雷があれば雷、あとは初めの空で決め、晴れと雨・晴れと曇りが混ざる日は 2 つの入った絵。 */
export function pictureOf(w: Weather): WeatherPicture {
  const lead = leadSky(w);
  if (has(w, "thunder")) return "thunder";
  if (familyOf(lead) === "snow") return "snow";
  const rain = skiesOf(w).some(isRain);
  if ((isRain(lead) && anySun(w)) || (familyOf(lead) === "sun" && rain)) return "sunRain"; // 晴れ間のある雨（#171）
  if (isRain(lead)) return "rain";
  if (familyOf(lead) === "mist") return lead === "mist" ? "cloud" : "fog";
  if (familyOf(lead) === "sun") return has(w, "cloud") ? "sunCloud" : "sun";
  return anySun(w) ? "sunCloud" : "cloud";
}

/** 晴れ系・くもり系・雨系（初めの空で決める）。もやは雲の様子を言わないので分けない。 */
export function weatherGroupOf(w: Weather | null): "sun" | "cloud" | "rain" | null {
  if (!w) return null;
  const lead = leadSky(w);
  if (isWetSky(lead)) return "rain";
  if (familyOf(lead) === "sun") return "sun";
  return lead === "mist" ? (anyWet(w) ? "rain" : null) : "cloud";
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
  return { segs, omitted, thunder: has(w, "thunder") && !drawn, heavy: skiesOf(w).some((x) => HEAVY.includes(x)) };
}
