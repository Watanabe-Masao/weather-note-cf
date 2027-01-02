// 空の読みもの「冬至」（第 1 話）の記事データ。読者が読む文の正本はこのファイル。
// 第 8 版（12/21）：骨組みの 4 回目のレビュー（S01〜S41、sky-reading/冬至_骨組み_7つの役のレビュー結果_2026-12-21.md）を受けた全文の書き直し。
// 第 9 版（12/21）：第 8 版の 5 回目のレビュー（U01〜U36、sky-reading/冬至_第8版_PR1199_de17c07_7つの役のレビュー結果_2026-12-21.md）の直し。
// 第 12 版（12/21）：渡辺さんが届けた「冬至 最終原稿候補」（WT-01〜10 の直し）を合わせた。日の入りの早い日は場所で違う（半月ほど、を外す）・釣り合う「ころ」・視黄経と日本標準時・一陽来復は辞書の語義（F4）・節の頭の問いでつなぐ。
// 第 11 版（12/21）：渡辺さん「正しさを重視しすぎて楽しさを忘れてませんか？」「説明的であるという所は特に重要」を受けた全体の書き直し。
//   読んで楽しいかを第一の軸に：情景と問いから入り、「折り返し」と一陽来復で節をつなぐ。出典の名前・地点の列挙は本文に書かず印と補足へ。
//   外部の独立再レビュー（第 4 版が対象）から、南中が動く仕組みの一段（sc-27、N3 の原文）と、題の「夕暮れ」の意味（no-00）。
// 第 10 版（12/21）：第 9 版の 6 回目のレビュー（V01〜V17、sky-reading/冬至_第9版_PR1199_95c7b2c_7つの役のレビュー結果_2026-12-21.md）の直し。
// 決まり（渡辺さん 12/21 13:26 ①）：記事は地点によらない「仕組み」の話。地点の時刻の表は置かず、具体の数は札の役目。
//
// 主張の台帳：本文の 1 文ごとに kind と support を持つ（S05〜S07）。
//   - kind が「資料」「計算」「資料＋計算」の文だけが出典の印を持つ。印は文の終わりに付く。ただし同じ段落で同じ印が続く文は、続きの最後の文にだけ付ける（U04・V05、画面の側）。
//   - 「説明」（帯の約束・つなぎ・問いかけ）「情景」（場面の描写。事実を言わない）「受け取り」（書き手の受け止め、推量の形）「アプリの仕様」の文は印なしで、数字を入れない。
//   - 計算の support の id は判定（述語）の名前。値でなく「全地点・確かめる年のすべてで成り立つか」を試験が照らす
//     （test/reading/toji-facts.test.ts の PREDICATES。名前の無い判定があれば落ちる）。
//   - 資料の文は voice（事実・言い伝え・かつての事実・考え方）を持ち、本文の文末を資料の言い方より強くしない。
// 計算から出る数と言葉の範囲は TOJI_FACTS に置き、本文へは差し込む（手で打たない）。
// 文を変えるときは、科学の確かめ（守り③）を 1 回通す。

import { TOJI_MINUTES, TOJI_TITLE } from "./catalog";
import { readingTerm, type ReadingTerm } from "./readingTerm";

/** 本文で見せる冬至の日時（暦のデータから。読む日からその冬の年を選ぶ。決め方は readingTerm.ts の 1 か所）。 */
const SOLSTICE = readingTerm("toji");
/** 図と計算の文が使う冬至の日。日時を言えない年（kind: "none"）は、暦要項にあるいちばん新しい年で描く。 */
const SOLSTICE_DAY = SOLSTICE.kind === "none" ? SOLSTICE.yoko : SOLSTICE;
/** 暦要項の出典（N2）：見せる年が暦要項にあればその年、無ければ、あるいちばん新しい年。 */
const YOKO = SOLSTICE.yoko;

/** 言葉が指す日付の範囲（月-日、両端を含む）。計算の最小・最大がこの中に入るかを試験が照らす。 */
export interface WordRange {
  words: string;
  from: string;
  to: string;
}

