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
 * 意味の鍵（SA-02、12/14 意味の鍵の独立審査で形を直した：鍵の書式 v2）：何を問うか。深さや部品の名前、表示の役は入れない。
 * - side：value＝1 つの集まりの値、diff＝組で比べた差。単独の値と組の差は別の主張（SA-02）。
 * - 単独の値は、画面のどちらの列（今年・前年）か、どの比べの側かを鍵に持たない（審査の判断 2、12/14 渡辺さん「おすすめで」）。
 *   同じ集まりの同じ値は、見る場所が違っても同じ鍵。列の役は Claim.role に置く。
 * - 差は、比べる相手の集まり（against）と比べ方（partner）を必ず持つ（MK-01：A が同じで B が違う差を同じ鍵にしない）。
 * - rev：定義の版（意味の台帳の rev。MK-07：意味を変えたら版を上げ、鍵が変わる）。
 */
interface KeyBase {
  place: string;
  item: "max" | "min" | "rain";
  grain: Grain;
  /** 対象の集まり：[from, to]（両端を含む日付）と、選んだ日々・時間帯（段3 の最初の条件 2、SA-C-10）。差では見ている側（A）。 */
  span: ClaimSet;
  /** 定義の id（意味の台帳の id。例 period.rainTotal）。 */
  def: string;
  /** 定義の版。 */
  rev: number;
  /**
   * 数の意味に効く決まりの版（12/15 意味の鍵の再審査 MK-07、shared/claims/rules.ts rulesOf）。例 "band.complete@1+pair.plan@1"。
   * 定義が同じでも、時間帯の決まり・比べ方の決まり・日の対象の決まりを変えれば、別の鍵になる。使わない決まりは入れない。
   */
  rules: string;
  /**
   * 1〜T 時の最高の T（X1、構想書 5 章 I-03）。12 時までの比べと 15 時までの比べは別の主張なので、T は意味の鍵に入れる。
   * 時刻で切らない量には持たない（前からある鍵の文字は変わらない）。
   */
  upTo?: number;
}
export type ClaimKey = (KeyBase & { side: "value" }) | (KeyBase & { side: "diff"; against: ClaimSet; partner: Partner | NearPartner | LowestPartner });
/**
 * 前後の日との比べ（X1、Project『X1_引き渡し_01_構想書第4.1版』5 章）。相手は 1 日・7 日前後の日。向きはいつも後の日 − 前の日で、
 * span が後の日、against が前の日。前年の比べ（Partner）とは別の問い（12/17 渡辺さん、E2：前年の比べは決定①のまま）。
 */
export type NearPartner = "near";

/**
 * 期間のいちばん低い値との比べ（12/18 渡辺さん、カード「主張に比べの相手を 1 つ足す」。shared/claims/periodLow.ts）。span が対象の日、
 * against が比べる期間（対象の日を含めない）。向きはいつも対象の日 − 期間のいちばん低い値。前年・前後の日の比べとは別の問い。
 */
export type LowestPartner = "periodLowest";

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
import { digitsOf } from "../shownDigits";
import type { NoValueWhy } from "../types";

export type ValueKind = "fixed" | "lower" | "upper" | "estimate" | "unknown";
/**
 * 不明のわけ（段3 の最初の条件 1、12/14 渡辺さん：正本は値が無いわけの正本 NoValueWhy）。
 * データの側のわけ（対象外・取れません・欠測・まだ・取得失敗・一部だけ・判定できない・観測値なし）は NoValueWhy をそのまま使う
 * （言葉と説明は shared/availability.ts の NO_VALUE、決め方は whyMissing）。NoValueWhy に当たらない 5 つだけを主張の側に持つ
 * （CLAIM_ONLY_WHY）：読み込み中（アプリの状態）・資料不足（値はあるが統計に使わない）・組が足りない（差を作れない）・断った（計算の入口が入力を使えないと言った。12/15）・定義されない（計算できない）。
 * 前の言葉との対応：missing → undetermined（過ぎた日で行が見つからない。S-05）、failed・outside はそのまま。
 */
export type UnknownWhy = NoValueWhy | ClaimOnlyWhy;
export type ClaimOnlyWhy = "loading" | "insufficient" | "short" | "refused" | "undefined" | "bandGap";
/** 主張の側だけのわけの名前（NoValueWhy の名前は NO_VALUE）。型で全部を持つので、足し忘れは型で落ちる。 */
export const CLAIM_ONLY_WHY: Record<ClaimOnlyWhy, string> = {
  loading: "読み込み中",
  insufficient: "資料不足",
  short: "比べられる組が足りない",
  // 計算の入口が入力を断った（取得の時刻が分からない日ばかり、など）。組が足りないのとは別のわけ（12/15 意味の鍵の再審査 MK-08・R10）。
  refused: "比べられない入力",
  undefined: "定義されない",
  // 時間帯で絞った日：選んだ時間帯の予定の時刻が欠けた（値が無い・資料不足・行が無い・同じ時刻が 2 つ）ので、帯の値にしなかった
  // （12/15 再審査 2 回目 MK-03 の残り：前は日の行の無いわけ（欠測など）を名乗っていた）。時刻ごとのわけは conds.bandMiss。
  bandGap: "選んだ時間帯の時刻が欠けた",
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
  /**
   * 今日ここまでの観測（12/14 意味の鍵の独立審査 判断 4、渡辺さん「おすすめで」）：予報を超えた観測に替えた今日の最高・最低。
   * 1 日の確定の最高ではない（このあと上がりうる）ので、最高は下限、最低は上限。soFarUntil は観測した最後の時刻（時）。
   */
  soFar?: true;
  soFarUntil?: number;
  /** 今日ここまでの極値を観測した時刻（時）。 */
  soFarAt?: number;
}

