// 型を id の並びで書く（12/26 渡辺さん「idだけで型が組み立てられて意味がわかる状態」「使い回しするようなものは全部id化させておくべきです」、
// 札「並べた id＋型番」）。並べ方は 形／項目／範囲／条件・向き。例：順位／最高気温／1978年からの前後7日／高い側（順位-03）。
//   - 部品は、それぞれ 1 つの表の id だけを使う：形＝kinds.ts の KINDS、項目＝shared/ids/items.ts、範囲・向き・まとめ方＝この下の表、線＝weatherThresholds.ts の TH。
//   - 1 つの呼び名が指す物は 1 つ。「この時季」は最近 5 年の前後 15 日だけに使い、幅の違う物は幅で呼ぶ（12/26 渡辺さん、一旦の決め）。
//   - 日付と地点は入れない。計算して初めて決まる向き（上がった・下がった）も入れない（聞くときの向きだけを入れる）。
//   - 型番はどの計算を使うか、並べた id は何を言っているか。1 つの計算が 2 つ以上のことを言うときは、同じ型番の行が 2 つ以上になる。
// 画面と Worker は読まない（試験と文書だけが読む）。一覧は docs/wpe-kinds.md（npm run wpe-map）。
import { DERIVED_ITEMS, ITEMS } from "../ids/items";
import { TH } from "../weatherThresholds";
import { KIND_SHORT, type Kind, TYPE_NOS } from "./kinds";
import { MEANINGS, type Meaning } from "./ledger";

/** 範囲：どの日の中で見るか、どの日と比べるか。 */
export const RANGES = {
  thisDay: "この日",
  untilDay: "この日まで",
  prevDay: "前の日と",
  nearDays: "1日前・7日前・1日後・7日後の日と",
  flowDays: "7日前から先の予報の日まで",
  period: "選んだ期間",
  pairedPeriod: "比べる期間の同じ日と",
  sameHours: "選んだ期間の同じ時刻",
  sinceSeasonStart: "寒い側は8月1日・暖かい側は1月1日から",
  recent5d15: "最近5年のこの時季",
  recent5d30: "最近5年の前後30日",
  since1978d7: "1978年からの前後7日",
  normalDay: "この日の平年",
  normalYear: "平年の一年",
} as const;
export type RangeId = keyof typeof RANGES;

/** 聞くときの向き。値の大小は、どの項目でも高い側・低い側の 1 組（雨なら多い、日照なら長い、と言うのは言葉の側）。 */
export const DIRECTIONS = { high: "高い側", low: "低い側", up: "前の日より上がる", down: "前の日より下がる" } as const;
/** まとめ方。 */
export const METHODS = { mean: "平均", median: "中央値", sum: "合計", share: "割合", edge: "いちばんの値", mostKind: "種類ごと" } as const;
/** 季節の分け方。 */
export const SEASON_SYSTEMS = { solarTerms: "二十四節気の季節", threeMonths: "3か月ごとの季節" } as const;
/** 線（TH に無い、型の中の線の組）。 */
export const LINE_SETS = { seasonLines: "季節の7つの線", zeroHours: "0時間" } as const;
/** 線の id（TH）の呼び名。not を付けると、線に当たらない日。 */
const LINE_NAMES: Partial<Record<keyof typeof TH, string>> = { rainDay: "1mm以上", rain10Day: "10mm以上", summerDay: "25℃以上", midsummerDay: "30℃以上", winterDay: "0℃未満", sunnyDay: "6時間以上" };
export const CONDITIONS: Readonly<Record<string, string>> = {
  ...DIRECTIONS,
  ...METHODS,
  ...SEASON_SYSTEMS,
  ...LINE_SETS,
  ...LINE_NAMES,
  "not.rainDay": "1mm以上でない",
};
/** 項目：取得する項目・計算で作る項目と、暦だけの物。hour.* は、時別のどの項目でもよい（変数を選ぶ）。 */
export const SUBJECTS: Readonly<Record<string, string>> = {
  ...Object.fromEntries([...Object.entries(ITEMS), ...Object.entries(DERIVED_ITEMS)].map(([id, x]) => [id, `${x.name}${id.startsWith("hour.") ? "（1時間ごと）" : id.startsWith("part.") ? "（時間帯ごと）" : ""}`])),
  "hour.*": "1時間ごとの値",
  "calendar.sunTimes": "日の出・日の入り",
  "calendar.date": "日付",
};

export interface TypeId {
  no: string;
  kind: Kind;
  item: string;
  range: RangeId;
  /** 条件・向き。要らない型は空。 */
  with: readonly string[];
}
/** 並べた id（機械が読む形）と、その読み。 */
export const idOf = (t: TypeId): string => [t.kind, t.item, t.range, ...t.with].join("/");
export const readingOf = (t: TypeId): string => [KIND_SHORT[t.kind], SUBJECTS[t.item], RANGES[t.range], ...t.with.map((w) => CONDITIONS[w])].join("／");