/** 本文に差し込む数と言葉（計算か資料に照らすもの）。程度の言葉（words）も、判定の線と組でここに置き、本文へ差し込む（U11）。 */
export const TOJI_FACTS = {
  /** 計算で確かめる年（冬至の年）。どの年・どの地点でも成り立つことだけを本文に書く（S27）。 */
  years: { from: 2024, to: 2028 },
  /** 冬至の定義（N9）。 */
  eclipticDeg: 270,
  /** その年の冬至の日時（暦要項、N2）。本文に 1 か所だけ（S18）。字で書かず、暦のデータから読む。 */
  solstice: { year: SOLSTICE_DAY.year, date: SOLSTICE_DAY.date, at: SOLSTICE_DAY.at },
  /** 冬至の前日から冬至の日までの、帯の中心（日の出と日の入りのまん中）の遅れ（秒、およそ）。どの地点でも同じとみなせる差の上限（秒）。 */
  midSpeed: { sec: 30, tolerance: 0.5, spreadMax: 1, same: "ほとんど変わりません" },
  /** 12 月 5 日 → 6 日の中心の遅れ（秒、およそ）。 */
  midEarly: { md: "12-05", sec: 25, tolerance: 1 },
  /** 冬至の日をはさむ 2、3 日（前日→冬至の日、冬至の日→翌日）の昼の長さの変化（「数秒」）の上限（秒）。計算の最大は 4.9 秒。 */
  daylightNear: { days: "2、3 日", words: "数秒", max: 6 },
  /** 日の入りがいちばん早い日（夕方の折り返し）：南の地点と北の地点の言葉。all は、全地点・確かめる年（years）の計算で、いちばん早い日といちばん遅い日（四つの時期の図の帯。試験が計算と照らす）。
   * 替える手順：years か地点の一覧を替えたら、試験の判定 turn_band_all が落ちて、計算した端（「夕方 11-28〜12-11」の形）を出す。その値を all に写し、補足 no-10 の年（years から出る）と図の写しを確かめる。 */
  setTurn: { south: { words: "11 月の終わり", from: "11-21", to: "11-30" }, north: { words: "12 月 10 日", from: "12-08", to: "12-12" }, all: { from: "11-28", to: "12-11" } },
  /**
   * 折り返しの帯（setTurn.all・riseTurn.all）を計算した対象。端の値が同じでも、対象が替われば試験（turn_band_all）が落ちる。
   * stations＝地点の数、rows＝地点 × 確かめる年の組の数、probe＝計算の条件の目印（北緯 35 度・東経 135 度の 2026-12-22 の日の入り、分。地平線の定数 −0.833 度を替えると 0.1 分ほど動く）。
   */
  turnBandScope: { stations: 113, rows: 565, probe: { date: "2026-12-22", lat: 35, lon: 135, setMin: 1012.44 } },
  /** 日の出がいちばん遅い日（朝の折り返し）。 */
  riseTurn: { north: { words: "1 月の初め", from: "01-01", to: "01-10" }, south: { words: "1 月の半ば", from: "01-11", to: "01-20" }, all: { from: "01-02", to: "01-15" } },
  /** アプリの地点の南の端と北の端（緯度）。 */
  ends: { south: "石垣島", north: "稚内" },
  /** 中心と南中の差（「数秒ほど」）の上限（秒）：夕方の折り返しから朝の折り返しまで。計算の最大は 5.6 秒。 */
  midNoon: { words: "大きくても数秒ほど", max: 6 },
  /** 分に丸めた日の入りのいちばん早い分が「何日も続くことがある」：どの年も、いちばん長く続く地点でこの日数以上。 */
  roundedRun: { words: "何日も", min: 7 },
  /**
   * 平年値（気象庁、M1・M2）の日平均気温がいちばん低い日（1・2 月の日ごとの表、1991〜2020 年）。日ごとの値の写しは
   * test/reading/toji-normals.json（7 地点×1・2 月、2026-12-21 に頁を開いて写した）で、toji-normals.test.ts がそこから数え直して
   * この範囲と地点の番号を照らす（R12-02）。本文の「1 月下旬から 2 月上旬」（01-21〜02-10）に入るか、
   * 朝の折り返しのいちばん遅い日より後かを試験が照らす（U08）。
   */
  normals: {
    from: 1991,
    to: 2020,
    bottom: { words: "1 月下旬から 2 月上旬", from: "01-21", to: "02-10" },
    stations: {
      札幌: ["01-31", "02-03"],
      網走: ["02-03", "02-08"],
      東京: ["01-21", "01-22"],
      大阪: ["01-24", "02-03"],
      高知: ["01-25", "01-30"],
      那覇: ["01-26", "02-03"],
      石垣島: ["01-28", "01-31"],
    } as Record<string, readonly [string, string]>,
  },
  /** 天保暦の年（A3・H3）。1872 は H3「明治5年（1872）」から。明治 6 年＝1873 年（H3）。 */
  tenpo: { from: 1844, to: 1872, toEra: "明治 5 年", meiji6: 1873 },
  /** 暦要項を出す月（N8）。 */
  yokoMonth: 2,
} as const;

/**
 * 本文に出る、照らす相手の無い数（目録の数など）。ここにも TOJI_FACTS にも無い数が本文に出ると、数の試験が落ちる。
 * 24＝二十四節気、6＝明治 6 年、4＝帯の図の数、7＝読む目安の分（TOJI.minutes）、30＝平年値の 30 年。
 */
export const TOJI_FIXED_NUMBERS: readonly number[] = [24, 6, 4, 7, 30];

/** 帯の模式図（共通の相対時刻軸 0–100、左ほど早い時刻）。 */
export interface Band {
  before: readonly [number, number];
  after: readonly [number, number];
}

export type Kind = "資料" | "計算" | "資料＋計算" | "説明" | "情景" | "受け取り" | "アプリの仕様";
export type Voice = "事実" | "言い伝え" | "かつての事実" | "考え方";

/** 1 つの支え。資料なら出典の ID と、原文のままの quote か、言い換えの gist（U18）。計算なら判定の名前、仕様なら照らす試験の名前。 */
export type Support =
  | { type: "資料"; id: string; role: "定義" | "考え方" | "値" | "日付" | "範囲" | "向き" | "習わし"; quote?: string; gist?: string }
  | { type: "計算"; id: string; role: "値" | "範囲" | "向き" | "順"; note?: string }
  | { type: "仕様"; id: string };

export interface Sentence {
  id: string;
  text: string;
  kind: Kind;
  support?: readonly Support[];
  voice?: Voice;
}

export type Block =
  | { k: "p"; s: readonly Sentence[] }
  | { k: "h3"; text: string }
  | { k: "band"; label: string; band: Band; speech: string }
  | { k: "caption"; text: string }
  /** ほかのページへの 1 行（ReadingSheet の links に引く鍵）。 */
  | { k: "link"; link: "equinoxDays" }
  /**
   * 挿絵（情景の絵。史料・写真・説明の図ではない）。art は ReadingSheet が絵の URL に引く鍵、alt は読み上げの文、
   * credit は絵の下に「挿絵」と並べて出す作った人。数字も出典の印も持たない（試験が照らす）。
   */
  | { k: "art"; art: "toji-culture" | "risshun-mame" | "shunbun-botamochi" | "rikka-yunomi" | "geshi-madogiwa" | "risshu-fuurin" | "shubun-kage" | "rittou-kotatsu"; alt: string; credit: string }
  /** 節の締めの一文（受け取り）。画面では余白の中に置く「ひと息」の一文。 */
  | { k: "lead"; s: Sentence }
  /** 歌。行は文の \n で分ける。字は底本のまま（直さない）。 */
  | { k: "verse"; s: Sentence }
  /**
   * 本文の言葉を 1 枚の模式図で見せる所（marks.tsx の図）。turns＝くらしの節の「四つの時期」（夕方の折り返し・冬至・朝の折り返し・寒さの底）。
   * 折り返しの帯の端は全地点・確かめる年の計算のいちばん早い日と遅い日（TOJI_FACTS の setTurn.all・riseTurn.all）、寒さの帯は平年値の言葉の範囲（normals.bottom）。図の字は本文にある言葉だけ。数字も出典の印も持たない。
   */
  | { k: "fig"; fig: "turns" | "sunReturn" | "warmReturn" | "lastSliver" | "twelveHours" | "ninetyWindow" | "twoNineties" | "twoBands" | "tiltedEarth" | "bandsApart" | "sunPath" | "stickShadow" | "halfWay" | "heatTop" | "bandShift" | "noonYear" | "twoEnds" | "returnOrder" };

