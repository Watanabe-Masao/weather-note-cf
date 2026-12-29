// 「型-対象」の一覧（12/26 渡辺さん「基本系だけ型にしましょう。続き型-対象」）。例：順位型-最高気温-1978年からの前後7日-高い側。
//   - 型は kinds.ts の BASIC_TYPES だけ。対象は 項目・範囲・条件や向き を、この順につなぐ。
//   - 使い回す言葉は下の表の id を使う（同日 渡辺さん「使い回しするようなものは全部id化させておくべきです」）。1 つの呼び名が指す物は 1 つ。
//     「この時季」は最近 5 年の前後 15 日だけに使い、幅の違う物は幅で呼ぶ（12/26 渡辺さん、一旦の決め）。
//   - 日付と地点は入れない。計算して初めて決まる向き（上がった・下がった）も入れない（聞くときの向きだけを入れる）。
//   - 載せ忘れても落とさない（型を足しにくくしない。12/26 渡辺さん「最低限に留めておきます」）。載っていない計算は、一覧の「専用の計算」に並ぶ。
// 画面と Worker は読まない（試験と文書だけが読む）。一覧は docs/wpe-kinds.md（npm run wpe-map）。
import { DERIVED_ITEMS, ITEMS } from "../ids/items";
import { TH } from "../weatherThresholds";
import { BASIC_TYPES, type BasicType } from "./kinds";
import { MEANINGS, type Meaning } from "./ledger";

/** 範囲：どの日の中で見るか、どの日と比べるか。 */
export const RANGES = {
  thisDay: "この日",
  midday: "この日の10〜14時",
  tenMinutes: "この日の10分ごと",
  untilDay: "この日まで",
  prevDay: "前の日と",
  prevDayHours: "前の日の同じ時刻と",
  from17: "17時から",
  nearDays: "1日前・7日前・1日後・7日後の日と",
  period: "選んだ期間",
  pairedPeriod: "比べる期間の同じ日と",
  sameHours: "選んだ期間の同じ時刻",
  recent5d15: "最近5年のこの時季",
  recent5d30: "最近5年の前後30日",
  since1978d7: "1978年からの前後7日",
  monthToDay: "月の初めからこの日まで",
  since1978month: "1978年からの同じ月の同じ日数",
  normalDay: "この日の平年",
  prevPart: "1つ前の時間帯と",
  forecast17: "前の日17時の予報の同じ時刻と",
} as const;
export type RangeId = keyof typeof RANGES;

/** 聞くときの向き。値の大小は、どの項目でも高い側・低い側の 1 組（雨なら多い、日照なら長い、と言うのは言葉の側）。 */
export const DIRECTIONS = { high: "高い側", low: "低い側", up: "前の日より上がる", down: "前の日より下がる" } as const;
/** まとめ方。 */
export const METHODS = { mean: "平均", median: "中央値", sum: "合計", share: "割合", edge: "いちばんの値", stats: "統計値の組", mostKind: "種類ごと" } as const;
/** 線（TH に無い、型の中の線の組）。 */
export const LINE_SETS = { zeroHours: "0時間" } as const;
/** 線の id（TH）の呼び名。not を付けると、線に当たらない日。 */
const LINE_NAMES: Partial<Record<keyof typeof TH, string>> = { rainDay: "1mm以上", rain10Day: "10mm以上", summerDay: "25℃以上", midsummerDay: "30℃以上", winterDay: "0℃未満", sunnyDay: "6時間以上" };
export const CONDITIONS: Readonly<Record<string, string>> = {
  ...DIRECTIONS,
  ...METHODS,
  ...LINE_SETS,
  ...LINE_NAMES,
  "not.rainDay": "1mm以上でない",
  exposures: "日なたと日かげ",
  turn: "一日の中で向きが変わる",
  parts: "朝と昼過ぎ",
  cancel: "打ち消し",
  against: "気温と逆",
};
/** 項目：取得する項目・計算で作る項目。hour.* は、時別のどの項目でもよい（変数を選ぶ）。 */
export const SUBJECTS: Readonly<Record<string, string>> = {
  ...Object.fromEntries([...Object.entries(ITEMS), ...Object.entries(DERIVED_ITEMS)].map(([id, x]) => [id, `${x.name}${id.startsWith("hour.") ? "（1時間ごと）" : id.startsWith("part.") ? "（時間帯ごと）" : ""}`])),
  "hour.*": "1時間ごとの値",
  // 計算した体感温度（shared/utci.ts）。画面が最初に読む項目の表（ids/items.ts）を太らせないよう、ここに置く。
  "hour.utci": "体感温度（UTCI）（1時間ごと）",
};

