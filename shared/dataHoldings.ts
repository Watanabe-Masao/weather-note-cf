// 高知のデータの一覧の正本：何を、いつからいつまで、どこに持っているか（2026-12-26 渡辺さん「見ていないのか、取得していないのか、
// いつからいつまで何の値を持ち、何を分析できるのかを明示すべき」）。人が読む表（docs/data-holdings.md）は、ここから作る（npm run ledgers）。
//
// 保存する物を足したら、ここに 1 行を足す。足し忘れは test/data/data-holdings.test.ts が落とす（倉庫の種類・棚・気象の表を全部照らす）。
// 足した物を振り返りの記事で見るか・見ないかは、shared/watchList.ts に書く（書かないと test/data/watch-list.test.ts が落ちる）。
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
  /** 記事の文で、この物を指す言葉（「〈言葉〉は手元に無い」と書いた文を、記事の検査が照らす）。 */
  words: readonly string[];
  note?: string;
  /** 画面での短い名前（記事の末尾の「この記事で見たデータ」）。group が同じ物は 1 行にまとめる。調べるためだけの物は画面に出さないので、無くてよい。 */
  brief?: string;
  group?: string;
  /** 画面での中身の一言（「データについて」の一覧）。無ければ what をそのまま出す。 */
  show?: string;
  /** どこにも無い物（spans が空）のわけ：observe … 観測していない／save … 保存していない。 */
  absent?: "observe" | "save";
}

const YESTERDAY: Until = { lag: 1 };
const JMA_PAST = "気象庁「過去の気象データ」";

