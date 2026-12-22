// 値が無いときの理由と、観測の方法の区間（2026-11-25 渡辺さん「データが無い、存在しないと取得期間対象外を表示を分けるべき」
// 「いつからいつまでの以前のデータまでなら存在するはずかを計算した上で分けて表示の管理をすべき」）。
//
// 項目ごとに「いつから値が有るはずか」と「観測の方法がいつ変わったか」を1か所に持ち、画面はここから理由を決める。
// 調べた根拠は Project の資料「データの有効区間と「無い」の分け方_調査.md」と docs/data-map.md。
//   - 気象庁の過去の気象データ：気象台の日別・時別は観測開始から（アプリは FIRST_DAY から）。時別の日照・日射・降雪・積雪・
//     天気・視程は 1989年4月から（www.data.jma.go.jp/stats/mdrr/man/kikan.html）。
//   - 高知の天気・視程：2020-02-03 の昼（12〜15時のどこか）に目視から自動に（目視観測通報の自動化、2019-12-26 のお知らせ）。
//     それより前は3時間ごとの目視、後は毎時の視程計・自動の天気。値は出すが、またいで比べない（11/25 渡辺さん）。
//
// 理由（NoValueWhy）は8つ：対象外・取れません・欠測・まだ・取得失敗・一部だけ（値は出す）・判定できない（12/4、R3-04）・観測値なし（///、12/4）。比べられない差は別（comparable）。

import { FIRST_DAY } from "./dates";
import { neededHours } from "./wpe/needed";
import { inRevalidation } from "./fixed";
import { isKnownCell } from "./jmaCell";
import { DEFAULT_LAT_LON, nightHour, radiationNightHour, stationLatLon } from "./sunTimes";
import type { NoValueWhy, WeatherRow } from "./types";

// 値が無いわけの種類（型の本体は shared/types.ts。WPE の結果の型が読むので、このファイル全体を演算の指紋に入れないため：M6 試験 C-08）。
export type { NoValueWhy } from "./types";

/** 理由ごとの名前と、ⓘ の説明。アイコンは src/ui/NoValue.tsx。 */
/** statLabel：日の値（統計値）の欄で使う名前（無ければ label）。 */
export const NO_VALUE: Record<NoValueWhy, { label: string; note: string; statLabel?: string }> = {
  outside: { label: "対象外", note: "この日は元から値がありません（観測・提供が始まる前、または予報の範囲の外）" },
  gone: { label: "取れません", note: "提供元が消し、こちらも取れなかった値です" },
  absent: { label: "欠測", note: "提供元が値を出していません（観測の欠測・点検など。気象庁の表では ×）" },
  // 「まだ」は予約（12/4 から、どこからも出していない。外部レビュー第8回 R8-02）。提供元が未公表であることを示す根拠
  // （提供元の明示の状態、その項目に結びついた確かな公表の予定）があるときだけ使う。空欄・未公表の印・日付・アプリの取得の予定・
  // 予報の対象の時刻より前であることは、その根拠にならない。アプリの取得中・取得待ちは読み込みの状態（骨組み）として示す。
  pending: { label: "まだ", note: "まだ出ていません（出る時刻の前、または速報の途中）" },
  failed: { label: "取得失敗", note: "有るはずの値を取れませんでした。取り直してください" },
  partial: { label: "一部だけ", note: "一部の時間だけから出した値です" },
  undetermined: { label: "判定できない", note: "提供元の記録が空欄（または、このアプリが読めない書き方）で、まだ出ていないのか、観測していないのかを、記録からは決められません" },
  // 気象庁の凡例で /// は「欠測、または観測していない」（12/4 17:54 渡辺さんの訂正：欠測とは言い切らない）。
  unobserved: { label: "観測値なし", statLabel: "統計値なし", note: "欠測または未観測を示す記号（///）です" },
};

/** 理由の名前。stat：日の値（統計値）の欄（「観測値なし」を「統計値なし」と言う）。 */
export function noValueName(why: NoValueWhy, opts: { stat?: boolean } = {}): string {
  const v = NO_VALUE[why];
  return (opts.stat && v.statLabel) || v.label;
}

/**
 * 資料不足（DS-10、2026-12-01 渡辺さん Q10）：気象庁の表で「]」の付いた値。値は表のまま出して「資料不足」を添え、
 * 順位・統計値・まとめの文には使わない。画面は row[field] を計算に使う前にここで確かめる。
 */
