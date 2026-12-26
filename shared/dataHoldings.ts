// 高知のデータの一覧の正本：何を、いつからいつまで、どこに持っているか（2026-12-26 渡辺さん「見ていないのか、取得していないのか、
// いつからいつまで何の値を持ち、何を分析できるのかを明示すべき」）。人が読む表（docs/data-holdings.md）は、ここから作る（npm run ledgers）。
//
// 保存する物を足したら、ここに 1 行を足す。足し忘れは test/data/data-holdings.test.ts が落とす（倉庫の種類・棚・気象の表を全部照らす）。
// 期間は、倉庫の実物の目録と `npm run archive -- check` で照らせる。

/** 終わりの決まり。lag：何日前まで／month：何か月前の月の終わりまで／day：その日まで（手で足す物）。 */
export type Until = { lag: number } | { month: number } | { day: string };
/**
 * 1 つの置き場所の、持っている期間（日本時間の日付、両はしを含む）。
 *   archive … 倉庫の控え（id は scripts/archive.mjs の種類）／shelf … 倉庫の棚（id は scripts/shelf.mjs の棚）／app … アプリの表（id は表の名前）
 *   site … 手元には無いが、出どころの頁からいまも取れる
 */
export interface Span { at: "archive" | "shelf" | "app" | "site"; id: string; from: string; until: Until; note?: string }
export interface Holding {
  id: string;
  name: string;
  /** 種類：観測／予報（気象庁が出した物）／計算（モデルの値。観測でも気象庁の発表でもない）／図（天気図・絵）／資料。 */
  kind: "obs" | "forecast" | "model" | "chart" | "doc";
  /** 中身（値の名前・細かさ・場所）。 */
  what: string;
  spans: readonly Span[];
  /** 期間の外の日が無いわけ。 */
  none: string;
  /** 毎日あるとは限らない物（出たときだけ）。無い日は「出ていない」で、欠けではない。 */
  sometimes?: true;
  /** 調べるためだけに使う物（記事・画面に載せない）。 */
  lookOnly?: true;
  /** 振り返りの記事で、どんなときに見るか。無ければ、毎日かならず見る物（docs/lookback.md 2-2章）。 */
  when?: string;
  /** 記事の文で、この物を指す言葉（「〈言葉〉は手元に無い」と書いた文を、記事の検査が照らす）。 */
  words: readonly string[];
  note?: string;
}

const YESTERDAY: Until = { lag: 1 };
const JMA_PAST = "気象庁「過去の気象データ」";

