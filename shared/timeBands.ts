// 一日の中の区切りの正本（2026-11-30 渡辺さん。WPE Phase 0「時間の区切りの仕様」、Project claude/WPE/時間の区切り_仕様案.md）。
//
// 区切りは二つの基準に分ける。1つの計算・文・表では、どちらか片方だけを使う（混ぜない）。
//   時刻基準（clock）：時計で決まる。一日（0〜24時）、午前・午後（0〜12時／12〜24時）、6時間ごと、3時間ごと。
//     気象庁の値の範囲（最高 9〜18時、最低 0〜9時）も時刻基準。画面では「日中」「朝」と呼ばず、時刻で書く。
//     合計・気象庁の値との比べ・答え合わせは、時刻基準で。
//   太陽基準（sun）：人の感覚に近い区切り。境目は広く知られた定義（日の出・日の入り −50′、市民薄明 −6°、航海薄明 −12°、
//     天文薄明 −18°、南中）をそのまま使い、まとめ方は各定義の意味に従う（2026-11-30）。一日を覆う8つ：
//     夜（前の晩から）0時〜天文薄明の始まり
//     明け方　　　　　天文薄明の始まり〜市民薄明の始まり（−18°〜−6°：空は明るみ始めるが、外で活動するにはまだ暗い）
//     朝　　　　　　　市民薄明の始まり（−6°：照明なしで屋外の活動ができる明るさ）〜南中高度の半分
//     昼前・昼過ぎ　　南中高度の半分〜南中〜南中高度の半分
//     夕方　　　　　　南中高度の半分〜市民薄明の終わり（−6°）
//     宵　　　　　　　市民薄明の終わり〜天文薄明の終わり（−6°〜−18°）
//     夜　　　　　　　天文薄明の終わり〜24時
//   夜は1つ（天文薄明の終わりから次の始まりまで）。日付の境（0時・24時）は「その日の 0〜24時で切る」入れ物の端で、区分の境目ではない。
//   「夜が長い」はこの夜の長さ（高知 11/30 で約11時間、6/21 で約6時間）。
//   決まった定義でない境目は「南中高度の半分」だけ（アプリの決め方。朝が日の出から南中までの長い区切りにならないように）。
//   肌感の「夜（出歩く時間）」の3時間は区分ではなく、肌感の値をまとめる範囲（shared/dayParts.ts の NIGHT_BAND_MIN、アプリの決め方）。
//   「日中」は太陽基準で、日が出ている時間のまとまり（昼前＋昼過ぎ＋夕方）。
//
// 1時間の値を区切りに入れるとき（hoursOf）：区間の値（雨・日照・日射。n は「n−1〜n 時」）は終わりの時刻で入れ、区切りの終わり
// ちょうども含める（from < n×60 ≤ to）。点の値（気温など。n は n 時ちょうど）は始まりを含み終わりを含まない（from ≤ n×60 < to。
// 24時の値は翌日の0時の点）。気象庁の1時間の値の定義に合い、区間の値は 1〜24時がちょうど1回ずつ入る（区切りの合計＝一日の合計）。
//
// 画面の名前の切り替え（日中→昼前、昼→昼過ぎ）と、使う所の付け替えは、このあとの PR で1つずつ行う。
// ここは区切りを返すだけ（時計・取得・画面を持たない）。

import { altitudeCrossing } from "./sunTimes";
import { dayEdges, latLonOf, type Where } from "./dayParts";

export type Basis = "clock" | "sun";

/** 1つの区切り。from・to は、その日の 0:00（日本時間）からの分。[from, to)。 */
export interface Band {
  id: string;
  label: string;
  basis: Basis;
  from: number;
  to: number;
}

/** 区切りの組。covers：その日の 0〜24時をすき間・重なりなく覆うか。 */
export interface BandSet {
  id: string;
  basis: Basis;
  label: string;
  covers: boolean;
  /** 外部の定義（気象庁など）をそのまま写した組。名前は外部の言葉のまま（画面では出どころと範囲を添える）。 */
  source?: "jma";
  /** 定義の出どころ・決め方（docs/time-bands.md に載る）。 */
  note: string;
  bands: (date: string, station: Where) => Band[];
}

const DAY = 1440;
const fixed = (id: string, label: string, covers: boolean, note: string, list: [string, string, number, number][], source?: "jma"): BandSet => ({
  id,
  basis: "clock",
  label,
  covers,
  note,
  ...(source ? { source } : {}),
  bands: () => list.map(([bid, bl, from, to]) => ({ id: bid, label: bl, basis: "clock" as const, from: from * 60, to: to * 60 })),
});
const everyHours = (h: number): [string, string, number, number][] =>
  Array.from({ length: 24 / h }, (_, i) => [`${i * h}-${(i + 1) * h}`, `${i * h}〜${(i + 1) * h}時`, i * h, (i + 1) * h]);

/** 時刻基準の組。 */
export const CLOCK_DAY = fixed("clock.day", "一日", true, "その日の 0〜24時。日の合計・最高・最低", [["day", "一日（0〜24時）", 0, 24]]);
export const CLOCK_HALF = fixed("clock.half", "午前・午後", true, "気象庁の「午前中」「午後」と同じ（0〜12時／12〜24時）", [
  ["am", "午前", 0, 12],
  ["pm", "午後", 12, 24],
]);
export const CLOCK_6H = fixed("clock.6h", "6時間ごと", true, "気象庁の降水確率の区切りと同じ", everyHours(6));
export const CLOCK_3H = fixed("clock.3h", "3時間ごと", true, "気象庁の3時間ごとの天気・風・気温と同じ", everyHours(3));
/** 気象庁の府県予報の気温の範囲（最高 9〜18時、最低 0〜9時）。画面では時刻で書く。 */
export const JMA_MAX = fixed("jma.max", "最高（9〜18時）", false, "気象庁の府県予報の「日中の最高気温」の範囲（予報用語「日中」）", [["max", "最高（9〜18時）", 9, 18]]);
export const JMA_MIN = fixed("jma.min", "最低（0〜9時）", false, "気象庁の府県予報の「朝の最低気温」の範囲", [["min", "最低（0〜9時）", 0, 9]]);