export const HOLDINGS: readonly Holding[] = [
  // ── 観測
  {
    id: "obs-hourly", name: "高知の1時間ごとの観測", brief: "1時間ごと", group: "高知の観測", words: ["1時間ごとの観測"], kind: "obs", what: "天気・気温・露点・湿度・雨・風・日照・日射・気圧・視程",
    spans: [
      { at: "shelf", id: "obs-hourly", from: "2016-01-01", until: { day: "2026-11-30" } },
      { at: "site", id: JMA_PAST, from: "1977-01-01", until: YESTERDAY },
    ],
    none: "アプリが読む範囲（1977年から）の外", note: "雲量の欄は空",
  },
  {
    id: "obs-10min", name: "高知の10分ごとの観測", brief: "10分ごと", group: "高知の観測", show: "雨・気温・湿度・風・日照・気圧", words: ["10分ごと"], kind: "obs", what: "雨・気温・湿度・風・日照・気圧（2026-11-14 からは視程も）",
    spans: [
      { at: "shelf", id: "obs-10min", from: "2021-11-01", until: { day: "2026-11-30" } },
      { at: "archive", id: "amedas", from: "2026-11-14", until: YESTERDAY },
      { at: "app", id: "amedas_saved", from: "2026-11-14", until: YESTERDAY },
      { at: "site", id: JMA_PAST, from: "2009-01-01", until: YESTERDAY },
    ],
    none: "気象庁の頁に10分ごとの値が無い（2009-01 はあり、2008-01 は無い）",
  },
  {
    id: "obs-daily", name: "高知の日ごとの観測", brief: "日ごと", group: "高知の観測", words: ["日ごとの観測"], kind: "obs", what: "平均・最高・最低気温・雨・日照・風・湿度・気圧・昼と夜の天気概況",
    spans: [
      { at: "shelf", id: "obs-daily", from: "1977-01-01", until: { day: "2026-11-30" } },
      { at: "app", id: "daily_history", from: "1978-01-01", until: { month: 1 } },
      { at: "app", id: "daily_recent", from: "2026-12-23", until: YESTERDAY, note: "120日で消す" },
      { at: "site", id: JMA_PAST, from: "1977-01-01", until: YESTERDAY },
    ],
    none: "アプリが読む範囲（1977年から）の外",
  },
  {
    id: "records", name: "高知の観測史上1〜10位の値", brief: "高知の観測史上の順位", show: "月ごとの、最高・最低気温、雨、風の順位", words: ["観測史上"], kind: "obs", what: "月ごとの、最高・最低気温・日降水量・風の順位。いまの時点の表",
    spans: [{ at: "site", id: JMA_PAST, from: "1886-12-01", until: YESTERDAY }],
    none: "統計を始める前", note: "その日の時点の順位は、後の日の値を外して数え直す",
  },
  {
    id: "neighbors", name: "周りの地点の1時間ごとの観測", brief: "周りの8地点の観測", show: "安芸・本山・室戸岬など。気温・雨・風・日照", words: ["周りの地点", "まわりの地点", "周りの観測"], kind: "obs", what: "安芸・本山・室戸岬など。気温・雨・風・日照、露点と湿度（安芸は 2023-12 にあり、2021-11 に無い）",
    spans: [{ at: "site", id: JMA_PAST, from: "1980-12-01", until: YESTERDAY }],
    none: "確かめたのは 1980年12月から（それより前は見ていない）",
  },
  {
    id: "upper-air", name: "上空の観測（高層）", brief: "潮岬・福岡・松江の上空の観測", show: "潮岬・福岡・松江などの、9時と21時の気温・湿度・風", words: ["高層", "潮岬", "上空の気温"], kind: "obs", what: "潮岬・福岡・松江などの、9時と21時の気温・湿度・風。高知の真上ではない",
    spans: [{ at: "site", id: "気象庁「過去の気象データ（高層）」", from: "1988-01-01", until: YESTERDAY }],
    none: "気象庁の頁が 1988年から",
  },
  {
    id: "sea-temp", name: "高知の沖の海面水温", brief: "海面水温", show: "土佐湾などの海域の平均、日ごと。1か所で測った値ではありません", words: ["海面水温", "海面の水温", "海水温"], kind: "obs", what: "高知県東部沿岸・土佐湾・高知県西部沿岸の、海域の平均、日ごと。平年値（1991〜2020年）も。人工衛星・ブイ・船の観測から気象庁が求めた値で、1か所で測った値ではない",
    spans: [
      { at: "shelf", id: "sea-temp", from: "1982-01-01", until: { lag: 35 }, note: "月に1回、始まりからの全部を置く" },
      { at: "site", id: "気象庁「日本沿岸域の海面水温情報」", from: "1982-01-01", until: YESTERDAY, note: "前の日の分は、昼前（11時ごろ）に出る" },
    ],
    none: "気象庁の解析が 1982年から", note: "今年の値は速報値で、翌年の夏ごろに再解析値へ替わる。海面水温は、気象庁の説明では「海の表面の水の温度」。何mの深さかの数は、気象庁の頁に無い",
  },
  {
    id: "tide-kochi", name: "高知の潮位", words: ["潮位"], kind: "obs", what: "浦戸の検潮所の、1時間ごとの潮位、満潮と干潮、予測からの差（潮位偏差）。cm", lookOnly: true,
    spans: [
      { at: "shelf", id: "tide-kochi", from: "1997-04-01", until: { lag: 60 }, note: "確定値。翌月の25日を過ぎてから、月ごとに足す" },
      { at: "site", id: "気象庁「潮汐観測資料」", from: "1997-04-01", until: YESTERDAY, note: "新しい月は速報値。前の日の分は昼ごろに出る" },
    ],
    none: "気象庁の頁に、高知の1997年3月より前の表が無い", note: "2001年8月の途中〜2003年3月は、ほとんどが欠測",
  },
  {
    id: "pollen", name: "高知市の花粉の飛散数", words: ["花粉"], kind: "obs", what: "1時間ごと、個/cm²。ウェザーニューズの観測機ポールンロボをもとにした、市区町村ごとの解析値で、1台の実測ではない。飛ぶ時期（1月中旬〜8月ごろ）だけ。環境省の自動観測（個/m³）とはつなげない", lookOnly: true, sometimes: true,
    spans: [
      { at: "shelf", id: "pollen", from: "2022-02-01", until: { lag: 40 }, note: "飛ぶ時期の月だけ。2022〜2026年と、そのあとの終わった月" },
      { at: "shelf", id: "pollen-days", from: "2026-12-27", until: YESTERDAY, note: "1日ごと。1月10日から確かめ、値が出始めたら置く。前の日の分は、朝の回のあと" },
      { at: "site", id: "ウェザーニューズ「花粉飛散数データ」", from: "2022-02-02", until: YESTERDAY, note: "飛ぶ時期だけ" },
    ],
    none: "出どころの公開が 2022年2月から。飛ぶ時期（1月10日〜8月）の外は、こちらから頼んでいない（出どころが秋の分を出したのは、2023年の10・11月だけを確かめた）", note: "欠測は -9999（0 ではない）。6月からは欠けが多く、2023年の秋はほとんど欠測",
  },
  {
    id: "wind", name: "高知の真上の風", brief: "高知の真上の風", show: "約300mから上の風、10分ごと", words: ["高知の上空の風", "真上の風", "ウィンドプロファイラ"], kind: "obs", what: "ウィンドプロファイラ。約300m から上の風、10分ごと",
    spans: [
      { at: "app", id: "miss_saved", from: "2026-12-23", until: YESTERDAY },
      { at: "archive", id: "wind", from: "2026-12-23", until: { lag: 2 } },
    ],
    none: "貯め始める前。気象庁は約48時間分しか残さないので、もう取れない",
  },
  {
    id: "radar", name: "雨雲レーダーの絵", brief: "雨雲", group: "気象庁の図", show: "その瞬間の雨の強さ。高知のまわり、30分ごと", words: ["雨雲"], kind: "chart", what: "その瞬間の雨の強さ。高知のまわり（四国）、30分ごと",
    spans: [
      { at: "archive", id: "radar", from: "2026-11-17", until: YESTERDAY, note: "初日は 20:30 から" },
      { at: "app", id: "radar_saved", from: "2026-11-17", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁は約3時間分しか残さないので、もう取れない",
  },
  {
    id: "rain", name: "解析雨量の絵", brief: "雨の量の絵", show: "雨量計で直した1時間の雨の量。高知のまわり、30分ごと", words: ["解析雨量"], kind: "chart", what: "雨量計で直した1時間の雨の量。高知のまわり（四国）、30分ごと",
    spans: [
      { at: "archive", id: "rain", from: "2026-11-17", until: YESTERDAY, note: "初日は 14:00 から" },
      { at: "app", id: "radar_saved", from: "2026-11-17", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁は約12時間分しか残さないので、もう取れない",
  },
  {
    id: "soramame", name: "高知の空気の観測", brief: "空気の汚れの観測", show: "PM2.5・光化学オキシダントなど、1時間ごと", words: ["PM2.5の観測", "空気の観測"], kind: "obs", what: "そらまめくん（介良局）の PM2.5・光化学オキシダント・SPM・NO2・SO2・風、1時間ごと。速報値",
    spans: [{ at: "app", id: "soramame_hourly", from: "2025-12-01", until: YESTERDAY, note: "2026-12-23 から止まりがあり、値の無い日がある" }],
    none: "貯め始めたときに取れたのが1年前まで。それより古い速報値はもう取れない",
  },
  {
    id: "cloud-cover", name: "雲の量の観測", brief: "雲の量", show: "高知では観測していません。モデルの計算ならあります", absent: "observe", words: ["雲量の観測", "雲の量の観測"], kind: "obs", what: "空のどれだけを雲が覆っていたか",
    spans: [], none: "高知では観測していない（気象庁の表の欄が空）。雲の量はモデルの計算だけ",
  },
  {
    id: "upper-temp-kochi", name: "高知の真上の気温", brief: "高知の真上の気温", show: "高知では観測していません。近いのは潮岬と福岡です", absent: "observe", words: ["真上の気温"], kind: "obs", what: "上空の気温",
    spans: [], none: "高知では観測していない（高知の真上で測っているのは風だけ）。近いのは潮岬と福岡",
  },
  {
    id: "satellite", name: "衛星の雲の画像", brief: "衛星の雲の画像", group: "気象庁の図", show: "赤外（昼も夜も）と色つき（昼だけ）。西日本と海の上、30分ごと", words: ["衛星", "ひまわり"], kind: "chart", what: "ひまわりの赤外（高い雲ほど白い）と、色つき（昼だけ）。東シナ海から東海沖まで、30分ごと（夜は1時間ごとに赤外だけ）",
    spans: [
      { at: "archive", id: "satellite", from: "2026-12-24", until: YESTERDAY, note: "初めの数日分は、貯め始めた日の控えに入っている" },
      { at: "app", id: "satellite_saved", from: "2026-12-24", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁に残るのは4〜5日分だけなので、もう取れない",
  },

  // ── 気象庁の予報・発表
  {
    id: "forecast", name: "気象庁の予報", brief: "予報", group: "気象庁の発表", words: ["気象庁の予報"], kind: "forecast", what: "天気と風の言葉・最高と最低・降水確率・週間予報",
    spans: [
      { at: "archive", id: "forecast", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "forecast_telegrams", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "forecast_entries", from: "2025-01-01", until: YESTERDAY, note: "2026-11-09 までは公開の記録（shiromatz）から" },
      { at: "shelf", id: "forecast-past", from: "2021-11-01", until: { day: "2026-11-30" }, note: "初めの記録は 11-04 の発表" },
      { at: "site", id: "公開の記録（shiromatz）", from: "2021-11-01", until: { day: "2026-11-30" } },
    ],
    none: "公開の記録（shiromatz）が 2021年11月から",
  },
  {
    id: "forecast-3h", name: "気象庁の3時間ごとの予報", brief: "3時間ごとの予報", group: "気象庁の発表", words: ["3時間ごとの予報"], kind: "forecast", what: "3時間ごとの天気・気温・風",
    spans: [
      { at: "archive", id: "forecast", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "forecast_entries", from: "2026-11-10", until: YESTERDAY },
    ],
    none: "電文を貯め始める前。公開の記録には入っていない",
  },
  {
    id: "overview", name: "天気概況の文", brief: "概況の文", group: "気象庁の発表", show: "高知地方気象台が出す、いまの空と、きょう・あすの見通しの文", words: ["天気概況", "概況の文"], kind: "forecast", what: "高知地方気象台が1日に4回ほど出す、いまの空と、きょう・あすの見通しの文",
    spans: [
      { at: "archive", id: "forecast", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "forecast_telegrams", from: "2026-11-10", until: YESTERDAY },
    ],
    none: "電文を貯め始める前。公開の記録には入っていない",
  },
  {
    id: "chart-forecast", name: "予想天気図", brief: "予想天気図", show: "24時間先と48時間先、1日4枚", words: ["予想天気図"], kind: "chart", what: "24時間先と48時間先、1日4枚。日付は出した日",
    spans: [
      { at: "archive", id: "chart-forecast", from: "2026-11-17", until: YESTERDAY },
      { at: "app", id: "wxchart_saved", from: "2026-11-17", until: YESTERDAY },
    ],
    none: "貯め始める前。気象庁は最新の1回分しか置かない",
  },
  {
    id: "rain-forecast", name: "今後の雨の予測の絵", brief: "雨の予測の絵", show: "1〜15時間先までの、1時間の雨の量", words: ["雨の予測"], kind: "forecast", what: "1〜15時間先の1時間の雨の量、1時間ごとの発表。高知の1枚。日付は出した日",
    spans: [
      { at: "archive", id: "rain-forecast", from: "2026-12-17", until: YESTERDAY },
      { at: "app", id: "rain_forecast_saved", from: "2026-12-17", until: YESTERDAY },
    ],
    none: "貯め始める前。過ぎた予測は気象庁に残らない",
  },
  {
    id: "warning", name: "警報・注意報と気象防災速報", brief: "警報・注意報", words: ["警報", "注意報"], kind: "forecast", what: "高知県。竜巻注意情報・記録的短時間大雨情報・川の洪水予報も", sometimes: true,
    spans: [
      { at: "archive", id: "warning", from: "2026-11-10", until: YESTERDAY },
      { at: "app", id: "warning_telegrams", from: "2026-11-10", until: YESTERDAY },
    ],
    none: "電文を貯め始める前",
  },
  {
    id: "outlook", name: "警報の見通し", brief: "警報の見通し", words: ["警報級"], kind: "forecast", what: "高知県。3時間ごとの危険度と、5日先までの警報級の可能性",
    spans: [
      { at: "archive", id: "outlook", from: "2026-11-25", until: YESTERDAY },
      { at: "app", id: "warning_outlook_telegrams", from: "2026-11-25", until: YESTERDAY },
    ],
    none: "電文を貯め始める前",
  },
  {
    id: "typhoon", name: "台風の発表", brief: "台風の発表", words: ["台風の発表"], kind: "forecast", what: "台風の予想の進路・予報円・中心の気圧", sometimes: true,
    spans: [
      { at: "archive", id: "typhoon", from: "2026-11-09", until: YESTERDAY },
      { at: "app", id: "typhoon_telegrams", from: "2026-11-09", until: YESTERDAY },
    ],
    none: "電文を貯め始める前（実際に通った道の記録は 1976年からアプリにある）",
  },
  {
    id: "longrange", name: "長い先の予報", brief: "長い先の予報", show: "1か月予報・2週間気温予報・早期天候情報", words: ["1か月予報", "2週間"], kind: "forecast", what: "1か月予報（週1回）・2週間気温予報（毎日）・早期天候情報（出たときだけ）",
    spans: [
      { at: "archive", id: "longrange", from: "2026-11-11", until: YESTERDAY },
      { at: "app", id: "longrange_telegrams", from: "2026-11-11", until: YESTERDAY },
    ],
    none: "電文を貯め始める前",
  },

  // ── モデルの計算
  {
    id: "model-prev", name: "モデル4つの、1〜3日前の計算", brief: "予報モデル4つの計算", show: "気温・湿度・雨・雲・日射・風・気圧、1時間ごと。上空はありません", words: ["モデルの計算"], kind: "model", what: "気温・湿度・雨・雲・日射・風・気圧、1時間ごと。上空は無い",
    spans: [
      { at: "shelf", id: "model-prev", from: "2024-02-01", until: { day: "2026-11-30" } },
      { at: "shelf", id: "model-days", from: "2026-11-30", until: YESTERDAY, note: "1日ごと。前の日の分は、朝の回のあと" },
      { at: "site", id: "Open-Meteo（Previous Runs）", from: "2024-02-01", until: YESTERDAY },
    ],
    none: "出どころが 2024年2月から",
  },
  {
    id: "model", name: "モデル4つの予報の中身", brief: "予報モデルの上空の計算", show: "地上と上空（約800m・約1500m）の気温・風と、雨・雲・日射", words: ["上空の計算"], kind: "model", what: "1日4回の計算の、地上と上空（約800m・約1500m）の気温・風と、雨・雲・日射。日付は受け取った日",
    spans: [
      { at: "archive", id: "model", from: "2026-12-25", until: YESTERDAY },
      { at: "app", id: "miss_saved", from: "2026-12-25", until: YESTERDAY },
    ],
    none: "貯め始める前。その時点の上空の計算は、あとからはそろわない",
  },
  {
    id: "ensemble", name: "アンサンブル（予報の割れ方）", words: ["アンサンブル"], kind: "model", what: "3つのモデルを、始まりの値を少しずつ変えて走らせた予報の1本ずつ（ECMWF 51本・GEFS 31本・ICON 40本）。気温・雨・雲・風・海面気圧、1日4回。約1500mの気温は ECMWF だけ。日付は受け取った日", lookOnly: true,
    spans: [
      { at: "archive", id: "ensemble", from: "2026-12-27", until: YESTERDAY },
      { at: "app", id: "miss_saved", from: "2026-12-27", until: YESTERDAY },
    ],
    none: "貯め始める前。Open-Meteo は1本ずつの値を3日分しか残さない",
  },
  {
    id: "ensemble-spread", name: "アンサンブルの平均と広がり", words: ["予報の広がり"], kind: "model", what: "3つのモデルのアンサンブルの、平均と広がり（標準偏差）。気温・雨・雲・海面気圧・風速、1時間ごと。当日と1〜7日前の計算（ICON は6日前まで）", lookOnly: true,
    spans: [{ at: "shelf", id: "ensemble-spread", from: "2026-09-26", until: YESTERDAY, note: "1日ごと。前の日の分は、朝の回のあと" }],
    none: "置き始めたときに、出どころに残っていたのが約3か月分。それより古い分はもう取れない",
  },
  {
    id: "wave-tosa", name: "土佐湾の波", words: ["土佐湾の波", "波の高さ"], kind: "model", what: "波の高さ・周期・向き、1日2回（9時・21時）。気象庁の沿岸波浪図からの推算値", lookOnly: true,
    spans: [
      { at: "shelf", id: "wave-tosa", from: "2006-01-01", until: { day: "2026-06-30" } },
      { at: "site", id: "気象庁「沿岸代表点の波浪推算値」", from: "2006-01-01", until: { day: "2026-06-30" }, note: "新しい月は、まとめて後から出る" },
    ],
    none: "気象庁の頁が 2006年1月から。2026年7月からの分は、まだ出ていない（2026-12-27 に確かめた）",
  },
  {
    id: "app-forecast", name: "アプリが受け取った予報の履歴", brief: "予報の移り変わり", show: "受け取るたびの天気・雨・雲の量・視程", words: ["予報の履歴"], kind: "model", what: "Open-Meteo の天気・雨・雲の量・視程（気温と風は 2026-12-16 から）。受け取るたびに1回分",
    spans: [{ at: "app", id: "sky_forecast_values", from: "2026-11-27", until: YESTERDAY }],
    none: "貯め始める前",
  },
  {
    id: "air", name: "空気の計算", brief: "空気の計算", show: "PM2.5・PM10・黄砂、1時間ごと", words: ["黄砂"], kind: "model", what: "CAMS の PM2.5・PM10・黄砂・空気の濁り、1時間ごと",
    spans: [
      { at: "app", id: "air_quality_hourly", from: "2023-01-01", until: YESTERDAY },
    ],
    none: "貯めたのが 2023年から",
  },

  // ── 天気図・資料
  {
    id: "chart", name: "実況の天気図", brief: "天気図", group: "気象庁の図", show: "低気圧・高気圧・前線の場所", words: ["天気図"], kind: "chart", what: "低気圧・高気圧・前線の場所。3時間ごと、1日7枚（棚の分は9時の1枚と概況の文）",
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
  {
    id: "kaisetsu", name: "気象解説情報", words: ["気象解説情報"], kind: "doc", what: "大雪・大雨などのときに、わけと量の見込みを書いた文（全国・四国地方・高知県）。一般向けの公式の発表", sometimes: true, lookOnly: true,
    spans: [
      { at: "archive", id: "warning", from: "2026-12-20", until: YESTERDAY },
      { at: "app", id: "warning_telegrams", from: "2026-12-20", until: YESTERDAY },
    ],
    none: "電文を貯め始める前。気象庁の一覧は約7日で消える", note: "名前の種類は VPZJ51・VPCJ51・VPFJ51",
  },
  {
    id: "kochi-geppo", name: "高知県の気象（月報）", words: ["高知県の気象"], kind: "doc", what: "高知地方気象台の月ごとの PDF。毎日の天気のわけの一言と、月・旬の天候のまとめ", lookOnly: true,
    spans: [
      { at: "shelf", id: "kochi-geppo", from: "2022-04-01", until: { day: "2026-11-30" } },
      { at: "site", id: "高知地方気象台ホームページ", from: "2022-04-01", until: { day: "2026-11-30" }, note: "出るのは翌月の下旬ごろ" },
    ],
    none: "気象台の頁が 2022年4月から",
  },
  {
    id: "yohoshi-shiryo", name: "予報の考え方を学ぶ資料", words: ["研修テキスト"], kind: "doc", what: "気象庁の教科書・研修の教材と、高知地方気象台の年報・高知で起きた現象の資料。日ごとの記録ではなく、資料の月（事例の月・年度の終わりなど）で並ぶ", lookOnly: true,
    spans: [
      { at: "shelf", id: "yohoshi-shiryo", from: "1970-08-01", until: { day: "2026-03-31" }, note: "資料のある月だけ" },
      { at: "site", id: "気象庁・高知地方気象台ホームページ", from: "1970-08-01", until: { day: "2026-03-31" }, note: "資料の一覧は `scripts/shelf-docs.mjs`" },
    ],
    none: "一覧に載せた資料だけ",
  },
];

/** 気象の表のうち、上の一覧に載せない物と、そのわけ（日ごとに見る値の入れ物ではない）。 */
export const NOT_HELD_TABLES: Readonly<Record<string, string>> = {
  normals_daily: "平年値（1991〜2020年の平均）。日ごとの記録ではない",
  computed_items: "観測から計算した値（体感温度・日差しの熱・10mの風・露点・露点の一日の平均・水蒸気圧）。元の観測は obs-hourly・obs-10min の行",
  computed_item_months: "computed_items を、どの版の式とどの棚の tar から作ったかの記録",
  forecast_issues: "forecast_entries の、発表ごとの見出し",
  archive_copies: "電文の R2 の写しの記録",
  forecast_imports: "公開の記録の取り込みの記録",
  forecast_alerts: "取れない回の知らせの記録",
  forecast_type_log: "アプリの型の判定の記録（観測でも予報でもない）",
  dry_advisory_log: "乾燥注意報の仮説の確かめの記録。元の電文は warning・outlook",
  forecast_move_log: "アプリの型の判定の記録（観測でも予報でもない）",
  lookback_articles: "公開した記事",
  typhoon_json_log: "台風の頁の形の見張り",
  typhoon_alerts: "取れない回の知らせの記録",
  warning_unkept: "保存しなかった電文の記録",
  satellite_missed: "取れなかった時刻の記録",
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

/** いちばん古い日（どこにも無い物は null）。 */
export const firstDay = (h: Holding): string | null => h.spans.map((s) => s.from).sort()[0] ?? null;
/** 画面に出してよい物（調べるためだけの物を除く）。 */
export const SHOWN: readonly (Holding & { brief: string })[] = HOLDINGS.filter((h): h is Holding & { brief: string } => !h.lookOnly && h.brief !== undefined);
