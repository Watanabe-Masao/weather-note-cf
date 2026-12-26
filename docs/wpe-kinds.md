# WPE の型×要素の表

`shared/wpe/kinds.ts`（演算の型・変数の要素・WPE の外の場所）と、演算の登録（`shared/wpe/registry.ts`）・意味の台帳（`shared/wpe/ledger.ts` の MEANINGS）から、
試験（`test/wpe/kinds.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。まだ作っていない型は、使い道と決めた日のあるもの（`PLANNED`）だけを載せる。

● WPE の演算　◆ WPE の外の正本（1 か所、入口あり）　◐ 同じ種類の計算をもう一度している所（寄せる候補）　○ まだ作っていない型（使い道が決まっている）　— まだ無い

（画面なし） は、作ってあるがアプリの画面からはまだ使っていないもの（アプリの入口 `src/main.tsx` から import をたどって決める）。

| 型 | 気温 | 雨・雪 | 日照・日射 | 風・湿度・気圧ほか | 天気・空 | 暦・天文 | 時別（変数を選ぶ） |
|---|---|---|---|---|---|---|---|
| 続き | ● `day.run@1`（画面なし）<br>◆ `flowStateOf`（画面なし）<br>◆ `seasonFirstOf`（画面なし） | ● `agg.streak@1`<br>◆ `rainShapeOf`（画面なし）<br>◐ `longestRun` | ◐ `longestRun` | — | ◆ `skyFlowOf`（画面なし） | — | ● `series.features@4` |
| 傾向 | ◆ `flowStateOf`（画面なし）<br>◐ `trendOf`（画面なし）<br>◐ `aheadOf`（画面なし）<br>○ 傾向（A24） | — | — | — | — | — | ● `series.features@4` |
| 出来事 | ◆ `seasonFirstOf`（画面なし） | ◆ `rainShapeOf`（画面なし）<br>◐ `rainState`<br>○ 今日の雨 | — | ◐ `rainState` | ◆ `skyFlowOf`（画面なし） | — | ● `series.features@4`<br>○ このあと |
| 順位・極値 | ● `standing.rank@3`<br>● `agg.extreme@2`<br>● `day.delta@1`<br>◆ `sameSeasonOf`（画面なし）<br>◆ `seasonSpreadOf`（画面なし）<br>◆ `seasonFirstOf`（画面なし）<br>◐ `dayMonth`<br>◐ `standoutsOf`<br>○ 月の中の順位の並び | ◆ `rainShapeOf`（画面なし）<br>◆ `sameSeasonOf`（画面なし）<br>◆ `rainRangeOf`（画面なし）<br>○ 月の中の順位の並び | ◆ `seasonSpreadOf`（画面なし） | ◆ `seasonSpreadOf`（画面なし） | — | — | ● `series.features@4` |
| 数え・割合・最多 | ● `agg.count@2`<br>◆ `sameSeasonOf`（画面なし）<br>◆ `seasonSpreadOf`（画面なし）<br>◐ `aheadState`<br>◐ `MonthReport`<br>◐ `FeelMonth`<br>◐ `WeekDetail` | ● `agg.count@2`<br>◆ `shareOf`（画面なし）<br>◆ `sameSeasonOf`（画面なし）<br>◆ `rainRangeOf`（画面なし）<br>◐ `WeekDetail` | ● `agg.count@2`<br>◆ `seasonSpreadOf`（画面なし）<br>◐ `WeekDetail` | ◆ `seasonSpreadOf`（画面なし）<br>◐ `statsOf` | ◆ `tallyKinds`（画面なし） | — | — |
| 差 | ● `temp.change@2`<br>● `day.delta@1`<br>◆ `pairDiffOf`<br>◆ `nearAll`<br>◐ `dayMonth`<br>◐ `standoutsOf`<br>◐ `summaryCells`<br>◐ `aheadState` | ◆ `pairDiffOf`<br>◐ `summaryCells` | ◆ `pairDiffOf`<br>◐ `summaryCells` | ◐ `summaryCells` | — | — | ● `series.features@4` |
| 位置（最近 5 年の幅・平年の段・季節） | ● `standing.stats@2`<br>◆ `usualOf`<br>◆ `normalStep`<br>◆ `seasonTempClaimOf`<br>◆ `seasonSpreadOf`（画面なし）<br>○ この時季の段の数<br>○ この時季の幅の両端 | ◆ `rainRangeOf`（画面なし）<br>○ 雨と風のこの時季の幅 | ◆ `seasonSpreadOf`（画面なし）<br>○ この時季の幅の両端 | ◆ `seasonSpreadOf`（画面なし）<br>○ この時季の幅の両端<br>○ 雨と風のこの時季の幅 | — | — | — |
| 類似 | ○ 似た日 | ○ 似た日 | — | — | ○ 似た日 | — | — |
| 暦・天文 | — | — | — | — | — | ◆ `solsticeClaimOf`<br>◆ `koyomiSeasonOf`<br>◆ `seasonOf`<br>◐ `seasonMonths`（画面なし） | — |
| 材料の値（平均・合計。ほかの型の土台） | ● `agg.mean@1`<br>○ day.range | ● `agg.sum@1` | ● `radiation.midday@1`<br>● `agg.sum@1` | — | — | — | ● `hour.mean@4`<br>● `hour.median@4` |

## WPE の外の場所

◐ は、寄せたらこの一覧から外す。場所（ファイルか export の名前）が消えたり移ったりすると、試験が落ちる。

| 印 | 場所 | 何か | 型 | 寄せる先 |
|---|---|---|---|---|
| ◆ | `shared/usual.ts#usualOf` | 最近 5 年のこの時季の値の幅（画面の言葉は USUAL_WORDS） | 位置（最近 5 年の幅・平年の段・季節） | — |
| ◆ | `shared/wpe/ops/standing.ts#normalStep` | 平年の 7 段 | 位置（最近 5 年の幅・平年の段・季節） | — |
| ◆ | `shared/claims/seasonTemp.ts#seasonTempClaimOf` | 季節の中の暖かさ（同じ平年の日を逆に引く） | 位置（最近 5 年の幅・平年の段・季節） | — |
| ◆ | `shared/wpe/publicPeriod.ts#pairDiffOf` | 2 つの期間の差（同じ日をそろえて比べる） | 差 | — |
| ◆ | `shared/x1/near.ts#nearAll` | 前後の日との比べ（X1、最高気温） | 差 | — |
| ◆ | `shared/claims/dayFlow.ts#flowStateOf` | 流れの状態（隣り合う日の上がり下がり 3 つから 続く・変わる・繰り返す・動き出す・横ばい・分からない。予報の日も含む。表は docs/day-flow.md） | 続き・傾向 | — |
| ◆ | `shared/claims/solstice.ts#solsticeClaimOf` | 朝と夕方の折り返し（冬至のころ） | 暦・天文 | — |
| ◆ | `shared/koyomiSeason.ts#koyomiSeasonOf` | 暦の季節（二十四節気） | 暦・天文 | — |
| ◆ | `shared/seasonCalendar.ts#seasonOf` | 気象の季節（3 か月） | 暦・天文 | — |
| ◆ | `shared/claims/share.ts#shareOf` | 日数の割合（数えの答えから。分母は確かめられた日と期間全体の 2 つ、言い方は SHARE_WORDS） | 数え・割合・最多 | — |
| ◆ | `shared/dayKinds.ts#tallyKinds` | 日の天気の種類ごとの日数（概況の初めの言葉で 晴れ・くもり・雨・雪。いちばん多かった天気の言い方は MOST_KIND_WORDS） | 数え・割合・最多 | — |
| ◆ | `shared/claims/rainShape.ts#rainShapeOf` | 雨の降り方（1 時間ごとの雨の並びから、時間の形 9 つのどれか 1 つと、集中・ピークなどの寄り方。12/23、言い方は RAIN_SHAPE_WORDS。表は docs/rain-shape.md） | 出来事・続き・順位・極値 | — |
| ◆ | `shared/claims/skyFlow.ts#skyFlowOf` | 一日の中の天気の移り変わり（1 時間ごとの天気の記録から、同じ空が 3 時間以上続いた塊と、一日の形 7 つのどれか 1 つ。12/26、毎日の記事の材料のため。雨の時刻と量は rainShapeOf が言う） | 出来事・続き | — |
| ◆ | `shared/claims/sameSeason.ts#sameSeasonOf` | 1978 年からの同じ時季（同じ月日の前後 7 日）の中の順位と、もっと高い・低い（雨は多い）日のあった年の数、上位の日付（12/26、毎日の記事の材料のため。最近 5 年の幅は usualOf） | 順位・極値・数え・割合・最多 | — |
| ◆ | `shared/claims/rainRange.ts#rainRangeOf` | 最近 5 年のこの時季（同じ月日の前後 30 日）の、雨の日の割合と、雨の日の中での量の位置と順位（12/26、毎日の記事の材料のため） | 位置（最近 5 年の幅・平年の段・季節）・数え・割合・最多・順位・極値 | — |
| ◆ | `shared/claims/seasonSpread.ts#seasonSpreadOf` | 最近 5 年のこの時季（同じ月日の前後 15 日）の中の、寒暖差・日照・露点の一日の平均の位置と順位、日照が 0 時間の日の割合（12/26、毎日の記事の材料のため） | 位置（最近 5 年の幅・平年の段・季節）・数え・割合・最多・順位・極値 | — |
| ◆ | `shared/claims/seasonFirst.ts#seasonFirstOf` | 季節の始まり（冬日・夏日など 7 つの線の、今季・今年はじめて、はじめて 3 日続いた、何日ぶり、1978 年からの中の早い・遅い。12/26、毎日の記事の材料のため） | 出来事・続き・順位・極値 | — |
| ◐ | `shared/seasonHistory.ts#seasonMonths` | 季節の月（seasonOf と同じことをもう一度書いている：K9） | 暦・天文 | shared/seasonCalendar.ts#seasonOf |
| ◐ | `shared/insights/month.ts#trendOf` | 最近の気温の傾向 | 傾向 | 未定（傾向の型 A24 を調べてから） |
| ◐ | `shared/insights/month.ts#aheadOf` | この先の気温の傾向 | 傾向 | 未定（傾向の型 A24 を調べてから） |
| ◐ | `shared/insights/month.ts#dayMonth` | この 1 か月の中の順位・前の日からの下がり幅の順位 | 順位・極値・差 | standing.rank@3・day.delta@1 |
| ◐ | `src/monthReport.ts#standoutsOf` | 月の中で目立った日（前の日との差） | 差・順位・極値 | day.delta@1 |
| ◐ | `src/ui/chartDiff.ts#summaryCells` | 項目ごとの比べた日との差 | 差 | 未定 |
| ◐ | `shared/claims/ahead.ts#aheadState` | この先の日の向きの数え（高い日・低い日） | 数え・割合・最多・差 | 未定 |
| ◐ | `shared/claims/daySummary.ts#rainState` | 1 日のまとめの文（雨・風の出来事） | 出来事 | series.features@4 |
| ◐ | `src/monthStats.ts#statsOf` | 嵐の日の数え（月の概要、shared/storm.ts stormDays。冬日・夏日・晴れの日は 12/20 に agg.count@2 へ寄せた。予報の行は 12/21 から数えない） | 数え・割合・最多 | agg.count@2 |
| ◐ | `src/ui/month/MonthReport.tsx#MonthReport` | 寒暖差 10℃ 以上の日の数え（月のレポート。日の寒暖差の変数 day.range が無い） | 数え・割合・最多 | 未定（day.range の定義：最高と最低の日・時間帯・品質・出どころがそろうことを先に） |
| ◐ | `src/ui/month/FeelMonth.tsx#FeelMonth` | 肌感の段ごとの日数と構成比（月の概要） | 数え・割合・最多 | 未定（割合の部品のあと） |
| ◐ | `src/ui/month/WeekDetail.tsx#WeekDetail` | 曜日をまとめた日数の割合と割合の差（月の曜日） | 数え・割合・最多 | 未定（割合の部品のあと。分母はまとめた日の数） |
| ◐ | `shared/longestRun.ts#longestRun` | いちばん長く続いた日（月のレポート。12/21 から日ごとの成立は agg.count@2 の答え） | 続き | 未定（期間の中の最長の問い。agg.streak・runBack は終わりの日からの続きで別の問い） |