export const HOLDINGS: readonly Holding[] = [
  // ── 観測
  {
    id: "obs-hourly", name: "高知の1時間ごとの観測", words: ["1時間ごとの観測"], kind: "obs", what: "天気・気温・露点・湿度・雨・風・日照・日射・気圧・視程",
    spans: [
      { at: "shelf", id: "obs-hourly", from: "2021-11-01", until: { day: "2026-11-30" } },
      { at: "site", id: JMA_PAST, from: "1977-01-01", until: YESTERDAY },
    ],
    none: "アプリが読む範囲（1977年から）の外", note: "雲量の欄は空",
  },
  {
    id: "obs-10min", name: "高知の10分ごとの観測", words: ["10分ごと"], kind: "obs", what: "雨・気温・湿度・風・日照・気圧（2026-11-14 からは視程も）",
    spans: [
      { at: "shelf", id: "obs-10min", from: "2021-11-01", until: { day: "2026-11-30" } },
      { at: "archive", id: "amedas", from: "2026-11-14", until: YESTERDAY },
      { at: "app", id: "amedas_saved", from: "2026-11-14", until: YESTERDAY },
      { at: "site", id: JMA_PAST, from: "2009-01-01", until: YESTERDAY },
    ],
    none: "気象庁の頁に10分ごとの値が無い（2009-01 はあり、2008-01 は無い）",
  },
  {
    id: "obs-daily", name: "高知の日ごとの観測", words: ["日ごとの観測"], kind: "obs", what: "平均・最高・最低気温・雨・日照・風・湿度・気圧・昼と夜の天気概況",
    spans: [
      { at: "app", id: "daily_history", from: "1978-01-01", until: { month: 1 } },
      { at: "app", id: "daily_recent", from: "2026-12-23", until: YESTERDAY, note: "120日で消す" },
      { at: "site", id: JMA_PAST, from: "1977-01-01", until: YESTERDAY },
    ],
    none: "アプリが読む範囲（1977年から）の外",
  },
  {
    id: "records", name: "高知の観測史上1〜10位の値", words: ["観測史上"], kind: "obs", what: "月ごとの、最高・最低気温・日降水量・風の順位。いまの時点の表",
    spans: [{ at: "site", id: JMA_PAST, from: "1886-12-01", until: YESTERDAY }],
    none: "統計を始める前", note: "その日の時点の順位は、後の日の値を外して数え直す",
  },
  {
    id: "neighbors", name: "周りの地点の1時間ごとの観測", words: ["周りの地点", "まわりの地点", "周りの観測"], kind: "obs", what: "安芸・本山・室戸岬など。気温・雨・風・日照、露点と湿度（安芸は 2023-12 にあり、2021-11 に無い）",
    spans: [{ at: "site", id: JMA_PAST, from: "1980-12-01", until: YESTERDAY }],
    none: "確かめたのは 1980年12月から（それより前は見ていない）",
  },
  {
    id: "upper-air", name: "上空の観測（高層）", words: ["高層", "潮岬", "上空の気温"], kind: "obs", what: "潮岬・福岡・松江などの、9時と21時の気温・湿度・風。高知の真上ではない",
    spans: [{ at: "site", id: "気象庁「過去の気象データ（高層）」", from: "1988-01-01", until: YESTERDAY }],
    none: "気象庁の頁が 1988年から",
  },
  {
    id: "wind", name: "高知の真上の風", words: ["高知の上空の風", "真上の風", "ウィンドプロファイラ"], kind: "obs", what: "ウィンドプロファイラ。約300m から上の風、10分ごと",
    spans: [
      { at: "app", id: "miss_saved", from: "2026-12-23", until: YESTERDAY },
      { at: "archive", id: "wind", from: "2026-12-23", until: { lag: 2 } },
    ],
    none: "貯め始める前。気象庁は約48時間分しか残さないので、もう取れない",
  },
  {
    id: "radar", name: "雨雲レーダーの絵", words: ["雨雲"], kind: "chart", what: "その瞬間の雨の強さ。高知のまわり（四国）、30分ごと",
    spans: [
      { at: "archive", id: "radar", from: "2026-11-17", until: YESTERDAY, note: "初日は 20:30 から" },
      { at: "app", id: "radar_saved", from: "2026-11-17", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁は約3時間分しか残さないので、もう取れない",
  },
  {
    id: "rain", name: "解析雨量の絵", words: ["解析雨量"], when: "雨の量の場所ごとの違いを語るとき", kind: "chart", what: "雨量計で直した1時間の雨の量。高知のまわり（四国）、30分ごと",
    spans: [
      { at: "archive", id: "rain", from: "2026-11-17", until: YESTERDAY, note: "初日は 14:00 から" },
      { at: "app", id: "radar_saved", from: "2026-11-17", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁は約12時間分しか残さないので、もう取れない",
  },
  {
    id: "soramame", name: "高知の空気の観測", words: ["PM2.5の観測", "空気の観測"], when: "空気の汚れやかすみを語るとき", kind: "obs", what: "そらまめくん（介良局）の PM2.5・光化学オキシダント・SPM・NO2・SO2・風、1時間ごと。速報値",
    spans: [{ at: "app", id: "soramame_hourly", from: "2025-12-01", until: YESTERDAY, note: "2026-12-23 から止まりがあり、値の無い日がある" }],
    none: "貯め始めたときに取れたのが1年前まで。それより古い速報値はもう取れない",
  },
  {
    id: "cloud-cover", name: "雲の量の観測", words: ["雲量の観測", "雲の量の観測"], when: "雲の量を語るとき", kind: "obs", what: "空のどれだけを雲が覆っていたか",
    spans: [], none: "高知では観測していない（気象庁の表の欄が空）。雲の量はモデルの計算だけ",
  },
  {
    id: "upper-temp-kochi", name: "高知の真上の気温", words: ["真上の気温"], when: "上空の寒さ・暖かさを語るとき", kind: "obs", what: "上空の気温",
    spans: [], none: "高知では観測していない（高知の真上で測っているのは風だけ）。近いのは潮岬と福岡",
  },
  {
    id: "satellite", name: "衛星の雲の画像", words: ["衛星", "ひまわり"], when: "高知のまわりの雲の広がりを語るとき", kind: "chart", what: "ひまわりの画像",
    spans: [], none: "貯めていない。気象庁の頁に残るのは約1日半分だけ",
  },

  // ── 気象庁の予報・発表
  {
    id: "forecast", name: "気象庁の予報", words: ["気象庁の予報"], kind: "forecast", what: "天気と風の言葉・最高と最低・降水確率・週間予報",
    spans: [
      { at: "archive", id: "forecast", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "forecast_telegrams", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "forecast_entries", from: "2025-01-01", until: YESTERDAY, note: "2026-11-09 までは公開の記録（shiromatz）から" },
      { at: "site", id: "公開の記録（shiromatz）", from: "2021-11-01", until: { day: "2026-11-30" } },
    ],
    none: "公開の記録（shiromatz）が 2021年11月から",
  },
  {
    id: "forecast-3h", name: "気象庁の3時間ごとの予報", words: ["3時間ごとの予報"], kind: "forecast", what: "3時間ごとの天気・気温・風",
    spans: [
      { at: "archive", id: "forecast", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "forecast_entries", from: "2026-11-10", until: YESTERDAY },
    ],
    none: "電文を貯め始める前。公開の記録には入っていない",
  },
  {
    id: "overview", name: "天気概況の文", words: ["天気概況", "概況の文"], kind: "forecast", what: "高知地方気象台が1日に4回ほど出す、いまの空と、きょう・あすの見通しの文",
    spans: [
      { at: "archive", id: "forecast", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "forecast_telegrams", from: "2026-11-10", until: YESTERDAY },
    ],
    none: "電文を貯め始める前。公開の記録には入っていない",
  },
  {
    id: "chart-forecast", name: "予想天気図", words: ["予想天気図"], when: "予報がどんな気圧配置を見込んでいたかを語るとき", kind: "chart", what: "24時間先と48時間先、1日4枚。日付は出した日",
    spans: [
      { at: "archive", id: "chart-forecast", from: "2026-11-17", until: YESTERDAY },
      { at: "app", id: "wxchart_saved", from: "2026-11-17", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁は最新の1回分しか置かない",
  },
  {
    id: "rain-forecast", name: "今後の雨の予測の絵", words: ["雨の予測"], when: "雨の始まりや終わりの見込みと実際の違いを語るとき", kind: "forecast", what: "1〜15時間先の1時間の雨の量、1時間ごとの発表。高知の1枚。日付は出した日",
    spans: [
      { at: "archive", id: "rain-forecast", from: "2026-12-17", until: YESTERDAY },
      { at: "app", id: "rain_forecast_saved", from: "2026-12-17", until: YESTERDAY },
    ],
    none: "貯め始める前。過ぎた予測は気象庁に残らない",
  },
  {
    id: "warning", name: "警報・注意報と気象防災速報", words: ["警報", "注意報"], when: "大雨・強い風・高い波・大雪の日", kind: "forecast", what: "高知県。竜巻注意情報・記録的短時間大雨情報・川の洪水予報も", sometimes: true,
    spans: [
      { at: "archive", id: "warning", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "warning_telegrams", from: "2026-11-10", until: YESTERDAY },
    ],
    none: "電文を貯め始める前",
  },
  {
    id: "outlook", name: "警報の見通し", words: ["警報級"], when: "大雨・強い風・高い波・大雪の日", kind: "forecast", what: "高知県。3時間ごとの危険度と、5日先までの警報級の可能性",
    spans: [
      { at: "archive", id: "outlook", from: "2026-11-25", until: YESTERDAY },
      { at: "app", id: "warning_outlook_telegrams", from: "2026-11-25", until: YESTERDAY },
    ],
    none: "電文を貯め始める前",
  },
  {
    id: "typhoon", name: "台風の発表", words: ["台風の発表"], when: "台風が近くにあるとき", kind: "forecast", what: "台風の予想の進路・予報円・中心の気圧", sometimes: true,
    spans: [
      { at: "archive", id: "typhoon", from: "2026-11-09", until: YESTERDAY },
      { at: "app", id: "typhoon_telegrams", from: "2026-11-09", until: YESTERDAY },
    ],
    none: "電文を貯め始める前（実際に通った道の記録は 1976年からアプリにある）",
  },
  {
    id: "longrange", name: "長い先の予報", words: ["1か月予報", "2週間"], when: "この先の見通しを語るとき", kind: "forecast", what: "1か月予報（週1回）・2週間気温予報（毎日）・早期天候情報（出たときだけ）",
    spans: [
      { at: "archive", id: "longrange", from: "2026-11-11", until: YESTERDAY },
      { at: "app", id: "longrange_telegrams", from: "2026-11-11", until: YESTERDAY },
    ],
    none: "電文を貯め始める前",
  },

  // ── モデルの計算
  {
    id: "model-prev", name: "モデル4つの、1〜3日前の計算", words: ["モデルの計算"], kind: "model", what: "気温・湿度・雨・雲・日射・風・気圧、1時間ごと。上空は無い",
    spans: [
      { at: "shelf", id: "model-prev", from: "2024-02-01", until: { day: "2026-11-30" } },
      { at: "site", id: "Open-Meteo（Previous Runs）", from: "2024-02-01", until: YESTERDAY },
    ],
    none: "出どころが 2024年2月から",
  },
  {
    id: "model", name: "モデル4つの予報の中身", words: ["上空の計算"], when: "上空の気温や風の計算と、実際を比べるとき", kind: "model", what: "1日4回の計算の、地上と上空（約800m・約1500m）の気温・風と、雨・雲・日射。日付は受け取った日",
    spans: [
      { at: "archive", id: "model", from: "2026-12-25", until: YESTERDAY },
      { at: "app", id: "miss_saved", from: "2026-12-25", until: YESTERDAY },
    ],
    none: "貯め始める前。その時点の上空の計算は、あとからはそろわない",
  },
  {
    id: "app-forecast", name: "アプリが受け取った予報の履歴", words: ["予報の履歴"], when: "雨や雲の見込みが途中で変わったかを語るとき", kind: "model", what: "Open-Meteo の天気・雨・雲の量・視程（気温と風は 2026-12-16 から）。受け取るたびに1回分",
    spans: [{ at: "app", id: "sky_forecast_values", from: "2026-11-27", until: YESTERDAY }],
    none: "貯め始める前",
  },
  {
    id: "air", name: "空気の計算", words: ["黄砂"], when: "空気の汚れやかすみを語るとき", kind: "model", what: "CAMS の PM2.5・PM10・黄砂・空気の濁り、1時間ごと",
    spans: [
      { at: "app", id: "air_quality_hourly", from: "2023-01-01", until: YESTERDAY },
    ],
    none: "貯めたのが 2023年から",
  },

  // ── 天気図・資料
  {
    id: "chart", name: "実況の天気図", words: ["天気図"], kind: "chart", what: "低気圧・高気圧・前線の場所。3時間ごと、1日7枚（棚の分は9時の1枚と概況の文）",
    spans: [
      { at: "archive", id: "chart", from: "2026-11-15", until: YESTERDAY },
      { at: "app", id: "wxchart_saved", from: "2026-11-15", until: YESTERDAY },
      { at: "shelf", id: "charts", from: "2021-11-01", until: { day: "2026-09-30" } },
      { at: "site", id: "気象庁ホームページ（天気図）", from: "2024-10-01", until: YESTERDAY },
      { at: "site", id: "気象庁「日々の天気図」", from: "2002-01-01", until: { month: 3 }, note: "9時の1枚。出るのは約3か月あと" },
    ],
    none: "気象庁の頁が 2002年1月から（それより前は国会図書館）",
  },
  {
    id: "tanki", name: "短期予報解説資料", words: ["短期予報解説資料"], kind: "doc", what: "予報の根拠を書いた PDF、1日2回", lookOnly: true,
    spans: [
      { at: "archive", id: "tanki", from: "2026-12-25", until: YESTERDAY },
      { at: "app", id: "miss_saved", from: "2026-12-25", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁は最新しか置かない",
  },
  {
    id: "shukan", name: "週間天気予報解説資料", words: ["週間天気予報解説資料"], kind: "doc", what: "先の予報のばらつきを書いた PDF、1日1回", lookOnly: true,
    spans: [
      { at: "archive", id: "shukan", from: "2026-12-25", until: YESTERDAY },
      { at: "app", id: "miss_saved", from: "2026-12-25", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁は最新しか置かない",
  },
];

/** 気象の表のうち、上の一覧に載せない物と、そのわけ（日ごとに見る値の入れ物ではない）。 */
export const NOT_HELD_TABLES: Readonly<Record<string, string>> = {
  normals_daily: "平年値（1991〜2020年の平均）。日ごとの記録ではない",
  forecast_issues: "forecast_entries の、発表ごとの見出し",
  archive_copies: "電文の R2 の写しの記録",
  forecast_imports: "公開の記録の取り込みの記録",
  forecast_alerts: "取れない回の知らせの記録",
  forecast_type_log: "アプリの型の判定の記録（観測でも予報でもない）",
  forecast_move_log: "アプリの型の判定の記録（観測でも予報でもない）",
  lookback_articles: "公開した記事",
  typhoon_json_log: "台風の頁の形の見張り",
  typhoon_alerts: "取れない回の知らせの記録",
  warning_unkept: "保存しなかった電文の記録",
  amedas_arrival: "観測が届いた時刻の記録（120日で消す）",
  air_quality_forecast: "先の日の空気の計算。過ぎた日は air_quality_hourly に替わる",
  sky_forecast_receipts: "受け取った回の記録",
  source_listed: "配信の一覧の記録",
  data_gaps: "欠けの記録",
  data_absent: "提供元に値が無い所の記録",
};
/** 取得の記録（*_fetch_log）は、名前で外す。 */
export const isFetchLog = (table: string): boolean => table.endsWith("_fetch_log");

const PLACE: Record<Span["at"], string> = { archive: "倉庫の控え", shelf: "倉庫の棚", app: "アプリの表", site: "出どころの頁" };
export const placeName = (s: Span): string => (s.at === "site" ? s.id : `${PLACE[s.at]} \`${s.id}\``);
export const KIND_NAME: Record<Holding["kind"], string> = { obs: "観測", forecast: "気象庁の予報・発表", model: "モデルの計算（観測でも気象庁の発表でもない）", chart: "天気図・絵", doc: "解説資料（調べるためだけに使う。画面・記事に載せない）" };

/** その期間の終わりの日。today は日本時間の今日。 */
export function endOf(until: Until, today: string): string {
  if ("day" in until) return until.day;
  const [y, m, d] = today.split("-").map(Number);
  return new Date("lag" in until ? Date.UTC(y, m - 1, d - until.lag) : Date.UTC(y, m - until.month, 0)).toISOString().slice(0, 10);
}
const covers = (s: Span, date: string, today: string): boolean => s.from <= date && date <= endOf(s.until, today);

/** その日の物が、手元にあるか（held）・出どころから取れるか（site）・無いか（none、わけつき）。 */
export type OnDay = { state: "held" | "site"; span: Span } | { state: "none"; why: string };
export function holdingOn(h: Holding, date: string, today: string): OnDay {
  const hit = h.spans.filter((s) => covers(s, date, today));
  const span = hit.find((s) => s.at !== "site") ?? hit[0];
  if (span) return { state: span.at === "site" ? "site" : "held", span };
  // 始まりより後なのに無い日は、まだ置いていない日（きのうの分の控えを待つあいだなど）
  return { state: "none", why: h.spans.some((s) => s.from <= date) ? "まだ置かれていない" : h.none };
}
