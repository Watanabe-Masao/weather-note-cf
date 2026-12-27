// 振り返りの記事の担当が「見るべき物のリスト」の正本（2026-12-27 渡辺さん「担当が見るべきもののリストを正本化してください」
// 「新しいものを取得した際に見るべきものリストに含まれているか？を検知できる仕組みで、対象、対象外を機械的に」）。
//
// 持っているデータの一覧（shared/dataHoldings.ts）の全部の行が、ここで「対象」か「対象外（わけ）」のどちらかに決まっていないと、
// 検査（test/data/watch-list.test.ts）が落ちる。新しく貯め始めた物は、一覧に無ければ data-holdings の検査が、ここに無ければこの検査が見つける。
// 人が読む表（docs/watch-list.md）は、ここから作る（npm run ledgers）。

/**
 * 対象：
 *   daily … 毎日かならず見る。材料の道具が毎回取り出す。見ていなければ、送る道具が断る
 *   check … 出たときだけの物。材料の道具が、その日に出ていたかを毎回調べる。出ていたのに記事が見ていなければ、送る道具が断る
 *   topic … その話（when）を書く日に見る。材料の道具はまだ取り出さず、「あるが見ていない」に出す
 * 対象外：
 *   out … 見ない。わけ（why）が要る
 */
export type Watch = { look: "daily" } | { look: "check"; out: string } | { look: "topic"; when: string } | { look: "out"; why: string };

/** 記事の担当と、リストの対象をどう受け取るか。 */
export const WATCHERS = [
  { name: "予報士の役", sees: true, how: "対象の全部（材料の1枚と、見る物の1枚・絵）" },
  { name: "書く役", sees: true, how: "対象の全部（材料の1枚と、見る物の1枚・絵）" },
  { name: "レビュー役", sees: true, how: "対象の全部。書く役が見落とした物が無いかも、ここで照らす" },
  { name: "図の役", sees: true, how: "対象の全部のうち、材料の1枚に出た物" },
  { name: "査読役", sees: false, how: "見ない。一般の読者として、記事だけを読む役のため" },
] as const;

const NOT_YET = "調べるために貯めている。記事に使うかは、まだ決めていない";
const PDF = "一般に出すことを想定していない資料。調べるためだけに使う（docs/archive.md 1章）";

export const WATCH: Readonly<Record<string, Watch>> = {
  // ── 観測
  "obs-hourly": { look: "daily" },
  "obs-10min": { look: "daily" },
  "obs-daily": { look: "daily" },
  records: { look: "daily" },
  neighbors: { look: "daily" },
  "upper-air": { look: "daily" },
  wind: { look: "daily" },
  soramame: { look: "topic", when: "空気の汚れやかすみを語るとき" },
  "cloud-cover": { look: "out", why: "高知では観測していない" },
  "upper-temp-kochi": { look: "out", why: "高知では観測していない" },
  "sea-temp": { look: "out", why: NOT_YET },
  "tide-kochi": { look: "out", why: NOT_YET },
  pollen: { look: "out", why: "保存だけ。画面と記事にはまだ出さない（2026-12-27 渡辺さん）" },
  // ── 天気図・絵
  chart: { look: "daily" },
  radar: { look: "daily" },
  rain: { look: "topic", when: "雨の量の場所ごとの違いを語るとき" },
  satellite: { look: "topic", when: "高知のまわりの雲の広がりを語るとき" },
  "chart-forecast": { look: "topic", when: "予報がどんな気圧配置を見込んでいたかを語るとき" },
  // ── 気象庁の予報・発表
  forecast: { look: "daily" },
  "forecast-3h": { look: "daily" },
  overview: { look: "daily" },
  warning: { look: "check", out: "高知市に、警報・注意報・竜巻注意情報のどれかが出ていた日" },
  outlook: { look: "check", out: "高知県中部のその日に、警報級の可能性の「高」か「中」が付いた日" },
  typhoon: { look: "check", out: "台風の中心が、高知から1000km より近くに来た日" },
  "rain-forecast": { look: "topic", when: "雨の始まりや終わりの見込みと実際の違いを語るとき" },
  longrange: { look: "topic", when: "この先の見通しを語るとき" },
  // ── モデルの計算
  "model-prev": { look: "daily" },
  model: { look: "topic", when: "上空の気温や風の計算と、実際を比べるとき" },
  "app-forecast": { look: "topic", when: "雨や雲の見込みが途中で変わったかを語るとき" },
  air: { look: "topic", when: "空気の汚れやかすみを語るとき" },
  ensemble: { look: "out", why: NOT_YET },
  "ensemble-spread": { look: "out", why: NOT_YET },
  "wave-tosa": { look: "out", why: `${NOT_YET}。出るのも数か月あと` },
  // ── 資料
  tanki: { look: "out", why: PDF },
  shukan: { look: "out", why: PDF },
  kaisetsu: { look: "out", why: `${NOT_YET}。一般向けの公式の発表なので、使える見込みはある` },
  "kochi-geppo": { look: "out", why: "出るのは翌月の下旬ごろで、記事を書く日にはまだ無い" },
  "yohoshi-shiryo": { look: "out", why: "日ごとの記録ではない。考え方を学ぶための資料" },
};
/** 材料の道具が、毎回かならず取り出すか調べる物。 */
export const MUST_READ = Object.entries(WATCH).filter(([, w]) => w.look === "daily" || w.look === "check").map(([id]) => id);