## 画面につながっているか

アプリの入口から import をたどって届くファイルのうち、演算の入口の名前（`OP_ENTRIES`）を import するか意味の id を書くファイル、正本の名前を import するファイル（3 つまで）。WPE の中（`shared/wpe/`）は数えない。

| 印 | 演算・正本 | 使っている所 |
|---|---|---|
| ● | `standing.stats@2` | `src/ui/TempStanding.tsx` |
| ● | `standing.rank@3` | `src/ui/tempStanding.ts` |
| ● | `hour.mean@4` | `src/hourAverage.ts` |
| ● | `hour.median@4` | `src/hourAverage.ts` |
| ● | `series.features@4` | `src/ui/rainCool.ts` |
| ● | `temp.change@2` | `src/ui/rainCool.ts`<br>`src/ui/tempFall.ts` |
| ● | `radiation.midday@1` | `src/metrics.ts` |
| ● | `agg.mean@1` | `src/monthStats.ts`<br>`src/monthWeek.ts` |
| ● | `agg.sum@1` | `shared/claims/period.ts`<br>`shared/claims/periodRain.ts`<br>`src/monthStats.ts`<br>ほか 1 |
| ● | `agg.count@2` | `shared/claims/monthRain.ts`<br>`shared/words/monthRainDays.ts`<br>`src/monthStats.ts`<br>ほか 1 |
| ● | `agg.streak@1` | `shared/claims/rainDry.ts`<br>`shared/words/rainDry.ts` |
| ● | `agg.extreme@2` | `shared/claims/lastYearMax.ts`<br>`shared/claims/periodLow.ts` |
| ● | `day.delta@1` | `src/ui/changeRows.ts` |
| ● | `day.run@1` | 画面なし |
| ◆ | `usualOf` | `src/ui/StandRulers.tsx`<br>`src/ui/TempStanding.tsx` |
| ◆ | `normalStep` | `shared/claims/seasonTemp.ts` |
| ◆ | `seasonTempClaimOf` | `src/ui/todayAnswer/seasonCard.tsx` |
| ◆ | `pairDiffOf` | `shared/claims/monthRain.ts`<br>`shared/claims/periodRain.ts`<br>`src/monthStats.ts`<br>ほか 1 |
| ◆ | `nearAll` | `shared/insights/day.ts`<br>`src/ui/nearBars/NearBars.tsx` |
| ◆ | `flowStateOf` | 画面なし |
| ◆ | `solsticeClaimOf` | `src/ui/todayAnswer/NearWords.tsx` |
| ◆ | `koyomiSeasonOf` | `src/koyomi/KoyomiRing.tsx`<br>`src/koyomi/KoyomiSheet.tsx`<br>`src/koyomi/koyomiNow.ts` |
| ◆ | `seasonOf` | `shared/claims/moveUsual.ts`<br>`shared/claims/seasonTemp.ts`<br>`shared/koyomiSeason.ts`<br>ほか 5 |
| ◆ | `shareOf` | 画面なし |
| ◆ | `tallyKinds` | 画面なし |
| ◆ | `rainShapeOf` | 画面なし |
| ◆ | `skyFlowOf` | 画面なし |
| ◆ | `sameSeasonOf` | 画面なし |
| ◆ | `rainRangeOf` | 画面なし |
| ◆ | `seasonSpreadOf` | 画面なし |
| ◆ | `seasonFirstOf` | 画面なし |