export interface Section {
  id: string;
  theme: "科学" | "こよみ" | "歴史" | "季節" | "文化" | "くらし";
  title: string;
  blocks: readonly Block[];
}

export interface Question {
  id: string;
  q: string;
  a: string;
  /** 答えが言い換えている本文の文（S08）。答えはこの文の範囲を出ない。 */
  answers: readonly string[];
}

export interface Article {
  id: string;
  series: string;
  term: string;
  /** 節気の読み（扉の小さな字）。 */
  kana: string;
  /** 節気の ID（shared/solarTerms.ts）。扉の「前後の節気」を読む。 */
  termId: "toji" | "risshun" | "shunbun" | "rikka" | "geshi" | "risshu" | "shubun" | "rittou";
  /** 季節の差し色（tokens の --season-*）。 */
  season: "spring" | "summer" | "autumn" | "winter";
  title: string;
  themes: string;
  minutes: number;
  intro: readonly Sentence[][];
  sections: readonly Section[];
  questions: readonly Question[];
  /** 計算の補足（たたむ、500 字まで、S35。立春・春分・立夏・夏至は足した段の出どころの分で 800 字まで、test/data/ の …-facts）。 */
  notes: readonly Sentence[];
  sources: readonly { id: string; name: string; url: string | null }[];
}

