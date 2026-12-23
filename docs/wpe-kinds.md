# WPE の型×要素の表

`shared/wpe/kinds.ts`（演算の型・変数の要素・WPE の外の場所）と、演算の登録（`shared/wpe/registry.ts`）・意味の台帳（`shared/wpe/ledger.ts` の MEANINGS）から、
試験（`test/wpe/kinds.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。コードにあるものだけを並べる（作る候補は載せない）。

● WPE の演算　◆ WPE の外の正本（1 か所、入口あり）　◐ 同じ種類の計算をもう一度している所（寄せる候補）　— まだ無い

| 型 | 気温 | 雨・雪 | 日照・日射 | 風・湿度・気圧ほか | 天気・空 | 暦・天文 | 時別（変数を選ぶ） |
|---|---|---|---|---|---|---|---|
| 続き | ● `day.run@1` | ● `agg.streak@1`<br>◆ `rainShapeOf`<br>◐ `longestRun` | ◐ `longestRun` | — | — | — | ● `series.features@4` |
| 傾向 | ◐ `trendOf`<br>◐ `aheadOf` | — | — | — | — | — | ● `series.features@4` |
| 出来事 | — | ◆ `rainShapeOf`<br>◐ `summaryLines` | — | ◐ `summaryLines` | — | — | ● `series.features@4` |
| 順位・極値 | ● `standing.rank@3`<br>● `agg.extreme@2`<br>● `day.delta@1`<br>◐ `dayMonth`<br>◐ `standoutsOf` | ◆ `rainShapeOf` | — | — | — | — | ● `series.features@4` |
| 数え・割合・最多 | ● `agg.count@2`<br>◐ `aheadAnswer`<br>◐ `MonthReport`<br>◐ `FeelMonth`<br>◐ `WeekDetail` | ● `agg.count@2`<br>◆ `shareOf`<br>◐ `WeekDetail` | ● `agg.count@2`<br>◐ `WeekDetail` | ◐ `MonthReview` | ◆ `tallyKinds` | — | — |
| 差 | ● `temp.change@2`<br>● `day.delta@1`<br>◆ `pairDiffOf`<br>◆ `nearAll`<br>◐ `dayMonth`<br>◐ `standoutsOf`<br>◐ `summaryCells`<br>◐ `aheadAnswer` | ◆ `pairDiffOf`<br>◐ `summaryCells` | ◆ `pairDiffOf`<br>◐ `summaryCells` | ◐ `summaryCells` | — | — | ● `series.features@4` |
| 位置（最近 5 年の幅・平年の段・季節） | ● `standing.stats@2`<br>◆ `usualOf`<br>◆ `normalStep`<br>◆ `seasonTempClaimOf` | — | — | — | — | — | — |
| 類似 | — | — | — | — | — | — | — |
| 暦・天文 | — | — | — | — | — | ◆ `solsticeClaimOf`<br>◆ `koyomiSeasonOf`<br>◆ `seasonOf`<br>◐ `seasonMonths` | — |
| 材料の値（平均・合計。ほかの型の土台） | ● `agg.mean@1` | ● `agg.sum@1` | ● `radiation.midday@1`<br>● `agg.sum@1` | — | — | — | ● `hour.mean@4`<br>● `hour.median@4` |

## WPE の外の場所

◐ は、寄せたらこの一覧から外す。場所（ファイルか export の名前）が消えたり移ったりすると、試験が落ちる。

| 印 | 場所 | 何か | 型 | 寄せる先 |
|---|---|---|---|---|
| ◆ | `shared/usual.ts#usualOf` | 最近 5 年のこの時季の値の幅（画面の言葉は USUAL_WORDS） | 位置（最近 5 年の幅・平年の段・季節） | — |
| ◆ | `shared/wpe/ops/standing.ts#normalStep` | 平年の 7 段 | 位置（最近 5 年の幅・平年の段・季節） | — |
| ◆ | `shared/claims/seasonTemp.ts#seasonTempClaimOf` | 季節の中の暖かさ（同じ平年の日を逆に引く） | 位置（最近 5 年の幅・平年の段・季節） | — |
| ◆ | `shared/wpe/publicPeriod.ts#pairDiffOf` | 2 つの期間の差（同じ日をそろえて比べる） | 差 | — |
| ◆ | `shared/x1/near.ts#nearAll` | 前後の日との比べ（X1、最高気温） | 差 | — |
| ◆ | `shared/claims/solstice.ts#solsticeClaimOf` | 朝と夕方の折り返し（冬至のころ） | 暦・天文 | — |
| ◆ | `shared/koyomiSeason.ts#koyomiSeasonOf` | 暦の季節（二十四節気） | 暦・天文 | — |
| ◆ | `shared/seasonCalendar.ts#seasonOf` | 気象の季節（3 か月） | 暦・天文 | — |
| ◆ | `shared/words/share.ts#shareOf` | 日数の割合（数えの答えから。分母は確かめられた日と期間全体の 2 つ、言い方は SHARE_WORDS） | 数え・割合・最多 | — |
| ◆ | `shared/dayKinds.ts#tallyKinds` | 日の天気の種類ごとの日数（概況の初めの言葉で 晴れ・くもり・雨・雪。いちばん多かった天気の言い方は MOST_KIND_WORDS） | 数え・割合・最多 | — |
| ◆ | `shared/claims/rainShape.ts#rainShapeOf` | 雨の降り方（1 時間ごとの雨の並びから、時間の形 9 つのどれか 1 つと、集中・ピークなどの寄り方。12/23、言い方は RAIN_SHAPE_WORDS。表は docs/rain-shape.md） | 出来事・続き・順位・極値 | — |
| ◐ | `shared/seasonHistory.ts#seasonMonths` | 季節の月（seasonOf と同じことをもう一度書いている：K9） | 暦・天文 | shared/seasonCalendar.ts#seasonOf |
| ◐ | `shared/insights/month.ts#trendOf` | 最近の気温の傾向 | 傾向 | 未定（傾向の型 A24 を調べてから） |
| ◐ | `shared/insights/month.ts#aheadOf` | この先の気温の傾向 | 傾向 | 未定（傾向の型 A24 を調べてから） |
| ◐ | `shared/insights/month.ts#dayMonth` | この 1 か月の中の順位・前の日からの下がり幅の順位 | 順位・極値・差 | standing.rank@3・day.delta@1 |
| ◐ | `src/monthReport.ts#standoutsOf` | 月の中で目立った日（前の日との差） | 差・順位・極値 | day.delta@1 |
| ◐ | `src/ui/chartDiff.ts#summaryCells` | 項目ごとの比べた日との差 | 差 | 未定 |
| ◐ | `src/aheadAnswer.ts#aheadAnswer` | この先の日の向きの数え（高い日・低い日） | 数え・割合・最多・差 | 未定 |
| ◐ | `src/daySummaryLines.ts#summaryLines` | 1 日のまとめの文（雨・風の出来事） | 出来事 | series.features@4 |
| ◐ | `src/ui/MonthReview.tsx#MonthReview` | 嵐の日の数え（月の概要、shared/storm.ts stormDays。冬日・夏日・晴れの日は 12/20 に agg.count@2 へ寄せた。予報の行は 12/21 から数えない） | 数え・割合・最多 | agg.count@2 |
| ◐ | `src/ui/MonthReview.tsx#MonthReport` | 寒暖差 10℃ 以上の日の数え（月のレポート。日の寒暖差の変数 day.range が無い） | 数え・割合・最多 | 未定（day.range の定義：最高と最低の日・時間帯・品質・出どころがそろうことを先に） |
| ◐ | `src/ui/MonthReview.tsx#FeelMonth` | 肌感の段ごとの日数と構成比（月の概要） | 数え・割合・最多 | 未定（割合の部品のあと） |
| ◐ | `src/ui/MonthReview.tsx#WeekDetail` | 曜日をまとめた日数の割合と割合の差（月の曜日） | 数え・割合・最多 | 未定（割合の部品のあと。分母はまとめた日の数） |
| ◐ | `shared/longestRun.ts#longestRun` | いちばん長く続いた日（月のレポート。12/21 から日ごとの成立は agg.count@2 の答え） | 続き | 未定（期間の中の最長の問い。agg.streak・runBack は終わりの日からの続きで別の問い） |