export interface TypeId {
  /** 使う計算（演算の id か、WPE の外の正本の at）。 */
  by: string;
  type: BasicType;
  item: string;
  range: RangeId;
  /** 条件・向き。要らない型は空。 */
  with: readonly string[];
}
/** 機械が読む形と、その読み（続きの「この日まで」は型の問いに含まれるので、読みでは省く）。 */
export const idOf = (t: TypeId): string => [t.type, t.item, t.range, ...t.with].join("/");
export const readingOf = (t: TypeId): string => [BASIC_TYPES[t.type].name, SUBJECTS[t.item], ...(t.range === "untilDay" ? [] : [RANGES[t.range]]), ...t.with.map((w) => CONDITIONS[w])].join("-");

/** 意味の台帳（MEANINGS）の 1 行を「型-対象」に。0・1 で書かれた向きは、ここで向きの id に直す。知らない演算は null（一覧に載らないだけ）。 */
export function typeIdOfMeaning(m: Meaning): TypeId | null {
  const op = m.op.replace(/@\d+$/, "");
  const p = m.params ?? {};
  const base = { by: op, item: m.var };
  switch (op) {
    case "agg.mean":
      return { ...base, type: "value", range: "period", with: ["mean"] };
    case "agg.sum":
      return { ...base, type: "value", range: "period", with: ["sum"] };
    case "agg.count":
      return m.threshold ? { ...base, type: "count", range: "period", with: [m.threshold] } : null;
    case "agg.streak":
      return m.threshold ? { ...base, type: "streak", range: "untilDay", with: [p.meets === 0 ? `not.${m.threshold}` : m.threshold] } : null;
    case "agg.extreme":
      return { ...base, type: "value", range: "period", with: ["edge", p.lowest === 1 ? "low" : "high"] };
    case "day.delta":
      return { ...base, type: "diff", range: "prevDay", with: [] };
    case "day.run":
      return { ...base, type: "streak", range: "untilDay", with: [p.up === 1 ? "up" : "down"] };
    default:
      return null;
  }
}

const each = (by: string, type: BasicType, items: readonly string[], range: RangeId, ...withs: readonly (readonly string[])[]): TypeId[] =>
  items.flatMap((item) => (withs.length ? withs : [[]]).map((w) => ({ by, type, item, range, with: w })));
const TEMPS = ["day.max", "day.min", "day.temp"] as const;
const MAX_MIN = ["day.max", "day.min"] as const;
const BOTH = [["high"], ["low"]] as const;
const SPREAD = ["day.range", "day.sun", "day.dew"] as const;
const SAME_SEASON = "shared/claims/sameSeason.ts#sameSeasonOf";
const MONTH_DAYS = "shared/claims/monthDays.ts#monthDaysOf";
const RAIN_RANGE = "shared/claims/rainRange.ts#rainRangeOf";
const SEASON_SPREAD = "shared/claims/seasonSpread.ts#seasonSpreadOf";