/** 文の終わりに出す出典の印：資料の ID と、計算なら N5。説明・受け取り・仕様の文は空。 */
export function refsOf(s: Sentence): string[] {
  const out: string[] = [];
  for (const x of s.support ?? []) {
    const id = x.type === "資料" ? x.id : x.type === "計算" ? "N5" : null;
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

const F = TOJI_FACTS;
const md = (d: string) => `${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日`;
const at = (s: string) => `${+s.slice(0, 2)} 時 ${+s.slice(3, 5)} 分`;
const day = (m: string) => `${+m.slice(0, 2)} 月 ${+m.slice(3, 5)} 日`;

const calc = (id: string, role: Extract<Support, { type: "計算" }>["role"], note?: string): Support => ({ type: "計算", id, role, ...(note ? { note } : {}) });
/** 資料の支え：原文のまま（quote）。 */
const src = (id: string, role: Extract<Support, { type: "資料" }>["role"], quote: string): Support => ({ type: "資料", id, role, quote });
/** 資料の支え：言い換え（gist）。原文の行をまだ写していないもの。 */
const gist = (id: string, role: Extract<Support, { type: "資料" }>["role"], g: string): Support => ({ type: "資料", id, role, gist: g });
/** 暦要項にまだ無い年の冬至を計算で見せるときだけ足す出典（N12）。 */
const COMPUTED_SOURCE: { id: string; name: string; url: string | null }[] =
  SOLSTICE.kind === "computed" ? [{ id: "N12", name: `Weather Note の計算（${SOLSTICE.sourceName}）。このアプリの暦の表に、${SOLSTICE.year} 年の暦要項は、まだ入っていません。`, url: null }] : [];
/**
 * 冬至の日時の 1 文（hi-06）。暦要項にある年は正式な日時、まだ無い年は「アプリの計算では…ごろ」と断り、日時を言えない年は文を出さない。
 */
export function solsticeLine(t: ReadingTerm): Sentence[] {
  if (t.kind === "none") return [];
  const when = `${t.year} 年の冬至は、${t.kind === "computed" ? "アプリの計算では " : ""}${md(t.date)}の ${at(t.at)}${t.kind === "computed" ? "ごろ" : ""}（日本時間）です。`;
  return [{ id: "hi-06", text: when, kind: "資料", voice: "事実", support: [gist(t.kind === "naoj" ? "N2" : "N12", "日付", t.quote)] }];
}
const say = (id: string, text: string): Sentence => ({ id, text, kind: "説明" });
/** 情景・問いかけの文：事実を言わない（数字も出典の印も持たない）。 */
const scene = (id: string, text: string): Sentence => ({ id, text, kind: "情景" });
const spec = (id: string, text: string, test: string): Sentence => ({ id, text, kind: "アプリの仕様", support: [{ type: "仕様", id: test }] });
const NORMAL_STATIONS = Object.keys(F.normals.stations).join("・");
const NORMAL_NORTH = "網走";
const NORMAL_SOUTH = "石垣島";
const NORMAL_COUNT = Object.keys(F.normals.stations).length;
/** 町の数の漢数字（ほかの話の「七つの町」と同じ言い方）。町の数が替わって表に無ければ、組み立てで止まる。 */
const NORMAL_COUNT_JA = (() => {
  const ja = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"][NORMAL_COUNT];
  if (!ja) throw new Error(`平年値の町の数 ${NORMAL_COUNT} を漢数字にできない`);
  return ja;
})();
const M1_BOTTOM = gist("M1", "範囲", `日平均気温の日ごとの平年値がいちばん低い日（${NORMAL_STATIONS}、1・2 月の表）`);

const ARTICLE: Article = {
  id: "sky-toji",
  series: "二十四節気を巡る　第 1 話",
  term: "冬至",
  kana: "とうじ",
  termId: "toji",
  season: "winter",
  title: TOJI_TITLE,
  themes: "科学・こよみ・歴史・季節・文化・くらし",
  minutes: TOJI_MINUTES,
  intro: [
    [scene("in-01", "冬至のころの夕方。帰り道の空が、このごろ少しだけ長く明るい気がしませんか。"), scene("in-02", "昼がいちばん短いころなのに。")],
    [
      {
        id: "in-04",
        text: "気のせいだけではありません。時計の上でも、日本では、日の入りがいちばん早い日（夕方の折り返し）は、冬至のころには、もう過ぎているのです。",
        kind: "資料",
        voice: "事実",
        support: [gist("N1", "向き", "日本では、日の入りが最も早い日は冬至より前（日の出が最も遅い日は冬至より後）")],
      },
      say("in-07", "ここでいう夕暮れは、日の入りの時刻のことです。"),
    ],
    [say("in-05", "昼がいちばん短いころに、夕方だけが先に延び始める。なぜでしょう。"), say("in-06", "かぎは、昼の「長さ」と「位置」にあります。")],
  ],
  sections: [
    {
      id: "science",
      theme: "科学",
      title: "昼は、縮みながらずれていく",
      blocks: [
        { k: "h3", text: "昼を一本の帯にしてみる" },
        {
          k: "p",
          s: [
            say("sc-01", "日の出から日の入りまでを、一本の帯にしてみましょう。"),
            say("sc-02", "左の端が日の出、右の端が日の入り、帯の長さが昼の長さです。"),
            say("sc-03", "両端のまん中を「帯の中心」と呼ぶことにします。"),
            { id: "sc-04", text: "帯の中心は、太陽が真南に来る時刻（南中）とほぼ重なります。", kind: "計算", support: [calc("mid_near_noon", "値")] },
          ],
        },
        { k: "band", label: "① 長さだけが短くなる", band: { before: [20, 80], after: [30, 70] }, speech: "帯の中心は同じ位置のまま、長さだけが短くなる。朝の端は遅く、夕方の端は早くなる。" },
        { k: "p", s: [say("sc-06", "帯が短くなると、中心から見て両端が半分ずつ縮みます。"), say("sc-07", "日の出は遅く、日の入りは早く。ここまでは思ったとおりです。")] },
        { k: "band", label: "② 位置だけが遅い方へずれる", band: { before: [12, 72], after: [24, 84] }, speech: "帯の長さは同じまま、中心が遅い方へずれる。朝の端も夕方の端も遅くなる。" },
        { k: "p", s: [say("sc-08", "では、長さはそのままで、帯ごと遅い方へずれたら？ 日の出も日の入りも、そろって遅くなります。")] },
        {
          k: "band",
          label: "③ 夕方の折り返しから冬至まで",
          band: { before: [12, 72], after: [34, 80] },
          speech: "帯は短くなり、同時に中心が遅い方へずれる。朝の端は大きく遅れ、夕方の端も少し遅れる。",
        },
        { k: "p", s: [say("sc-09", "夕方の折り返しから冬至までの空では、この二つが同時に起きています。"), say("sc-10", "帯は縮みながら、遅い方へずれていく。だから朝は大きく遅れ、夕方も少しだけ遅れるのです。")] },
        { k: "caption", text: "図はどれも説明のための模式図です。長さの変わり方も位置のずれ方も、見やすいように大きく描いています。" },
        { k: "h3", text: "中心がずれるわけ" },
        {
          k: "p",
          s: [
            {
              id: "sc-27",
              text: "太陽が真南に来てから次に真南に来るまでの間にも、地球は公転して進んでいます。そのぶん、地球はひと回りより少し余分に回らなければなりません。",
              kind: "資料",
              voice: "事実",
              support: [src("N3", "考え方", "太陽が南中してから次に南中する間にも地球は公転していますから、その分だけ360°より余計に自転する必要があります。")],
            },
            {
              id: "sc-28",
              text: "私たちの時計の 1 日は、太陽の動きをならした平均の長さです。",
              kind: "資料",
              voice: "事実",
              support: [src("N11", "定義", "そこで私たちは、太陽の速さの変動をならしてしまった平均の長さを「1日の長さ」と定義して使っているのです。")],
            },
            {
              id: "sc-12",
              text: "地球の自転軸が傾いているため、余分に回る量は季節で変わり、冬至のころは多くなります。さらにこの時期の地球は、太陽に近い所（近日点）の近くを速く進みます。二つが重なって、南中から次の南中までが時計の 1 日より長くなり、南中は日ごとに遅れます。",
              kind: "資料",
              voice: "事実",
              support: [
                src("N3", "考え方", "この「余計に自転しなければならない量」は一定ではなく、季節に応じて変化します。このため南中時刻も変化するのです。"),
                src("N3", "考え方", "自転軸に傾きがあると、南中ごろどのような方向に自転しているかが季節によって変わってきます。"),
                src("N3", "考え方", "夏至や冬至のころは公転面にほぼ平行な向きで余計に自転することになります。"),
                src("N3", "考え方", "余計な自転量が多く必要になりますから、南中時刻は遅くなっていきます。"),
                src("N3", "考え方", "近日点付近では地球は速く動きます。その分だけ余計に自転しなければならない量は増加、南中から南中までの間隔は長くなり、南中時刻はだんだん遅くなっていきます。"),
                src("N3", "考え方", "なお、現在は冬至と近日点が近い状態にありますが"),
                src("N11", "考え方", "ある時期の1日は24時間を超えていたり、またある時期の1日は24時間より短かったりしてしまいます。"),
              ],
            },
          ],
        },
        {
          k: "p",
          s: [
            { id: "sc-13", text: `冬至のころ、帯の中心は 1 日におよそ ${F.midSpeed.sec} 秒ずつ、遅い方へずれていきます。`, kind: "計算", support: [calc("mid_speed_at_solstice", "値")] },
            { id: "sc-14", text: `${F.ends.south}でも${F.ends.north}でも、この歩みは${F.midSpeed.same}。`, kind: "計算", support: [calc("station_ends", "範囲"), calc("mid_speed_same", "範囲")] },
            { id: "sc-15", text: `一方、冬至をはさむ ${F.daylightNear.days}は、昼の長さは 1 日に${F.daylightNear.words}しか変わりません。`, kind: "計算", support: [calc("daylight_small_at_solstice", "値")] },
          ],
        },
        { k: "h3", text: "夕方が先に折り返すわけ" },
        {
          k: "p",
          s: [
            say("sc-16", "帯が縮むとき、中心から見て夕方の端が早くなる速さは、縮み方の半分です。"),
            say("sc-17", "中心のずれがそれを上回れば、帯が縮んでいても、夕方の端は遅くなり始めます。"),
          ],
        },
        {
          k: "p",
          s: [
            { id: "sc-18", text: `${day(F.midEarly.md)}ごろ、中心のずれは 1 日に ${F.midEarly.sec} 秒ほどで、冬至に向けて速くなっていきます。`, kind: "計算", support: [calc("mid_speed_early", "値"), calc("mid_speed_grows", "向き")] },
            { id: "sc-19", text: "一方で縮み方は冬至に近づくほど小さくなり、その半分と中心のずれが釣り合うころに、夕方が折り返します。", kind: "計算", support: [calc("daylight_shrink_slows", "向き"), calc("set_turn_is_balance", "値")] },
            spec("sc-29", "今日のページの「日の長さ」の札に、冬至より前の日が「ごろ」と出ていたら、それが、あなたの地点でこれがほぼ釣り合うころです。", "入口の札の起点は夕方の折り返し"),
          ],
        },
        { k: "h3", text: "北と南で日が違うわけ" },
        {
          k: "p",
          s: [
            { id: "sc-21", text: "帯の縮み方とのび方は、おおむね北ほど大きくなります。", kind: "計算", support: [calc("north_shrinks_more", "向き")] },
            { id: "sc-30", text: "そのぶん釣り合う日が冬至に寄り、日本では、夕方の折り返しも、日の出がいちばん遅い日（朝の折り返し）も、北ほど冬至に近くなります。", kind: "計算", support: [calc("north_closer", "向き")] },
          ],
        },
        { k: "h3", text: "冬至のあとも、朝はまだ遅れる" },
        {
          k: "band",
          label: "④ 冬至から朝の折り返しまで",
          band: { before: [34, 80], after: [38, 92] },
          speech: "帯は長くなり、中心はまだ遅い方へずれる。夕方の端は大きく遅れ、朝の端もまだ少し遅れる。",
        },
        {
          k: "p",
          s: [
            {
              id: "sc-23",
              text: "冬至を過ぎると帯はのび始めます。それでも、のび方の半分が中心のずれを上回るまで、朝の端は遅くなり続けます。",
              kind: "計算",
              support: [calc("rise_after_solstice", "順"), calc("rise_turn_is_balance", "値")],
            },
          ],
        },
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "太陽の位置で決まる日",
      blocks: [
        { k: "p", s: [say("ko-01", "朝と夕方の折り返しは、場所ごとに違います。では、季節を数える共通の目印は？　"), say("ko-08", "冬至は、各地の日の入りではなく、太陽の位置で決まります。")] },
        {
          k: "p",
          s: [
            {
              id: "ko-02",
              text: "二十四節気は、太陽の一年の動きをもとに 24 の季節の目印を置いたもので、「節」と「中気」が交互に並びます。",
              kind: "資料",
              voice: "事実",
              support: [gist("H1", "定義", "二十四節気"), gist("N9", "定義", "節気と中気")],
            },
            { id: "ko-06", text: `今の冬至は、地球から見た太陽の位置（視黄経）が ${F.eclipticDeg} 度になる瞬間です。`, kind: "資料", voice: "事実", support: [gist("N9", "定義", "冬至：太陽黄経 270°")] },
            say("ko-07", "日本時間でその瞬間を含む日が、冬至の日です。"),
          ],
        },
        {
          k: "p",
          s: [
            {
              id: "ko-03",
              text: "月の満ち欠けで数えた昔の暦（旧暦）では、どの中気を含むかで月の名が決まり、冬至（十一月中）を含む月が十一月になるのが原則でした。",
              kind: "資料",
              voice: "事実",
              support: [src("A5", "考え方", "どの中気を含むかによって月名が決まります"), gist("N9", "定義", "冬至 十一月中")],
            },
            say("ko-05", "昔の「十一月」は、今のカレンダーの十一月とはずれていたのです。"),
          ],
        },
      ],
    },
    {
      id: "history",
      theme: "歴史",
      title: "数え方は変わっても、目印は残った",
      blocks: [
        { k: "p", s: [say("hi-07", "季節の目印を暦に刻むには、求める方法も要ります。")] },
        {
          k: "p",
          s: [
            {
              id: "hi-01",
              text: `天保暦（${F.tenpo.from} 年から${F.tenpo.toEra}〈${F.tenpo.to} 年〉まで）で、節気の決め方は、一年を時間で 24 等分する形から、太陽の通り道を角度で 24 等分する形に変わりました。`,
              kind: "資料",
              voice: "事実",
              support: [gist("A3", "考え方", "平気法から定気法へ"), gist("H3", "日付", "天保暦の施行と明治5年（1872）の改暦")],
            },
            {
              id: "hi-02",
              text: "角度で区切ると一つの月に中気が二つ入ることもあるため、冬至を含む月を十一月とするなどの取り決めが加えられました。",
              kind: "資料",
              voice: "事実",
              support: [src("A4", "考え方", "ひと月の間に中気が2つ入ることがありうる。"), gist("A4", "考え方", "冬至・春分・夏至・秋分を含む月を十一月・二月・五月・八月となるように調整する")],
            },
          ],
        },
        {
          k: "p",
          s: [
            { id: "hi-03", text: `明治 6 年（${F.tenpo.meiji6} 年）からは、暦そのものが今の太陽暦になりました。`, kind: "資料", voice: "事実", support: [gist("H3", "日付", "明治6年（1873）から太陽暦")] },
            { id: "hi-04", text: "それでも二十四節気は、季節を表す言葉として残っています。", kind: "資料", voice: "事実", support: [src("H1", "考え方", "今でも立春、春分、夏至など、季節を表す言葉として用いられています")] },
          ],
        },
        {
          k: "p",
          s: [
            {
              id: "hi-05",
              text: `今も毎年 ${F.yokoMonth} 月の官報で、翌年の節気の日時などが「暦要項」として発表されています。`,
              kind: "資料",
              voice: "事実",
              support: [src("N8", "日付", "前年2月の最初の官報に掲載するようになりました"), gist("N2", "値", `令和${YOKO.year - 2018}年 暦要項（国立天文台 暦計算室）`)],
            },
            ...solsticeLine(SOLSTICE),
          ],
        },
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "いちばん寒いのは、もう少し先",
      blocks: [
        { k: "p", s: [scene("se-10", "冬至の朝、吐く息が白い。"), say("se-11", "では、暮らしの季節も、冬至の日に折り返すのでしょうか。")] },
        {
          k: "p",
          s: [
            { id: "se-06", text: "冬が寒いのは、太陽から遠いからではありません。", kind: "資料", voice: "事実", support: [src("N10", "考え方", "太陽に近づくと夏、遠ざかると冬、ではありません。")] },
            { id: "se-07", text: "地球が自転軸を傾けたまま太陽のまわりを回ることで、季節が変わります。", kind: "資料", voice: "事実", support: [src("N10", "考え方", "地球が自転軸を傾けたまま公転することによって、季節が変化する")] },
            { id: "se-08", text: "冬至のころは、真南に来た太陽がいちばん低く、昼もいちばん短くなります。", kind: "計算", support: [calc("noon_lowest_at_solstice", "値"), calc("daylight_shortest_at_solstice", "値")] },
          ],
        },
        {
          k: "p",
          s: [
            {
              id: "se-01",
              text: `それなのに、${NORMAL_NORTH}から${NORMAL_SOUTH}まで${NORMAL_COUNT_JA}つの町の平年値を見ると、日平均気温がいちばん低いのは ${F.normals.bottom.words}です。`,
              kind: "資料",
              voice: "事実",
              support: [M1_BOTTOM],
            },
            {
              id: "se-02",
              text: `平年値は ${F.normals.from}〜${F.normals.to} 年の 30 年分をならした値で、その年の実際の気温ではありません。`,
              kind: "資料",
              voice: "事実",
              support: [gist("M2", "定義", "平年値の期間と日別平年値の平滑化")],
            },
          ],
        },
        {
          k: "p",
          s: [
            { id: "se-04", text: "陸や海は太陽の熱をたくわえ、ゆっくりとしか冷めません。", kind: "資料", voice: "事実", support: [gist("S1", "考え方", "land and oceans absorb heat and release it slowly")] },
            {
              id: "se-12",
              text: "昼が長くなり始めても、受け取る熱より手放す熱が多いあいだ、陸や海は冷え続けます。",
              kind: "資料",
              voice: "事実",
              support: [src("S2", "考え方", "This is caused by the temperature responding to the balance of incoming and outgoing radiation.")],
            },
            { id: "se-05", text: "主にそのため、気温は日差しより遅れてついてくるのです。", kind: "資料", voice: "事実", support: [gist("S1", "考え方", "primarily（気温が日差しより遅れる主なわけ）")] },
          ],
        },
        { k: "lead", s: { id: "se-03", text: "冬至は光の折り返し。平年値で見ると、寒さの底はもう少し先です。", kind: "受け取り" } },
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "いちばん暗い日は、始まりの日",
      blocks: [
        { k: "p", s: [say("cu-14", "昼は延び始めても、寒さはまだ深まる。そんな季節に、人は何を見てきたのでしょう。")] },
        {
          k: "p",
          s: [
            { id: "cu-02", text: "冬至を表す言葉に、「一陽来復（いちようらいふく）」があります。", kind: "資料", voice: "事実", support: [src("F4", "定義", "陰暦11月。または、冬至。")] },
            {
              id: "cu-12",
              text: "易では、陰がきわまって、冬至に陽が初めて生じると考えられていました。",
              kind: "資料",
              voice: "考え方",
              support: [src("F4", "考え方", "《易(えき)で、陰暦10月に陰がきわまって11月の冬至に陽が初めて生じることから》")],
            },
            {
              id: "cu-13",
              text: "冬が去り春が来ること、悪いことのあとにようやく物事がよい方へ向かうこと、という意味もある言葉です。",
              kind: "資料",
              voice: "事実",
              support: [src("F4", "定義", "冬が去り春が来ること。"), src("F4", "定義", "悪いことが続いたあと、ようやく物事がよい方に向かうこと。")],
            },
            say("cu-09", "いちばん暗い日を、始まりの日と呼ぶ。人がそう名づけたころ、空では夕方がひと足先に折り返しています。"),
          ],
        },
        {
          k: "p",
          s: [
            scene("cu-11", "台所で、かぼちゃがことことと煮えている。"),
            {
              id: "cu-04",
              text: "たとえば北海道では、秋にとれたかぼちゃで汁粉や煮つけを作り、「冬至カボチャ」と呼んで家族みんなでいただきます。",
              kind: "資料",
              voice: "事実",
              support: [src("F2", "習わし", "秋に収穫したカボチャでカボチャ汁粉、カボチャ粥、カボチャの煮つけなどを作り、冬至カボチャと称して、家族みんなでいただきます。")],
            },
            { id: "cu-01", text: "冬至にかぼちゃを食べると風邪をひかない、という言い伝えもあります。", kind: "資料", voice: "言い伝え", support: [gist("F1", "習わし", "冬至にかぼちゃを食べるとかぜをひかないといわれている")] },
            { id: "cu-07", text: "銭湯では、風邪をひかないよう願って、ゆず湯が立てられました。", kind: "資料", voice: "かつての事実", support: [src("F2", "習わし", "また、銭湯では風邪の予防にゆず湯が立てられました。")] },
          ],
        },
        {
          k: "art",
          art: "toji-culture",
          alt: "冬の夕方の台所。暮れてゆく空を背に、かぼちゃの煮ものから湯気が立ちのぼり、そばのざるには柚子が並んでいる。",
          credit: "ChatGPT（AI 生成）",
        },
        { k: "p", s: [scene("cu-10", "湯気の向こうに、かぼちゃの黄色と、柚子の香り。"), { id: "cu-08", text: "どちらも、いちばん短い日を元気に越したいという願いだったのでしょう。", kind: "受け取り" }] },
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "冬至のころ、時計を見てみる",
      blocks: [
        { k: "p", s: [say("li-09", "暦に刻み、名前をつけ、食卓や風呂に願いを込めてきた冬の空。今度は私たちが、時計とともに眺めてみましょう。")] },
        {
          k: "p",
          s: [
            { id: "li-02", text: `夕方の折り返しは、南の ${F.setTurn.south.words}ごろから北の ${F.setTurn.north.words}ごろまで。朝の折り返しは、北の ${F.riseTurn.north.words}ごろから南の ${F.riseTurn.south.words}ごろまでです。`, kind: "計算", support: [calc("set_turn_range", "範囲"), calc("rise_turn_range", "範囲"), calc("set_before_solstice", "順")] },
            { id: "li-03", text: "平年の寒さの底は、そのあとにやってきます。", kind: "資料＋計算", voice: "事実", support: [M1_BOTTOM, calc("normals_bottom_range", "範囲"), calc("cold_after_rise_turn", "順")] },
          ],
        },
        { k: "fig", fig: "turns" },
        { k: "p", s: [say("li-06", "冬至のころ、ときどき朝と夕方の時計を見てみてください。二つが別々の日に折り返していくのが、見えてくるはずです。")] },
        { k: "lead", s: say("li-08", "冬至のあとにも、朝の折り返しが待っています。昼が長くなり始めても、寒さはこれから深まります。次の節気は、小寒です。") },
      ],
    },
  ],
  questions: [
    { id: "q1", q: "冬至の日が、日の入りのいちばん早い日？", a: "違います。日本では、日の入りがいちばん早い日は冬至より前に来ます。折り返す日は場所によって違います。", answers: ["in-04"] },
    { id: "q2", q: "帯が短くなるのに、夕方の端が遅くなるのはなぜ？", a: "帯の中心が遅い方へずれる速さが、中心から見て夕方の端が早くなる速さ（縮み方の半分）を上回るからです。", answers: ["sc-16", "sc-17"] },
    { id: "q3", q: "冬至を過ぎたら、日の出はすぐ早くなる？", a: "まだです。帯ののび方の半分が、中心が遅い方へずれる速さを上回るまで、日の出は遅くなり続けます。", answers: ["sc-23"] },
    { id: "q4", q: "昔の暦の「十一月」は、今のカレンダーの月と同じ？", a: "違います。月の満ち欠けで数えた月で、冬至を含む月が十一月になるのが原則でした。", answers: ["ko-03", "ko-05"] },
    { id: "q5", q: "冬が寒いのは、太陽から遠いから？", a: "違います。地球が自転軸を傾けたまま回るため、冬至のころは太陽が低く、昼も短くなります。", answers: ["se-06", "se-07", "se-08"] },
    { id: "q6", q: "冬至のころの朝と夕方、空と時計を見比べてみませんか？", a: "答えは一つではありません。冬至のあとも、朝の日の出はしばらく遅れていきます。朝と夕方を見比べると、二つの折り返しの違いが見えてきます。", answers: ["sc-23", "li-06"] },
  ],
  notes: [
    {
      id: "li-04",
      text: "冬至をはさむころ、今日のページの「日の長さ」の札には、あなたの地点で日の出・日の入り・昼の長さ（帯の長さ）が、ある日から分に丸めてどれだけ動いたかと、その起点の日が出ます。",
      kind: "アプリの仕様",
      support: [
        { type: "仕様", id: "札は冬至をはさむ期間だけ" },
        { type: "仕様", id: "札の分けは日の出と日の入り" },
        { type: "仕様", id: "札の起点は主文で変わり、札に書く" },
      ],
    },
    { id: "no-01", text: "日の出と日の入りは、太陽の上の縁が地平線に重なる時刻です。", kind: "資料", voice: "事実", support: [gist("N6", "定義", "日の出入りの定義：太陽の上辺が地平線に一致する時刻")] },
    { id: "no-02", text: "光が大気で曲がる分を、大気差といいます。", kind: "資料", voice: "事実", support: [gist("N7", "定義", "大気差")] },
    spec("no-09", "ここでの計算は水平な地平線を仮定し、大気差を一定の値として含め、山や建物による遮りと雲は入れていません。", "計算は水平な地平線"),
    { id: "no-03", text: "日の出の前と日の入りのあとにも、空が明るい時間（薄明）があります。", kind: "資料", voice: "事実", support: [gist("N7", "定義", "薄明")] },
    { id: "no-10", text: `くらしの節の図の折り返しの帯は、このアプリの全地点を ${F.years.from}〜${F.years.to} 年の冬について計算した、いちばん早い日から遅い日までです。科学の節の動かす図は、${F.solstice.year} 年の冬を日本の中ほどで計算しています。`, kind: "計算", support: [calc("turn_band_all", "範囲")] },
    { id: "no-05", text: `帯の中心と南中の違いは、夕方の折り返しから朝の折り返しまでの間、${F.midNoon.words}です。`, kind: "計算", support: [calc("mid_near_noon", "値")] },
    {
      id: "no-06",
      text: "東西の位置（経度）による南中の違いは、同じ地点では一年中変わらず、季節による動きとは別のものです。",
      kind: "資料",
      voice: "事実",
      support: [gist("N4", "考え方", "地方時と標準時の差は経度で決まる")],
    },
    spec("no-07", "ここでの「いちばん早い日」は、秒まで計算した日です。", "折り返しは丸める前の値"),
    { id: "no-08", text: `分に丸めた表では、いちばん早い時刻が${F.roundedRun.words}続くことがあり、どの日がいちばんかは見分けにくくなります。`, kind: "計算", support: [calc("rounded_runs", "範囲")] },
  ],
  sources: [
    { id: "N1", name: "国立天文台「1年のうちで、日の出、日の入が一番早い日（遅い日）はいつ？」", url: "https://www.nao.ac.jp/faq/a0104.html" },
    { id: "N2", name: YOKO.sourceName, url: YOKO.sourceUrl! },
    ...COMPUTED_SOURCE,
    { id: "N3", name: "国立天文台 暦計算室 暦Wiki「南中時刻は変化する」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6EEC3E6BBFEB9EFA4CFCAD1B2BDA4B9A4EB.html" },
    { id: "N4", name: "国立天文台 暦計算室 暦Wiki「地方時」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C3CFCAFDBBFE.html" },
    { id: "N5", name: `Weather Note の計算（このアプリの地点、${F.years.from}〜${F.years.to} 年。地点の位置は気象台などの座標）`, url: null },
    { id: "N6", name: "国立天文台 暦計算室 暦Wiki「日の出入りの定義」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6FCA4CEBDD0C6FEA4EAA4CEC4EAB5C1.html" },
    { id: "N7", name: "国立天文台 暦計算室 こよみ用語解説「薄明」「大気差」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/glossary.html" },
    { id: "N8", name: "国立天文台 暦計算室「暦要項 PDF版一覧」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/archives.html" },
    { id: "N9", name: "国立天文台 暦計算室 こよみ用語解説「二十四節気」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/24sekki.html" },
    { id: "N10", name: "国立天文台 暦計算室 暦Wiki「季節はなぜ変化するのか？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FB5A8C0E1A4CFA4CAA4BCCAD1B2BDA4B9A4EBA4CEA4ABA1A9.html" },
    { id: "N11", name: "国立天文台「太陽の南中時刻は日によって変わるの？」（よくある質問）", url: "https://www.nao.ac.jp/faq/a0107.html" },
    { id: "H1", name: "国立国会図書館「日本の暦」二十四節気", url: "https://www.ndl.go.jp/koyomi/chapter3/s7.html" },
    { id: "H3", name: "国立国会図書館「日本の暦」江戸から明治の改暦", url: "https://www.ndl.go.jp/koyomi/chapter1/s2.html" },
    { id: "A3", name: "国立天文台 暦計算室 暦Wiki「二十四節気の定め方」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FC6F3BDBDBBCDC0E1B5A4A4CEC4EAA4E1CAFD.html" },
    { id: "A4", name: "国立天文台 暦計算室 暦Wiki「定気法の影響」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C2C0B1A2C2C0CDDBCEF12FC4EAB5A4CBA1A4CEB1C6B6C1.html" },
    { id: "A5", name: "国立天文台 暦計算室 暦Wiki「太陰太陽暦/置閏法」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C2C0B1A2C2C0CDDBCEF12FC3D6B1BCCBA1.html" },
    { id: "M1", name: `気象庁「過去の気象データ検索」。地点を選び「平年値（日ごとの値）」の 1・2 月の表（${NORMAL_STATIONS}）`, url: "https://www.data.jma.go.jp/stats/etrn/index.php" },
    { id: "M2", name: "気象庁「2020 年平年値 解説」", url: "https://www.data.jma.go.jp/stats/mdrr/normal/2020/doc/kaisetsu.pdf" },
    { id: "S1", name: "Inside Science（米国物理学協会）「Solstice, Shmolstice: Why the Coldest Days Are Still to Come」", url: "https://www.aip.org/inside-science/solstice-shmolstice-why-the-coldest-days-are-still-to-come" },
    { id: "S2", name: "College of DuPage 気象の学習ページ「Variability of incoming solar radiation: What causes the seasons?」", url: "https://weather.cod.edu/sirvatka/seasons.html" },
    { id: "F1", name: "農林水産省「行事食について」", url: "https://www.maff.go.jp/j/syokuiku/kodomo_navi/learn/event.html" },
    { id: "F2", name: "農林水産省 北海道農政事務所「冬の行事と料理」（北海道の食ごよみ）", url: "https://www.maff.go.jp/hokkaido/suishin/shokuiku/huyu_gyoji.html" },
    { id: "F4", name: "コトバンク「一陽来復」（デジタル大辞泉・精選版 日本国語大辞典）", url: "https://kotobank.jp/word/%E4%B8%80%E9%99%BD%E6%9D%A5%E5%BE%A9-433829" },
  ],
};

/** 数と単位のあいだ（「5 時」「11 月」）では改行しない（Q37）。数字のあとの空白だけを、改行しない空白にする。 */
export const keep = (t: string) => t.replace(/(\d) (?=\S)/g, "$1\u00a0");
const keepS = (s: Sentence): Sentence => ({ ...s, text: keep(s.text) });
const keepB = (b: Block): Block => (b.k === "p" ? { ...b, s: b.s.map(keepS) } : b.k === "lead" ? { ...b, s: keepS(b.s) } : b.k === "caption" ? { ...b, text: keep(b.text) } : b.k === "art" ? { ...b, alt: keep(b.alt) } : b);

export const TOJI: Article = {
  ...ARTICLE,
  intro: ARTICLE.intro.map((p) => p.map(keepS)),
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map(keepB) })),
  questions: ARTICLE.questions.map((q) => ({ ...q, q: keep(q.q), a: keep(q.a) })),
  notes: ARTICLE.notes.map(keepS),
};

/** 台帳の全部の文（前書き・本文・補足）。問いと図の字は別に持つ。 */
export function sentencesOf(a: Article = TOJI): Sentence[] {
  return [...a.intro.flat(), ...a.sections.flatMap((s) => s.blocks.flatMap((b) => (b.k === "p" ? b.s : b.k === "lead" || b.k === "verse" ? [b.s] : []))), ...a.notes];
}
