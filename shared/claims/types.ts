// 主張の正本の形（段2 土台の設計 第5版 柱3、工程2）。値・結果の種類・条件・保証・出どころ・問いへの答えを 1 つに持つ。
// 工程2 は「移すだけ」：今ある関数（日の行の dayHighLow・行の雨、月の集計 statsOf の結果、組の差 PairDiff）から主張を作り、
// 今の出力と同じ言葉になることを照らす（test/claims）。画面の部品はまだ主張を使わない（工程3〜5 で 1 経路ずつ移す）。
// 共通化は 2 つ目の実例で確かめてから（意味の契約 5）：実例は「今日の最高・最低・雨」と「月の雨の合計」。広げる前に、
// 上限・推定・不明・断った・確定前・複数の特徴量を小さな入力で確かめる（設計 柱3 の決まりの最後）。

/** 粒度（設計 柱3 の意味の鍵）。 */
export type Grain = "hour" | "day" | "dekad" | "month" | "year";

/**
 * 比べ方と相手。
 * - sameDate：前年の同じ日付（今日・この先 3 日）
 * - sameWeekday：前年同曜日（364 日前、月の比べ）
 * - common：年の比べの、両方の年にある日だけの差（R3-01）
 * - calendar：年の比べの、共通の日に片側にしかない日を足した差（暦の差、R3-01）
 */
export type Partner = "sameDate" | "sameWeekday" | "common" | "calendar";

/**
 * 意味の鍵（SA-02）：何を比べるか。深さや部品の名前は入れない。
 * side：a＝見ている側の単独の値、b＝相手の側の単独の値、diff＝組で比べた差。単独の値と組の差は別の主張（SA-02）。
 */
export interface ClaimKey {
  place: string;
  item: "max" | "min" | "rain";
  grain: Grain;
  /** 対象の集まり：[from, to]（両端を含む日付）と、選んだ日々・時間帯（段3 の最初の条件 2、SA-C-10）。 */
  span: ClaimSet;
  side: "a" | "b" | "diff";
  /** 比べ方と相手。単独の値（a・b）でも、どの比べの側かを持つ（無ければ比べない値）。 */
  partner?: Partner;
  /** 定義の版（意味の台帳の id。例 period.rainTotal）。 */
  def: string;
}

/**
 * 対象の集まり（段3 の最初の条件 2、段2 完了審査 A の SA-C-10）。端の 2 日だけでは、11/1〜30 の全部と 11/1・11/30 だけと
 * 朝だけが同じ鍵になる（月の概要は選んだ日々と時間帯で数が変わる）。設計 柱3 のとおり、鍵に選んだ日々と時間帯を入れる。
 * - days：選んだ日々を続きの区間で書いたもの（"2026-11-01..2026-11-03,2026-11-07"）。from〜to の日が全部なら持たない。
 * - bands：時間帯の id（並べた順、"+" でつなぐ）。1 日まるごとなら持たない。
 * 同じ集まりは同じ形になる（並びと重なりによらない）。鍵どうしは claimKeyText で比べる。
 */
export interface ClaimSet {
  from: string;
  to: string;
  days?: string;
  bands?: string;
}

/**
 * 結果の種類（SA-05）：確定・下限・上限・推定・不明。不明のわけは「定義されない」「資料不足」「読み込み中」「組が足りない」を分ける。
 * 打ち切り（以上・より上・以下・未満）は値と一緒に持つ（視程の 20km 以上、R3-05）。工程2 の 2 つの実例では使わない。
 */
import type { NoValueWhy } from "../types";

export type ValueKind = "fixed" | "lower" | "upper" | "estimate" | "unknown";
/**
 * 不明のわけ（段3 の最初の条件 1、12/14 渡辺さん：正本は値が無いわけの正本 NoValueWhy）。
 * データの側のわけ（対象外・取れません・欠測・まだ・取得失敗・一部だけ・判定できない・観測値なし）は NoValueWhy をそのまま使う
 * （言葉と説明は shared/availability.ts の NO_VALUE、決め方は whyMissing）。NoValueWhy に当たらない 4 つだけを主張の側に持つ
 * （CLAIM_ONLY_WHY）：読み込み中（アプリの状態）・資料不足（値はあるが統計に使わない）・組が足りない（差を作れない）・定義されない（計算できない）。
 * 前の言葉との対応：missing → undetermined（過ぎた日で行が見つからない。S-05）、failed・outside はそのまま。
 */
export type UnknownWhy = NoValueWhy | ClaimOnlyWhy;
export type ClaimOnlyWhy = "loading" | "insufficient" | "short" | "undefined";
/** 主張の側だけのわけの名前（NoValueWhy の名前は NO_VALUE）。型で全部を持つので、足し忘れは型で落ちる。 */
export const CLAIM_ONLY_WHY: Record<ClaimOnlyWhy, string> = {
  loading: "読み込み中",
  insufficient: "資料不足",
  short: "比べられる組が足りない",
  undefined: "定義されない",
};
export interface ClaimValue {
  kind: ValueKind;
  v: number | null;
  unit: "℃" | "mm";
  why?: UnknownWhy;
  censor?: ">=" | ">" | "<=" | "<";
}

/** 印（SA-03）：項目と側ごと。行全体ではなく、この主張の値に付く。 */
export interface ClaimMarks {
  forecast?: true;
  provisional?: true;
  insufficient?: true;
  /** 気象庁の表が「--」（現象なし、品質 none）。「雨なし」と言えるのはこのときだけ（DS-10）。 */
  noPhenomenon?: true;
}

/** 条件：期間の日数・使った組・相手の無い日。意味を変える条件はこの値に結ぶ（柱2 の 3）。 */
export interface ClaimConds {
  expectedDays?: number;
  pairs?: number;
  expectedPairs?: number;
  /** 組の差で、組だけで数えた両側の値（見せる桁の差を作るため。N9）。 */
  pairA?: number;
  pairB?: number;
  /** 片側にしかない日（相手の無い日。shared/calendar.ts の暦の決まり）で、値を足した日。 */
  onlyUsed?: string[];
  /** 片側にしかない日で、値が無くて足さなかった日。 */
  onlyUnused?: string[];
}

/** 比べの向き（R2-01・L2）：6 つ。向きは組の差からだけ作る（単独の値からは作らない）。 */
export type Direction = ">" | ">=" | "=" | "<=" | "<" | "unknown";

export interface Claim {
  key: ClaimKey;
  value: ClaimValue;
  marks: ClaimMarks;
  conds: ClaimConds;
  guarantee: "observed" | "forecast" | "estimate" | "convention";
  /** 出どころ：どの関数・公開の入口から作ったか。 */
  source: string;
  /** 問いへの答え：組の差の主張だけが持つ。 */
  answer?: { dir: Direction; why?: string };
}