/** 意味の台帳に無い「型-対象」。 */
const OTHERS: readonly TypeId[] = [
  ...each("standing.rank", "rank", [...TEMPS, "day.sun"], "period", ...BOTH),
  ...each(SAME_SEASON, "rank", MAX_MIN, "since1978d7", ...BOTH),
  ...each(SAME_SEASON, "rank", ["day.rain"], "since1978d7", ["rainDay", "high"]),
  ...each(MONTH_DAYS, "rank", ["day.rain"], "since1978month", ["rainDay", "high"], ["rainDay", "low"]),
  ...each("shared/claims/monthDays.ts#monthDryRunOf", "streak", ["day.rain"], "monthToDay", ["not.rainDay"]),
  ...each("shared/claims/tenMinutes.ts#rainMarksOf", "streak", ["hour.rain"], "tenMinutes"),
  ...each("shared/claims/tenMinutes.ts#sunMarksOf", "streak", ["hour.sun"], "tenMinutes"),
  ...each("shared/claims/tenMinutes.ts#windRunsOf", "streak", ["hour.direction"], "tenMinutes"),
  ...each("shared/claims/tenMoves.ts#stillOf", "streak", ["hour.temp"], "tenMinutes"),
  ...each("shared/claims/monthTop.ts#monthTopOf", "rank", ["day.range", "day.windMax", "day.gust"], "monthToDay", ...BOTH),
  ...each("shared/claims/tenMoves.ts#dewMoveOf", "diff", ["hour.dew"], "tenMinutes", ["edge", "high"], ["edge", "low"]),
  ...each("shared/claims/threeHourly.ts#threeHourlyOf", "diff", ["hour.temp"], "forecast17"),
  ...each(RAIN_RANGE, "rank", ["day.rain"], "recent5d30", ["rainDay", "high"]),
  ...each(SEASON_SPREAD, "rank", SPREAD, "recent5d15", ...BOTH),
  ...each("shared/claims/share.ts#shareOf", "count", ["day.rain"], "period", ["rain10Day", "share"]),
  ...each(MONTH_DAYS, "count", ["day.rain"], "monthToDay", ["rainDay"]),
  ...each(MONTH_DAYS, "count", ["day.max"], "monthToDay", ["summerDay"], ["midsummerDay"]),
  ...each(MONTH_DAYS, "count", ["day.min"], "monthToDay", ["winterDay"]),
  ...each("shared/dayKinds.ts#tallyKinds", "count", ["day.weather"], "period", ["mostKind"]),
  ...each(RAIN_RANGE, "count", ["day.rain"], "recent5d30", ["rainDay", "share"]),
  ...each(SEASON_SPREAD, "count", ["day.sun"], "recent5d15", ["zeroHours", "share"]),
  ...each("temp.change", "diff", ["hour.temp"], "thisDay"),
  ...each("shared/claims/prevHours.ts#nightFallOf", "diff", ["hour.temp"], "from17"),
  ...each("shared/claims/prevHours.ts#hourDiffOf", "diff", ["hour.temp", "hour.dew"], "prevDayHours"),
  ...each("shared/claims/feelReason.ts#feelReasonOf", "diff", ["hour.utci"], "prevDayHours"),
  ...each("shared/claims/feelReason.ts#exposuresOf", "diff", ["hour.utci"], "prevDayHours", ["exposures"]),
  ...each("shared/claims/feelReason.ts#partsOf", "diff", ["hour.utci"], "prevDayHours", ["parts"]),
  ...each("shared/claims/feelReason.ts#cancelOf", "diff", ["hour.utci"], "prevDayHours", ["cancel"]),
  ...each("shared/claims/feelReason.ts#againstOf", "diff", ["hour.utci"], "prevDayHours", ["against"]),
  ...each("shared/claims/feelFlow.ts#turnOf", "diff", ["hour.utci"], "prevDayHours", ["turn"]),
  ...each("shared/claims/feelReason.ts#feelStepsOf", "diff", ["hour.utci"], "prevPart"),
  ...each("shared/claims/prevHours.ts#hourStepOf", "diff", ["hour.temp", "hour.dew"], "thisDay", ["edge", "high"], ["edge", "low"]),
  ...each("shared/wpe/publicPeriod.ts#pairDiffOf", "diff", [...TEMPS, "day.rain", "day.sun"], "pairedPeriod"),
  ...each("shared/x1/near.ts#nearAll", "diff", ["day.max"], "nearDays"),
  ...each("shared/usual.ts#usualOf", "place", MAX_MIN, "recent5d15"),
  ...each("shared/wpe/ops/standing.ts#normalStep", "place", TEMPS, "normalDay"),
  ...each(RAIN_RANGE, "place", ["day.rain"], "recent5d30", ["rainDay"]),
  ...each(SEASON_SPREAD, "place", SPREAD, "recent5d15"),
  ...each("standing.stats", "value", TEMPS, "period", ["stats"]),
  ...each("hour.mean", "value", ["hour.*"], "sameHours", ["mean"]),
  ...each("hour.median", "value", ["hour.*"], "sameHours", ["median"]),
  ...each("radiation.midday", "value", ["hour.radiation"], "midday", ["mean"]),
];
/** 今ある「型-対象」を、型の順に。 */
export const TYPE_IDS: readonly TypeId[] = (Object.keys(BASIC_TYPES) as BasicType[]).flatMap((k) =>
  [...MEANINGS.map(typeIdOfMeaning).filter((t): t is TypeId => t !== null), ...OTHERS].filter((t) => t.type === k),
);
