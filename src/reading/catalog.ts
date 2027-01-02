// 空の読みもの（読み物、2026-12-21 渡辺さん）：満月の物語とは別のシリーズ。画面・手順・決まりの文書を共有しない（12/21 7:07）。
//
// 公開の印は TOJI_PUBLISHED。下書きの間は、開発の画面（vite dev）だけで読める。本番の build では、記事の塊も札の入口も作られない。
// 本番で消すのは、使う所の `import.meta.env.DEV` の字そのもの（src/ui/lazyScreens.tsx の ReadingSheet と、NearWords の入口の 2 か所）。
// build は別のファイルの定数を畳まずに記事の塊を作ってしまう（12/21 に dist で確かめた）ので、この定数では消さない。
// 印と 2 か所が食い違わないことは scripts/reading-drafts.mjs が dist を読んで確かめる（守り②「下書きを出さない試験」、
// 12/21 10:23 渡辺さん「よろしく」の 4 つの守りの 1 つ）：下書きなら dist に記事の文も入口も無い、公開なら両方ある。
// 公開するのは、渡辺さんの OK を受けた PR で、この印と 2 か所の条件を一緒に変えるときだけ。

import type { SolsticeStage } from "../../shared/claims/solstice";

/** 冬至の回（第 1 話）を公開したか（2026-12-21 19:43 渡辺さん「公開へ進めましょう」）。文の正本は ./toji.ts。scripts/reading-drafts.mjs がこの行を読む。 */
export const TOJI_PUBLISHED = true;

/** 記事の題。札の入口の字と記事の題の両方がここを読む（手で写すと食い違うため、S33）。 */
export const TOJI_TITLE = "冬至の前から、夕暮れが遅くなり始めるのはなぜ？";

/** 読む目安の分。記事の扉と札の入口の両方がここを読む（記事のデータを札へ持ち込まないため）。 */
export const TOJI_MINUTES = 7;

/**
 * 札からの入口を出す段（冬至の札の 6 つのうち、shared/claims/solstice.ts）。記事の問い（題）に、その日の札の主文がそのまま重なる 3 つだけ
 * （D6 の勧め）。冬至から日がたった日（afterLonger など）は出さない。記事は地点によらない仕組みの話なので、入口はどの地点の札にも出る。
 */
export const TOJI_ENTRY_STAGES: readonly SolsticeStage[] = ["before", "day", "afterEarly"];

/** 立春の回（第 2 話）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const RISSHUN_PUBLISHED = false;
/** 記事の題と読む目安の分（入口と記事の両方がここを読む）。 */
export const RISSHUN_TITLE = "同じ長さの、ちがう昼";
export const RISSHUN_MINUTES = 6;

/** 春分の回（第 3 話）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const SHUNBUN_PUBLISHED = false;
export const SHUNBUN_TITLE = "最後のひとかけらまで、昼";
export const SHUNBUN_MINUTES = 6;

/** 立夏の回（第 4 話）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const RIKKA_PUBLISHED = false;
export const RIKKA_TITLE = "いちばん長い、九十日";
export const RIKKA_MINUTES = 6;

/** 夏至の回（第 5 話）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const GESHI_PUBLISHED = false;
export const GESHI_TITLE = "朝のほうへ、長い昼";
export const GESHI_MINUTES = 6;

/** 立秋の回（第 6 話）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const RISSHU_PUBLISHED = false;
export const RISSHU_TITLE = "半分来て、まだ三分の一";
export const RISSHU_MINUTES = 6;

/** 秋分の回（第 7 話）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const SHUBUN_PUBLISHED = false;
export const SHUBUN_TITLE = "同じ昼の、ちがう時刻";
export const SHUBUN_MINUTES = 7;

/** 立冬の回（第 8 話）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const RITTOU_PUBLISHED = false;
export const RITTOU_TITLE = "先に暮れて、先に戻る";
export const RITTOU_MINUTES = 6;

/** 季節の空（節気の話ではない 1 話）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const SORA_PUBLISHED = false;
export const SORA_TITLE = "空が、高くなるころ";
export const SORA_MINUTES = 5;

/** 共通ページ（8 話と季節の空をつなぐ）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。題は仮。 */
export const MONOSASHI_PUBLISHED = false;
export const MONOSASHI_TITLE = "季節の、ものさし";
export const MONOSASHI_MINUTES = 12;

/** 暦の豆知識「春分の日と秋分の日は、どう決まる？」（独立の 1 枚）を公開したか。まだ下書き。公開は、渡辺さんの OK を受けた PR で、この印と使う所の条件を一緒に変えるときだけ。 */
export const EQUINOX_DAYS_PUBLISHED = false;
export const EQUINOX_DAYS_TITLE = "春分の日と秋分の日は、どう決まる？";