export const INSUFFICIENT = {
  label: "資料不足",
  note: "気象庁の表で「]」の付いた値です。その日の観測の一部が欠けていて、統計には使えません（値は表のまま出します）",
};
export const isInsufficient = (row: Pick<WeatherRow, "quality"> | null | undefined, field: string): boolean => row?.quality?.[field] === "insufficient";

/** 計算・まとめの文に渡す形：資料不足の欄を null にした写し（品質の印は残す）。資料不足が無ければ同じ行を返す。 */
export function withoutInsufficient<R extends WeatherRow | null>(row: R): R {
  if (!row) return row;
  const ins = Object.entries(row.quality ?? {}).filter(([, q]) => q === "insufficient").map(([k]) => k);
  if (!ins.length) return row;
  return { ...row, ...Object.fromEntries(ins.map((k) => [k, null])) };
}

/** 比べられない差の名前と説明（空気の内訳の斜線と同じ考え）。 */
export const INCOMPARABLE = { label: "比べられない", note: "観測の方法が違う日どうしは比べません" };

interface Method {
  /** この日から（日本時間の日付）。 */
  from: string;
  id: string;
  /** ⓘ に出す説明。 */
  note: string;
}

interface Availability {
  /** 実績（観測）の値が有るはずの最初の日。1日の値を時別から出す項目は、時別の始まり。 */
  from: string;
}

const HOURLY_EXTRA_FROM = "1989-04-01";
const AUTO_FROM = "2020-02-03";

/** 行の項目（WeatherRow のキー）ごと。書いていない項目は FIRST_DAY から、方法の区間なし。 */
const ITEMS: Record<string, Availability> = {
  sun: { from: FIRST_DAY },
  radiation: { from: HOURLY_EXTRA_FROM },
  snow: { from: FIRST_DAY },
  snowDepth: { from: FIRST_DAY },
  weather: { from: HOURLY_EXTRA_FROM },
  visibility: { from: HOURLY_EXTRA_FROM },
};

export const availabilityOf = (field: string): Availability => ITEMS[field] ?? { from: FIRST_DAY };

/**
 * 観測の方法の区間（古い順）。区間をまたぐ日どうしは比べない。境の日（切り替わった日）はどちらとも比べない。
 * 方法の変わり目の事実は、下の変わり目（CHANGES の `method`）の1か所に持つ（外部レビュー第4回 R4-09：前は同じ 2020-02-03 の
 * 自動化を、ここの methods と CHANGES の2か所に書いていた）。最初の区間は、その項目の値が有るはずの最初の日から。
 */
function methodsOf(field: string): Method[] | undefined {
  const cs = changesOf(field).filter((c) => c.method);
  if (!cs.length) return undefined;
  return [{ from: availabilityOf(field).from, ...cs[0].method!.before }, ...cs.map((c) => ({ from: c.from, ...c.method!.after }))];
}

/** その日の観測の方法（区間の id）。切り替わった日は "mixed"、区間が無い項目は null。 */
export function methodOf(field: string, date: string): string | null {
  const ms = methodsOf(field);
  if (!ms) return null;
  if (ms.some((m, i) => i > 0 && m.from === date)) return "mixed";
  let id: string | null = null;
  for (const m of ms) if (date >= m.from) id = m.id;
  return id;
}

export const methodNote = (field: string, date: string): string | null => {
  const id = methodOf(field, date);
  if (id === "mixed") return "観測の方法が切り替わった日";
  return methodsOf(field)?.find((m) => m.id === id)?.note ?? null;
};

/** 2つの日の値を比べてよいか（観測の方法が同じ区間か）。片方が無ければ true（比べる値が無いだけ）。 */
export function comparable(field: string, a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || !methodsOf(field)) return true;
  const ma = methodOf(field, a);
  const mb = methodOf(field, b);
  return ma !== "mixed" && mb !== "mixed" && ma === mb;
}

// ---- 測り方の変わり目の事実（計算・調査のため。2026-12-03 渡辺さん） --------------------------------------
//
// 「画面に出さなくても、内部では分かるようにしておく。自分たちが計算や調査をするうえでの事実の把握」。
// 変わり目のうち `method`（観測の方法）を持つものだけが、上の methodOf・comparable（画面の「比べられない」）に効く。ほかは**画面を
// 変えない**。
// 計算（後で肌感の風の補正の分かれ目に使う見込み）・調査のスクリプトは changesOf / changesBetween / anemometerHeightOn で見る。
// 地点は高知（47893）だけ（ITEMS と同じ前提）。棚卸しは Project の資料「データの品質と測り方の変わり目_棚卸し.md」。