## まだ作っていない型

使い道（どの札・画面が要るか）と決めた日のあるものだけ（`shared/wpe/kinds.ts` の PLANNED）。作ったら、ここから外す（同じ名前の演算や場所ができると試験が落ちる）。作る順は工程表で持つ。

| 印 | 名前 | 何か | 型／要素 | 使い道 | 決めた日 |
|---|---|---|---|---|---|
| ○ | 月の中の順位の並び | 月の中の順位（standing.rank）の、並べた日付と値の一覧 | 順位・極値／気温・雨・雪 | 毎日の記事の図と表（「この月でいちばん低い」に添える） | 12/26 渡辺さん：まず候補として書き、検証してから作る（記事はそれまで手で数える） |
| ○ | この時季の段の数 | 「この時季としては高め・低め」（usualOf）の中心と幅の数 | 位置（最近 5 年の幅・平年の段・季節）／気温 | 毎日の記事の物差しの図 | 12/26 渡辺さん：まず候補として書き、検証してから作る |
| ○ | この時季の幅の両端 | 寒暖差・日照・湿り（seasonSpreadOf）の 8 割の幅と、いちばん小さい・大きい値 | 位置（最近 5 年の幅・平年の段・季節）／気温・日照・日射・風・湿度・気圧ほか | 毎日の記事の物差しの図（帯の外の目盛り） | 12/26 渡辺さん：まず候補として書き、検証してから作る（順位と日付の並びは同じ日に作った） |
| ○ | 今日の雨 | 今日の雨の出来事（降った時間・量） | 出来事／雨・雪 | 今日の札「今日の目立つこと」の出来事 | 12/22 今日の札の決まり（渡辺さん「おすすめで」）：あとで作る |
| ○ | このあと | 今日の残りの時間で知っておくこと（雨の降り始め・晴れ間） | 出来事／時別（変数を選ぶ） | 今日の札「このあと」 | 12/22 渡辺さん「おすすめで」：最初の版に入れず、あとで作る |
| ○ | 雨と風のこの時季の幅 | 最近 5 年のこの時季の雨・風の幅（気温の usualOf と同じ作り方） | 位置（最近 5 年の幅・平年の段・季節）／雨・雪・風・湿度・気圧ほか | 何もない日の一言に雨と風を入れる | 12/22 渡辺さん「おすすめで」：今は気温だけ。最近 5 年の日ごとの記録を取り込んでから（雨は 12/26 に記事の材料として rainRangeOf を作った。残りは札の言葉と、計器の高さがそろう 2028-03 からの風） |
| ○ | day.range | 日の寒暖差（最高と最低の日・時間帯・品質・出どころがそろう日だけ） | 材料の値（平均・合計。ほかの型の土台）／気温 | 月のレポートの寒暖差 10℃ 以上の数え（◐ MonthReport を寄せる先） | 12/21 外部レビュー CNT-R を照らして寄せる先に決めた（day.range の定義が先） |
| ○ | 傾向（A24） | 最近とこの先の気温の傾向 | 傾向／気温 | ◐ trendOf・aheadOf を寄せる先（月の概要の傾向の文） | 12/18 渡辺さん：外部レビュー v2 の足りない 4 つは型の表の最初の材料 |
| ○ | 似た日 | 似た天気の日を過去から探す | 類似／気温・雨・雪・天気・空 | ウィジェット構想 1「天気の記憶」 | 12/18 渡辺さん：ウィジェットは後で作る。要る型は型の表の材料にする |
