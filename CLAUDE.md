# 入口（このリポジトリで作業する AI へ）

このファイルは案内だけです。決まりの本体は置きません（2026-11-30 渡辺さん、文書の棚卸し ⑤）。

**作業を始める前に、`docs/thread-rules.md` を読み、それに従ってください。** スレッドの役割、相談する物、PR とマージの進め方、いつも守ることが書いてあります。読めないときは、作業を始めずにそう伝えてください。

いつも守ること（くわしくは thread-rules）：
- `Watanabe-Masao/weather-note`（-cf のない方）には push しない。
- マージは、検査が全部通ってから。画面の文・意味・見え方・決まりが変わる PR は、先に渡辺さんの OK を取る。
- 秘密の鍵・メールアドレス・アプリの URL を、リポジトリ・issue・PR・Actions の出力に書かない（このリポジトリは公開）。
- 頼まれた範囲の外のファイルは触らない。要るときは、わけを PR に書く。
- 意味に関わることで迷ったら勝手に決めず、渡辺さんに聞く。

決まりの正本がどこにあるか：
- 仕組み・データの扱い・計算・API：`README.md`
- 見た目と操作：`docs/design-system.md`／一日の中の区切り：`docs/time-bands.md`
- 何のデータを、いつからいつまで持っているか：`docs/data-holdings.md`（`shared/dataHoldings.ts` から作る）
- 記事の担当が見るべき物のリスト（対象・対象外とわけ）：`docs/watch-list.md`（`shared/watchList.ts` から作る。データを足したら、ここにも足す）
- データの地図と表の置き場所：`docs/data-map.md`／知らせと障害の手引き：`docs/runbook.md`
- 予報の履歴（発表ごとの予報の残し方・見せ方・比べ方）で決めたこと：`docs/forecast-history.md`
- 原本の控えと、何度も読む過去のデータの棚（倉庫、`weather-note-archive`）：何がいつからあるか・取り出し方・してはいけないこと・戻す手順 `docs/archive.md`
- WPE（解析エンジン）の基本理念：`docs/wpe-principles.md`
- 画面を写して確かめる道具（幅・明るい／暗い・記事の面、`npm run shot`）：`docs/screen-shots.md`
- 試験の質（大事な決まりの台帳・壊して確かめる手順・チェックリスト）：`docs/test-quality.md`
- 計算の決まり：`docs/engineering-principles.md`／WPE の型の研究の手順と基準：`docs/wpe-research-rules.md`（進め方と雛形：`docs/wpe-research-guide.md`）
- 満月の物語：作り方 `docs/moon-story.md`、合否 `docs/moon-story-quality-standard.md`、手順 `docs/moon-story-quality-process.md`
- 暦のカレンダー（二十四節気の行とシート）：役目・立ち振る舞い・中身の選び方 `docs/koyomi.md`
- きのうの振り返り（毎日の読み物）：書く視点・事実と仮説の確かめ方・チェックリスト・図の役 `docs/lookback.md`