export interface ObsChange {
  /** この日から変わった（日本時間の日付）。時期が幅でしか分からないときは幅の始まり。 */
  from: string;
  /** 時期が幅でしか分からないときの幅の終わり。ちょうどの日が分かっていれば無し。 */
  to?: string;
  what: string;
  /** 気象庁が統計を切断したか（前後を同じ物差しとして扱っていない）。分からなければ無し。 */
  statCut?: boolean;
  /** 測器の高さ（m）が変わったとき：前と後。 */
  height?: { before: number; after: number };
  /** 観測の方法が変わったとき：前と後（画面の「比べられない」に使う。methodOf・comparable）。 */
  method?: { before: Omit<Method, "from">; after: Omit<Method, "from"> };
  /** 高知でそのとおりと確かめたか。false は「全国の変更で、高知の日付は未確認」など。 */
  confirmed: boolean;
  source: string;
}

// 高知の変わり目の正本は、気象庁の「地上気象観測 統計切断情報ファイル」（discnt_sfc.csv）と「地点情報履歴ファイル」（smaster.index）。
// 2026-12-11 に取り、高知の行を research/station-history/ に置いた（道B、渡辺さん A：原本を機械で読んでから直す）。statCut は、
// 統計切断情報の要素ごとの判定（1 切断／2 接続／4 器差補正／5 接続・移転補正値のためデータ蓄積中）で、1 のときだけ true。
// アプリの研究の区切り（12/9 の決まり：観測方法の変わり目で区切る）は statCut によらない。気象庁が接続とした変わり目でも区切る。
const SRC_DISCNT = "気象庁 地上気象観測 統計切断情報ファイル discnt_sfc.csv（2026-12-11 取得、research/station-history/discnt_47893.csv）";
const SRC_SMASTER = "気象庁 地上気象観測 地点情報履歴ファイル smaster.index（2026-12-11 取得）";
const MOVE_2023 = "高知地方気象台の風向風速計と日照計の移設（高知市比島町→江陽町）。アメダス番号 74181→74182";
const SRC_2023 = `気象庁 お知らせ 2023-01-31（www.data.jma.go.jp/add/suishin/oshirase/pdf/20230131.pdf）・${SRC_DISCNT}`;
const SRC_HOMOG = "気象庁 第3章 品質と均質性（www.jma.go.jp/jma/kishou/know/stats/dounyu_3.html）";
const WIND_2023: ObsChange = {
  from: "2023-03-02",
  what:
    `${MOVE_2023}。風向風速計の高さ 15.5 m → 58.8 m。気象庁の統計切断情報では接続（平均風速は区分 5：移転補正値を出すためのデータをためている途中。` +
    "最大風速・最大瞬間風速・最多風向は接続）。お知らせ（2023-01-31・02-13）は風の統計の切断としていたが、統計切断情報ファイルに合わせる。" +
    "前後で高さと場所が違うので、研究では区切る（12/9 の決まり）",
  statCut: false,
  height: { before: 15.5, after: 58.8 },
  confirmed: true,
  source: SRC_2023,
};
const AUTO_2020: ObsChange = {
  from: AUTO_FROM,
  what: "目視観測の自動化（天気は自動の判別、視程は視程計。快晴・薄曇が無くなり、降水・もや などが入る。雲量の観測は終わり）",
  method: { before: { id: "visual", note: "目視（3時間ごと）" }, after: { id: "auto", note: "視程計・自動の天気（毎時）" } },
  confirmed: true,
  source: "目視観測通報の自動化のお知らせ（2019-12-26）",
};

/** 地点そのものの変わり目（どの項目にもかかわる）。 */
const SITE_CHANGES: ObsChange[] = [
  {
    from: "1977-04-11",
    what:
      "観測所の移転（統計切断情報：南西へ約 1.9 km、露場は約 50 m）。気象庁は全要素を接続（統計を切らない）。地点情報履歴では、緯度・経度と" +
      "風向風速計・気圧計の高さが 1977-06-21 から変わる。庁舎の本町への移転は 1977 年 3 月（沿革）",
    statCut: false,
    confirmed: true,
    source: `${SRC_DISCNT}・${SRC_SMASTER}・高知地方気象台 沿革（www.data.jma.go.jp/kochi/enkaku.html）`,
  },
];