const noOf = (of: string): string => TYPE_NOS.find((t) => t.of === of)?.no ?? "";
/** 意味の台帳（MEANINGS）の 1 行を、並べた id に。0・1 で書かれた向きは、ここで向きの id に直す。知らない演算は null（試験が落ちる）。 */
export function typeIdOfMeaning(m: Meaning): TypeId | null {
  const op = m.op.replace(/@\d+$/, "");
  const p = m.params ?? {};
  const base = { no: noOf(op), item: m.var };
  switch (op) {
    case "agg.mean":
      return { ...base, kind: "value", range: "period", with: ["mean"] };
    case "agg.sum":
      return { ...base, kind: "value", range: "period", with: ["sum"] };
    case "agg.count":
      return m.threshold ? { ...base, kind: "count", range: "period", with: [m.threshold] } : null;
    case "agg.streak":
      return m.threshold ? { ...base, kind: "streak", range: "untilDay", with: [p.meets === 0 ? `not.${m.threshold}` : m.threshold] } : null;
    case "agg.extreme":
      return { ...base, kind: "rank", range: "period", with: ["edge", p.lowest === 1 ? "low" : "high"] };
    case "day.delta":
      return { ...base, kind: "diff", range: "prevDay", with: [] };
    case "day.run":
      return { ...base, kind: "streak", range: "untilDay", with: [p.up === 1 ? "up" : "down"] };
    default:
      return null;
  }
}

const each = (no: string, kind: Kind, items: readonly string[], range: RangeId, ...withs: readonly (readonly string[])[]): TypeId[] =>
  items.flatMap((item) => (withs.length ? withs : [[]]).map((w) => ({ no, kind, item, range, with: w })));
const TEMPS = ["day.max", "day.min", "day.temp"] as const;
const MAX_MIN = ["day.max", "day.min"] as const;
const BOTH = [["high"], ["low"]] as const;

/** 意味の台帳に無い型の、並べた id。 */
const OTHERS: readonly TypeId[] = [
  ...each("続き-03", "streak", MAX_MIN, "flowDays"),
  ...each("出来事-01", "event", ["hour.*"], "thisDay"),
  ...each("出来事-02", "event", ["hour.rain"], "thisDay"),
  ...each("出来事-03", "event", ["hour.weather"], "thisDay"),
  ...each("出来事-04", "event", MAX_MIN, "sinceSeasonStart", ["seasonLines"]),
  ...each("順位-01", "rank", TEMPS, "period", ...BOTH),
  ...each("順位-03", "rank", MAX_MIN, "since1978d7", ...BOTH),
  ...each("順位-03", "rank", ["day.rain"], "since1978d7", ["rainDay", "high"]),
  ...each("数え-02", "count", ["day.rain"], "period", ["rain10Day", "share"]),
  ...each("数え-03", "count", ["day.weather"], "period", ["mostKind"]),
  ...each("差-01", "diff", ["hour.temp"], "thisDay"),
  ...each("差-03", "diff", [...TEMPS, "day.rain", "day.sun"], "pairedPeriod"),
  ...each("差-04", "diff", ["day.max"], "nearDays"),
  ...each("位置-01", "place", TEMPS, "period"),
  ...each("位置-02", "place", MAX_MIN, "recent5d15"),
  ...each("位置-03", "place", TEMPS, "normalDay"),
  ...each("位置-04", "place", ["day.max"], "normalYear"),
  ...each("位置-05", "place", ["day.rain"], "recent5d30", ["rainDay"]),
  ...each("位置-05", "count", ["day.rain"], "recent5d30", ["rainDay", "share"]),
  ...each("位置-05", "rank", ["day.rain"], "recent5d30", ["rainDay", "high"]),
  ...each("位置-06", "place", ["day.range", "day.sun", "day.dew"], "recent5d15"),
  ...each("位置-06", "count", ["day.sun"], "recent5d15", ["zeroHours", "share"]),
  ...each("位置-06", "rank", ["day.range", "day.sun", "day.dew"], "recent5d15", ...BOTH),
  ...each("暦-01", "calendar", ["calendar.sunTimes"], "thisDay"),
  ...each("暦-02", "calendar", ["calendar.date"], "thisDay", ["solarTerms"]),
  ...each("暦-03", "calendar", ["calendar.date"], "thisDay", ["threeMonths"]),
  ...each("値-01", "value", ["hour.*"], "sameHours", ["mean"]),
  ...each("値-02", "value", ["hour.*"], "sameHours", ["median"]),
  ...each("値-03", "value", ["hour.radiation"], "thisDay", ["mean"]),
];
/** 今ある型を全部、型番の順に。 */
export const TYPE_IDS: readonly TypeId[] = (() => {
  const all = [...MEANINGS.map(typeIdOfMeaning).filter((t): t is TypeId => t !== null), ...OTHERS];
  const at = (t: TypeId) => TYPE_NOS.findIndex((x) => x.no === t.no);
  return all.map((t, i) => ({ t, i })).sort((a, b) => at(a.t) - at(b.t) || a.i - b.i).map(({ t }) => t);
})();
