// 空の読みもの（読み物、2026-12-21 渡辺さん）：満月の物語とは別のシリーズ。画面・手順・決まりの文書を共有しない（12/21 7:07）。
//
// 公開の印は TOJI_PUBLISHED。下書きの間は、開発の画面（vite dev）だけで読める。本番の build では、記事の塊も札の入口も作られない。
// 本番で消すのは、使う所の `import.meta.env.DEV` の字そのもの（src/ui/lazyScreens.tsx の ReadingSheet と、NearWords の入口の 2 か所）。
// build は別のファイルの定数を畳まずに記事の塊を作ってしまう（12/21 に dist で確かめた）ので、この定数では消さない。
// 印と 2 か所が食い違わないことは scripts/reading-drafts.mjs が dist を読んで確かめる（守り②「下書きを出さない試験」、
// 12/21 10:23 渡辺さん「よろしく」の 4 つの守りの 1 つ）：下書きなら dist に記事の文も入口も無い、公開なら両方ある。
// 公開するのは、渡辺さんの OK を受けた PR で、この印と 2 か所の条件を一緒に変えるときだけ。

/** 冬至の回（第 1 話）を公開したか。原稿：sky-reading/冬至_原稿_第6版_2026-12-21.md。scripts/reading-drafts.mjs がこの行を読む。 */
export const TOJI_PUBLISHED = false;

/**
 * 札からの入口を出す主文（冬至の札 sun.turn の 6 つのうち）。読み物の問い「冬至の前から夕暮れが遅くなるのはなぜ？」に、
 * その日の札の主文がそのまま重なる 3 つだけ（D6 の勧め）。冬至から日がたった日（after.longer など）は出さない。
 */
export const TOJI_ENTRY_WORDS: readonly string[] = ["sun.turn.before", "sun.turn.day", "sun.turn.after.early"];

/** 記事の例の地点（高知）。入口はいまこの地点の札だけ。記事の文はここから読まない（本番の最初の JS に記事の文を入れないため）。 */
export const TOJI_STATION = "47893";