const SAMPLING_NOTE = "統計切断情報ファイルに高知の行は無い（2026-12-11 確認）";

/** 項目（WeatherRow のキー）ごとの変わり目。 */
const CHANGES: Record<string, ObsChange[]> = {
  wind: [WIND_2023],
  windMax: [
    { from: "2008-06-25", what: "日最大風速のサンプリング間隔の変更（10 分→1 分）。気象庁は接続", statCut: false, confirmed: true, source: SRC_DISCNT },
    WIND_2023,
  ],
  gust: [
    { from: "2007-12-04", what: "瞬間風速の観測方法の変更（0.25 秒→3 秒）。気象庁は接続", statCut: false, confirmed: true, source: SRC_DISCNT },
    WIND_2023,
  ],
  direction: [WIND_2023],
  sun: [
    { from: "1987-01-01", what: "日照計の変更（ジョルダン式→回転式）。気象庁は器差補正をして統計を続ける（区分 4）", statCut: false, confirmed: true, source: SRC_DISCNT },
    {
      from: "2023-03-02",
      what: `${MOVE_2023}。日照計の高さ 8.6 m → 57.4 m。日照時間は接続（区分 5：移転補正値を出すためのデータをためている途中）。移設で欠測あり`,
      statCut: false,
      confirmed: true,
      source: SRC_2023,
    },
  ],
  max: [{ from: "2003-01-01", to: "2003-12-31", what: `日最高気温のサンプリング間隔の変更（全国、2003 年ほか）。高知の日付は未確認。${SAMPLING_NOTE}`, confirmed: false, source: SRC_HOMOG }],
  min: [{ from: "2003-01-01", to: "2003-12-31", what: `日最低気温のサンプリング間隔の変更（全国、2003 年ほか）。高知の日付は未確認。${SAMPLING_NOTE}`, confirmed: false, source: SRC_HOMOG }],
  weather: [AUTO_2020],
  visibility: [AUTO_2020],
};

/** その項目の変わり目（古い順）。地点そのものの変わり目も入る。 */
export function changesOf(field: string): ObsChange[] {
  return [...SITE_CHANGES, ...(CHANGES[field] ?? [])].sort((a, b) => a.from.localeCompare(b.from));
}

/**
 * 2つの日の間にある変わり目（順は問わない）。時期が幅でしか分からない変わり目は、2つの日の間に幅が少しでもかかれば入れる
 * （またいだかもしれない）。どちらかの日が無ければ空。
 */
export function changesBetween(field: string, a: string | null | undefined, b: string | null | undefined): ObsChange[] {
  if (!a || !b) return [];
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  return changesOf(field).filter((c) => lo < (c.to ?? c.from) && c.from <= hi);
}

/**
 * 高知の風向風速計の高さ（m）の履歴。地点情報履歴ファイル（smaster.index、高さは 1971-01-01 から記録）の区間の始まりと高さ。
 * 0.1〜0.2 m の小さな変化は変わり目（CHANGES）には入れない。2023-03-02 は WIND_2023 と同じ。
 */
const ANEMOMETER_HEIGHTS: { from: string; height: number }[] = [
  { from: "1971-01-01", height: 14.6 },
  { from: "1977-06-21", height: 15.4 },
  { from: "1999-12-21", height: 15.3 },
  { from: "2012-12-13", height: 15.5 },
  { from: WIND_2023.from, height: WIND_2023.height!.after },
];

/**
 * その日の高知の風向風速計の高さ（m）。地点情報履歴に記録の無い 1971 年より前は、最初の記録の高さを certain: false で返す。
 * 予報の風（10 m）には使わない。2023-03-02 の移設は高さと場所（比島町→江陽町）が同時に変わったので、高さだけで風をつなぐことは
 * できない。前後をそろえるときは「旧観測地点の 15.5 m 相当への統計換算」（#725、research/black-globe-estimate の wconv）として扱い、
 * 換算は 4〜10 月の風で作ったもの（冬は未検証）と書く（12/3 外部レビュー）。
 */
export function anemometerHeightOn(date: string): { height: number; certain: boolean } {
  let out = { height: ANEMOMETER_HEIGHTS[0].height, certain: false };
  for (const h of ANEMOMETER_HEIGHTS) if (date >= h.from) out = { height: h.height, certain: true };
  return out;
}

