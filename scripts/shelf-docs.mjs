// 棚 `yohoshi-shiryo`：予報の考え方を学ぶための、気象庁と高知地方気象台の資料の一覧（docs/archive.md 5章、2026-12-27 渡辺さん「取得できるものは構造化し取得してください」）。
// 日ごとの記録ではないので、「資料の月」（事例の日・その年の12月・年度の終わりの3月・改訂の月。掲載だけの物はファイルの作られた月）で並べる。
// 出どころが新しい版に替わったら、行を足す（前の版の行は消さない）。もう置いた月に足すときは、`fill --again` で取り直す。
const EXPERT = "https://www.jma.go.jp/jma/kishou/know/expert/pdf/";
const TEXT = "https://www.jma.go.jp/jma/kishou/books/yohkens/";
const KOCHI = "https://www.data.jma.go.jp/kochi/";

/** group：textbook 教科書・用語／practice 予報作業の実例と手順／special 現象ごとの資料／year 高知の年報／case 高知で起きた現象の資料 */
export const DOCS = [
  // 教科書・用語
  ["2020-03", "textbook", "中小規模気象学（図解説）", `${EXPERT}textbook_meso_v2.1.pdf`],
  ["2021-08", "textbook", "総観気象学 応用編", `${EXPERT}textbook_synop_advance_20210831.pdf`],
  ["2021-08", "textbook", "総観気象学 応用編の正誤表", `${EXPERT}textbook_synop_advance_correction_20210831.pdf`],
  ["2022-03", "textbook", "総観気象学 理論編", `${EXPERT}textbook_synop_theory_20220318.pdf`],
  ["2025-03", "textbook", "総観気象学 基礎編（改訂）", `${EXPERT}textbook_synop_basic_revision_20250331.pdf`],
  ["2020-03", "textbook", "天気図の解説（実況）", `${EXPERT}kaisetsu_jikkyo.pdf`],
  ["2020-03", "textbook", "天気図の解説（予想）", `${EXPERT}kaisetsu_yosou.pdf`],
  ["2026-03", "textbook", "予報解説資料の専門用語", `${EXPERT}yougo_senmon.pdf`],
  // 予報作業の実例と手順（年度ごとの研修の教材）
  ...[
    [24, 1, "実例に基づいた予報作業の例"], [24, 3, "ひまわり8号による総観規模の現象の把握"], [24, 4, "地方の官署での実況監視・解析作業の例"],
    [23, 1, "実例に基づいた予報作業の例"], [22, 1, "実例に基づいた予報作業の例"], [22, 6, "ひまわり8号の画像を用いた霧の監視"],
    [21, 1, "実例に基づいた予報作業の例"], [21, 2, "線状降水帯の発生条件の再考察"],
    [20, 1, "実例に基づいた予報作業例"], [20, 2, "総観場の把握と局地気象解析"], [20, 6, "鉛直シアーと上空の湿度"],
    [19, 1, "これからの予報官に求められるもの"], [19, 2, "実例に基づいた予報作業の例"], [19, 3, "予報作業での渦位の利用"],
    [18, 1, "実例に基づいた予報作業の例"], [18, 2, "集中豪雨の事例の抽出と環境場の統計"],
  ].map(([vol, ch, title]) => [`${1995 + vol}-03`, "practice", `研修テキスト第${vol}巻 第${ch}章 ${title}`, `${TEXT}${vol}/chapter${ch}.pdf`]),
  ["2021-03", "practice", "気象現象の理解に基づく局地気象解析", `${EXPERT}r2_text/r2_jitsurei.pdf`],
  ["2022-03", "practice", "予報担当者に求められる予報技術と予報作業の例", `${EXPERT}r3_text/r3_jitsurei.pdf`],
  // 現象ごと
  ["2021-03", "special", "シビア現象の監視・予測", `${EXPERT}r2_text/r2_storm.pdf`],
  ["2021-03", "special", "霧プロダクト", `${EXPERT}r2_text/r2_fog.pdf`],
  ["2021-03", "special", "推計気象分布", `${EXPERT}r2_text/r2_kishoubunpu.pdf`],
  ["2025-03", "special", "推計気象分布の概要と天気推定手法", `${EXPERT}r6_text/r6_suikeikishoubunpu.pdf`],
  ["2022-03", "special", "顕著な大雨に関する気象情報", `${EXPERT}r3_text/r3_kenchoame.pdf`],
  ["2021-04", "special", "予報現業で作成する天気図", `${EXPERT}tenkizu/01_tenkizu.pdf`],
  ["2021-04", "special", "低気圧・前線の概念モデル", `${EXPERT}tenkizu/03_gainen.pdf`],
  ["2021-04", "special", "前線の定義と解析（梅雨前線以外）", `${EXPERT}tenkizu/04_teigi.pdf`],
  ["2021-04", "special", "前線の定義と解析（梅雨前線）", `${EXPERT}tenkizu/05_teigi.pdf`],
  ["2021-04", "special", "地上天気図の前線解析", `${EXPERT}tenkizu/06_kaiseki.pdf`],
  ["2021-04", "special", "地上天気図の標準的な解析手法", `${EXPERT}tenkizu/07_syuhou.pdf`],
  ["2021-04", "special", "衛星の色の合成画像の読み方", `${EXPERT}eisei/00_gouseigazou.pdf`],
  // 高知の年報
  ...[2022, 2023, 2024, 2025].map((y) => [`${y}-12`, "year", `高知県の気象 年報 ${y}年`, `${KOCHI}kochinokishou/${y}y.pdf`]),
  // 高知で起きた現象（月は、現象の起きた月）
  ["1970-08", "case", "台風第10号（1970年8月）", `${KOCHI}kako_saigai/19700820/19700820.html`],
  ["1972-07", "case", "大雨（1972年7月）", `${KOCHI}kako_saigai/19720704/19720704.html`],
  ["1975-08", "case", "台風第5号（1975年8月）", `${KOCHI}kako_saigai/19750816/19750816.html`],
  ["1976-09", "case", "台風第17号（1976年9月）", `${KOCHI}kako_saigai/19760908/19760908.html`],
  ["1998-09", "case", "高知豪雨（1998年9月）", `${KOCHI}kako_saigai/19980924/19980924.html`],
  ["2001-09", "case", "高知県西南豪雨（2001年9月）", `${KOCHI}kako_saigai/20010906/20010906.html`],
  ["2004-10", "case", "台風第23号（2004年10月）", `${KOCHI}kako_saigai/20041020/t0423.pdf`],
  ["2018-07", "case", "平成30年7月豪雨", `${KOCHI}kako_saigai/20180708/20180708.html`],
  ["2022-12", "case", "大雪（2022年12月）", `${KOCHI}kako_saigai/20221223/20221223.html`],
  ["2025-09", "case", "気象速報（2025年9月5日）", `${KOCHI}oshirase/kishousokuhou20250905.pdf`],
].map(([month, group, title, url]) => ({ month, group, title, url }));