/**
 * 気象庁の予報用語「時間細分」（気象庁｜予報用語 時に関する用語、2026-11-30 に原文を確認）。気象庁の予報の文を読む・答え合わせを
 * するための外部の定義。名前は気象庁の言葉のまま。アプリの太陽基準の区分（明け方・朝・昼前…）と同じ字があるが範囲は別物なので、
 * 画面では「気象庁の予報：昼過ぎ（12〜15時ごろ）から雨」のように出どころと範囲を添え、太陽基準の区分と同じ表に並べない。
 */
export const JMA_SAIBUN = fixed(
  "jma.saibun",
  "気象庁の時間細分",
  true,
  "気象庁の予報用語（時に関する用語）。気象庁の言葉のまま、範囲はいずれも「ごろ」",
  [
    ["mimei", "未明", 0, 3],
    ["akegata", "明け方", 3, 6],
    ["asa", "朝", 6, 9],
    ["hirumae", "昼前", 9, 12],
    ["hirusugi", "昼過ぎ", 12, 15],
    ["yugata", "夕方", 15, 18],
    ["yoruhajime", "夜のはじめ頃", 18, 21],
    ["yoruosoku", "夜遅く", 21, 24],
  ],
  "jma",
);

/** 天文薄明（太陽が地平線の 18° 下）。朝はここから明け方、夕方の側はここで宵が終わり夜になる。 */
export const ASTRONOMICAL_DEG = -18;

/** 太陽基準の8つの窓の ID と名前（並び順）。朝・昼前（forenoon）・昼過ぎ（noon）・夕方の ID は shared/dayParts.ts の PartId と同じ。 */
export const SUN_BANDS = [
  { id: "nightEarly", label: "夜（前の晩から）" },
  { id: "predawn", label: "明け方" },
  { id: "morning", label: "朝" },
  { id: "forenoon", label: "昼前" },
  { id: "noon", label: "昼過ぎ" },
  { id: "evening", label: "夕方" },
  { id: "dusk", label: "宵" },
  { id: "darkNight", label: "夜" },
] as const;
export type SunBandId = (typeof SUN_BANDS)[number]["id"];

/** 「日中」＝日が出ている時間のまとまり（昼前＋昼過ぎ＋夕方）。 */
export const DAYTIME_IDS: readonly SunBandId[] = ["forenoon", "noon", "evening"];

/** 太陽基準の組（一日を覆う）。 */
export const SUN_DAY: BandSet = {
  id: "sun.day",
  basis: "sun",
  label: "太陽の区分",
  covers: true,
  note: "人の感覚に近い区切り。境目は日の出・日の入り（−50′）、市民薄明 −6°、天文薄明 −18°、南中、南中高度の半分（アプリの決め方）",
  bands: (date, station) => {
    const e = dayEdges(date, station);
    const { lat, lon } = latLonOf(station);
    // 天文薄明が無い所・夜が来ない季節（日本には無い）は、市民薄明から1時間とする。順番が逆にならないように挟む。
    const astroUp = Math.max(0, Math.min(altitudeCrossing(date, ASTRONOMICAL_DEG, true, lat, lon) ?? e.dawn - 60, e.dawn));
    const astroDown = Math.min(DAY, Math.max(altitudeCrossing(date, ASTRONOMICAL_DEG, false, lat, lon) ?? e.dusk + 60, e.dusk));
    const edges = [0, astroUp, e.dawn, e.halfUp, e.noon, e.halfDown, e.dusk, astroDown, DAY];
    return SUN_BANDS.map((b, i) => ({ id: b.id, label: b.label, basis: "sun" as const, from: edges[i], to: edges[i + 1] }));
  },
};

/** 区切りに入る 1時間の値の n（1〜24）。interval：区間の値（雨・日照・日射）、point：点の値（気温など）。 */
export function hoursOf(band: { from: number; to: number }, kind: "interval" | "point"): number[] {
  const all = Array.from({ length: 24 }, (_, i) => i + 1);
  return kind === "interval" ? all.filter((n) => band.from < n * 60 && n * 60 <= band.to) : all.filter((n) => band.from <= n * 60 && n * 60 < band.to);
}

/** 太陽基準の「日中」の範囲（昼前の始まり〜夕方の終わり）。 */
export function sunDaytime(date: string, station: Where): Band {
  const b = SUN_DAY.bands(date, station);
  const first = b.find((x) => x.id === "forenoon")!;
  const last = b.find((x) => x.id === "evening")!;
  return { id: "daytime", label: "日中", basis: "sun", from: first.from, to: last.to };
}

export const BAND_SETS: readonly BandSet[] = [CLOCK_DAY, CLOCK_HALF, CLOCK_6H, CLOCK_3H, JMA_MAX, JMA_MIN, JMA_SAIBUN, SUN_DAY];

/** 1つの計算・文・表で使う区切りが、1つの基準だけか（混ぜたら投げる。呼ぶ側の見張り）。 */
export function oneBasis(...bands: { basis: Basis }[]): Basis {
  const kinds = new Set(bands.map((b) => b.basis));
  if (kinds.size > 1) throw new Error("時刻基準と太陽基準の区切りを1つの計算・文・表で混ぜない（shared/timeBands.ts）");
  return bands[0]?.basis ?? "clock";
}