/**
 * 疑問値（気象庁の表で「#」の付いた値、2026-12-03 渡辺さん 案A）：印だけ。計算・画面は今のまま（品質は値の様子どおり）。
 * 気象庁は疑問値を統計に使わない。使うかどうかは使い道ごとに後で決める。元の文字（raw）が正本。
 */
export const isDoubtful = (row: Pick<WeatherRow, "raw"> | null | undefined, field: string): boolean => /#/.test(row?.raw?.[field] ?? "");

/** 何時間そろえば日の値を出すか（DS-09）。数の正本は shared/wpe/needed.ts（WPE の演算も読むので小さなファイルに：M6 集計の契約 案A）。 */
export { MIN_HOURS } from "./wpe/needed";

/** 時別の値から1日の最小・最大・中央値を出すのに要る時間の数。目視の区間は3時間ごと（1日8回）なので7回。観測の方法はここで決める。 */
export function minHoursFor(field: string, date: string | undefined, usual: number): number {
  return neededHours(usual, !!date && methodOf(field, date) === "visual");
}

export interface WhyInput {
  /** 行の項目（WeatherRow のキー）。 */
  field: string;
  date: string;
  /** 日の取得の状態（store の DayView・HourView の state）。 */
  state: "empty" | "ready" | "error" | "outside";
  /** 時別から出す項目のとき、時別の取得の状態。 */
  hoursState?: "empty" | "ready" | "error" | "outside";
  /** その日の行（日別）、または時別の行。 */
  rows?: (WeatherRow | null | undefined)[];
  /** 予報の行か。 */
  forecast?: boolean;
  /** rows が時別の行か（夜の日照・日射の空欄を見分ける）。 */
  hourly?: boolean;
  /** 地点（気象庁の地点番号）。夜かどうかの日の高さに使う。 */
  station?: string;
}

/**
 * 値が無いときの理由。読み込み中は null（骨組みを出す）。
 * 順番：取得失敗 → 対象外 → 取得失敗（保存が古い形で項目そのものが無い） → 欠測（元の表に ×） → 観測値なし（///：欠測または未観測）
 * → 判定できない（空欄・行の無い日・値はあるのに出せないとき。欠測と言うのは元の表に × のときだけ：S-05）。
 * 12/4（R3-04・R3-11、渡辺さん）：空欄は、まだ出ていないのか観測していないのかを表から決められないので「判定できない」。
 * 取り込みが空欄から立てる未公表の印（unpublished）も、空欄だったことしか言わないので「まだ」の証拠にしない（日付でも、
 * 取得した日でも決めない）。印そのものは、取り直しの条件・確定の判定・値の採用が使うので残す。
 * 時間別の日照・日射の夜の空欄は、夜で現象が無いという理由がある空欄なので、判定できないに数えない（shared/sunTimes.ts nightHour）。
 */
export function whyMissing(x: WhyInput): NoValueWhy | null {
  if (x.state === "outside" || x.hoursState === "outside") return "outside";
  if (x.state === "error" || x.hoursState === "error") return "failed";
  if (x.state === "empty" || x.hoursState === "empty") return null;
  if (!x.forecast && x.date < availabilityOf(x.field).from) return "outside";
  const rows = (x.rows ?? []).filter((r): r is WeatherRow => !!r);
  // 行の無い過ぎた日は、元の表に × があったとは言えないので「判定できない」（全体レビュー S-05。欠測は × のときだけ）。
  if (!rows.length) return x.forecast ? "outside" : "undetermined";
  // 行はあるのに項目そのものが無い：保存が古い形（#509 の視程）か、出どころがその項目を持たない
  if (!rows.some((r) => x.field in r) && !rows.some((r) => r.unpublished?.includes(x.field))) return x.forecast ? "outside" : "failed";
  const at = stationLatLon(x.station) ?? DEFAULT_LAT_LON;
  const cells = rows.map((r) => cellWhy(r, x.field, !!x.hourly, at));
  if (cells.includes("absent")) return "absent";
  if (cells.includes("unobserved")) return "unobserved";
  if (cells.includes("undetermined")) return "undetermined";
  // 値の無いマスがある（元の表の書き方が残っていない）は今までどおり欠測。どのマスにも値があるのに値が出せない
  // （今日の気圧で時間が足りない等）は、× ではないので「判定できない」（S-05）。
  return rows.some((r) => r[x.field] == null || r[x.field] === "") ? "absent" : "undetermined";
}