/** 条件：期間の日数・使った組・相手の無い日。意味を変える条件はこの値に結ぶ（柱2 の 3）。 */
export interface ClaimConds {
  expectedDays?: number;
  /** 計算の入口が断ったときのわけ（code は WPE の断りの名前）。 */
  refused?: { code: string; why: string };
  pairs?: number;
  expectedPairs?: number;
  /** 組の差で、組だけで数えた両側の値（見せる桁の差を作るため。N9）。 */
  pairA?: number;
  pairB?: number;
  /**
   * 使った組の A の日（12/14 意味の鍵の独立審査 MK-02）：選んだ集まり（鍵）とは別に持つ。同じ問いでも、欠けた日が違えば使った組が違う。
   * B の日は鍵の比べ方の計画から決まる。provisional は使った組の日のうち確定前の日（両側、C14）。
   */
  used?: ClaimSet;
  provisional?: string[];
  /** 片側にしかない日（相手の無い日。shared/calendar.ts の暦の決まり）で、値を足した日。 */
  onlyUsed?: string[];
  /** 片側にしかない日で、値が無くて足さなかった日。 */
  onlyUnused?: string[];
  /** 期間の値で、演算が使わなかった日とわけ（12/15 再審査 3 回目 K4-04。帯の日は bandDayOf のわけ）。 */
  excluded?: { date: string; why: string }[];
  /** 時間帯で絞った日の値にしなかったわけ（src/bandRow.ts bandDayOf の missing。hours は予定した時刻ごとのわけ）。 */
  bandMiss?: { why: string; hours?: { hour: number; why: string }[] };
  /**
   * 前後の日との比べの根拠（X1、構想書 5 章：鍵の外）。両側の値・作った人・発表・取得時刻・使った時刻と、読み取りの時点。
   * 発表や資料が新しくなっても鍵は変わらず、ここが変わる。差を後から確かめられる。why は差を作れなかったわけ（まだ・無い・断る）。
   */
  near?: { later?: NearSide; earlier?: NearSide; readAt: number; why?: { state: "wait" | "none" | "refused"; why: string } };
  /**
   * 期間のいちばん低い値との比べの根拠（shared/claims/periodLow.ts、鍵の外）。期間の値は WPE の答え（agg.extreme の Finding）のまま
   * （丸めない）。shown は見せる桁の両側と、その差（対象の日 − 期間。言葉の層はこの数と符号を読み、引き算しない）。
   * checked は対象の日の値と、期間の確かめた日のいちばん低い値の大小（速報の日が候補にあれば unknown。R5-05）。
   * request は WPE の入口を呼んだ意味・地点・期間（to は含まない）と、対象の主張の鍵の文字（R5-07）。
   */
  lowest?: {
    op: string;
    v: number;
    t: string;
    same: number;
    expected: number;
    used: number;
    unknownDays: number;
    limited: number;
    checked?: "higher" | "equal" | "lower" | "unknown";
    request?: { meaning: string; place: string; from: string; to: string; target: string };
    /** 期間で使わなかった日とわけ（WPE の採否 DayAdoption.excluded のまま。R6-05）。 */
    excluded?: { date: string; why: string }[];
    /** 期間の値の取得の時点（Finding.asOf.cutoff。同じ鍵でも、どの時点のデータから作ったかを分ける。R5-T21）。 */
    asOf?: string;
    /** 両側の値の種類（対象の日：確定か上限、期間のいちばん低い値：確定か上限）。差の種類（value.kind）だけでは、どちらの側が上限かを分けられない（R7-03）。 */
    kinds?: { target: "fixed" | "upper"; low: "fixed" | "upper" };
    shown?: { target: number; low: number; d: number; digits: number };
  };
}

/** 前後の日との比べの片側の根拠（X1）。 */
export interface NearSide {
  date: string;
  v: number;
  kind: "fixed" | "lower";
  maker: string;
  issuedAt?: string;
  fetchedAt?: number;
  hours?: number[];
  provisional?: true;
}

/** 項目ごとの見せる桁（MK-11）：差の向きは、この桁に丸めた値どうしで決める。呼ぶ側が桁を変えて別の向きを作らない。 */
export const CLAIM_DIGITS: Record<KeyBase["item"], number> = { max: digitsOf("℃"), min: digitsOf("℃"), rain: digitsOf("mm") };

/** 日の主張の定義の版（day.max・day.min・day.rain。意味の台帳の外の定義なので、ここで持つ）。 */
export const DAY_REV = 1;

/** 比べの向き（R2-01・L2）：6 つ。向きは組の差からだけ作る（単独の値からは作らない）。 */
export type Direction = ">" | ">=" | "=" | "<=" | "<" | "unknown";

/**
 * 保証の種類：何を根拠に成り立つか（確かさの強さは ValueKind が持つ。12/19 冬至の札の外部設計レビュー ST-01）。
 * convention＝暦などの取り決めと公表、computed＝定義・モデル・入力からの計算（日の出・日の入りなど）。観測の平均のような観測を根拠にする演算は observed のまま。
 */
export type ClaimGuarantee = "observed" | "forecast" | "estimate" | "convention" | "computed";

export interface Claim {
  key: ClaimKey;
  /** 表示の役：画面のどちらの列か（a＝見ている側、b＝相手の側）と、どの比べの列か。意味ではないので鍵の外（審査の判断 2）。 */
  role?: { side: "a" | "b"; partner: Partner };
  value: ClaimValue;
  marks: ClaimMarks;
  conds: ClaimConds;
  guarantee: ClaimGuarantee;
  /** 出どころ：どの関数・公開の入口から作ったか。 */
  source: string;
  /** 問いへの答え：組の差の主張だけが持つ。 */
  answer?: { dir: Direction; why?: string };
}