/** 時間別の表で、夜は空欄に書く項目（日照・日射）。 */
const NIGHT_BLANK = new Set(["sun", "radiation"]);

/** 1行のその項目の空き方：元の表に × → 欠測、/// → 観測値なし、空欄（または空欄から立てた未公表の印） → 判定できない。夜の日照・日射の空欄は理由あり。 */
function cellWhy(r: WeatherRow, field: string, hourly: boolean, at: { lat: number; lon: number }): "absent" | "unobserved" | "undetermined" | null {
  const v = r[field];
  if (v != null && v !== "") return null;
  const raw = r.raw?.[field];
  if (typeof raw === "string" && raw.includes("×")) return "absent";
  if (typeof raw === "string" && raw.includes("///")) return "unobserved";
  // 知らない書き方のマス（表の書き方が変わった合図。取得は値として使わない、shared/jmaCell.ts）：欠測とは言い切れないので「判定できない」（M6 試験 B-06b）
  if (typeof raw === "string" && !isKnownCell(raw)) return "undetermined";
  const blank = raw === "" || (r.unpublished?.includes(field) ?? false);
  if (!blank) return null;
  // 日射は観測時間（日の出の 30 分前〜日の入りの 30 分後）の外だけ、日照は太陽が地平線の下だけを「理由あり」とする（12/6）。
  const night = field === "radiation" ? radiationNightHour(r.date, r.n, at) : nightHour(r.date, r.n, at);
  if (hourly && NIGHT_BLANK.has(field) && !r.unpublished?.includes(field) && night) return null;
  return "undetermined";
}

// ---- 日ごとの観測の欠けの判定（12/22 渡辺さん、提案書「日ごとの観測の欠けを確かめる見張り」の契約） ----------------
//
// whyMissing は画面で言うわけ、こちらは点検のための分け方：その欠けが正当か（気象庁の側の事情か）、こちらの取得・読み取りの
// 問題かを分ける。whyMissing では「判定できない」に混ざる「列が無い・知らない書き方」を「読めない」に分ける。値は変えない（埋めない）。

/** 点検する項目：月の概要の数が使う5つ。 */
export const OBS_GAP_FIELDS = ["temp", "max", "min", "rain", "sun"] as const;
export type ObsGapField = (typeof OBS_GAP_FIELDS)[number];

export type ObsGap = "untaken" | "unreadable" | "insufficient" | "absent" | "waiting" | "unexplained";

/** 種類ごとの名前と、正当か（true 正当・false 正当でない・null まだ言えない）。並びは判定の順。 */
export const OBS_GAP: Record<ObsGap, { label: string; justified: boolean | null }> = {
  untaken: { label: "取れていない", justified: false },
  unreadable: { label: "読めない", justified: false },
  insufficient: { label: "資料不足", justified: true },
  // × は欠測、/// は「欠測または観測していない」（NO_VALUE の unobserved）。どちらも気象庁が値なしと示した印。
  absent: { label: "気象庁の値なし（×・///）", justified: true },
  waiting: { label: "公表待ち", justified: null },
  unexplained: { label: "原因が不明", justified: false },
};
export const OBS_GAPS = Object.keys(OBS_GAP) as ObsGap[];

/** こちらが読めなかった欄か：表にその列が見つからなかった、または知らない書き方のマス。空欄（列はある）は読めた。 */
export function isUnreadable(row: WeatherRow, field: string): boolean {
  if (row[field] != null) return false;
  if (Array.isArray(row.columns) && !row.columns.includes(field)) return true;
  const raw = row.raw?.[field];
  return typeof raw === "string" && !isKnownCell(raw);
}

/**
 * 日ごとの観測の1日×1項目の欠け。上から順に当て、最初に当たった1つに決める。値があって使えるなら null。
 * row：その日の行（気象庁の日別の表から。無ければ null）。today：今日（日本時間の日付）。
 */
export function observedGap(row: WeatherRow | null | undefined, field: ObsGapField, today: string): ObsGap | null {
  if (!row) return "untaken";
  if (isUnreadable(row, field)) return "unreadable";
  if (isInsufficient(row, field)) return "insufficient";
  if (row[field] != null) return null;
  const raw = row.raw?.[field];
  if (typeof raw === "string" && /×|\/\/\//.test(raw)) return "absent";
  if (raw === "" && inRevalidation(row.date, today)) return "waiting";
  return "unexplained";
}
