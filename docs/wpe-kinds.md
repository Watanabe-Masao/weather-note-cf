# WPE の型×要素の表

`shared/wpe/kinds.ts`（演算の型・変数の要素・WPE の外の場所）と、演算の登録（`shared/wpe/registry.ts`）・意味の台帳（`shared/wpe/ledger.ts` の MEANINGS）から、
試験（`test/wpe/kinds.test.ts`）が作る表（`npm run wpe-map`）。手で直さない。まだ作っていない型は、使い道と決めた日のあるもの（`PLANNED`）だけを載せる。

● WPE の演算　◆ WPE の外の正本（1 か所、入口あり）　◐ 同じ種類の計算をもう一度している所（寄せる候補）　○ まだ作っていない型（使い道が決まっている）　— まだ無い

（画面なし） は、作ってあるがアプリの画面からはまだ使っていないもの（アプリの入口 `src/main.tsx` と、サーバーで決める札の出口 `worker/src/cardDoor.ts`・計算した答えの出口 `worker/src/answers/feelCompare.ts` から import をたどって決める）。

## 型番の一覧

計算を呼ぶときの番号（2026-12-26 渡辺さんが「順位-03」の形に決定。台帳は `shared/wpe/kinds.ts` の `TYPE_NOS`）。

- 番号は「形の名前-2 けた」。一度付けたら、名前や計算の版が変わっても変えない。やめた型の番号も使い回さず、行にわけを残す。
- 番号は候補の段階で付ける（あとからでもよい。無い物は「—」）。今ある型に数や一覧を足すだけの候補は、足す先の番号で言う（下の「まだ作っていない型」）。
- 形が 2 つ以上ある型も、番号は主な形で 1 つだけ。気温・雨などの要素は番号に入れず、欄で見る。写し（◐）には付けず、寄せる先の番号で言う。

| 番号 | 印 | 名前 | 何か | 要素 | 画面 |
|---|---|---|---|---|---|
| 続き-01 | ● | `agg.streak@1` | 続いた日の数 | 雨・雪 | あり |
| 続き-02 | ● | `day.run@1` | 前の日より下がった（上がった）日の続き | 気温 | なし |
| 続き-03 | ◆ | `flowStateOf` | 流れの状態（隣り合う日の上がり下がり 3 つから 続く・変わる・繰り返す・動き出す・横ばい・分からない。予報の日も含む。表は docs/day-flow.md） | 気温 | あり |
| 続き-04 | ◆ | `monthDryRunOf` | 月の初めからこの日までの、1mm 以上の雨の無い日のいちばん長い続きと、1978 年からの同じ月・同じ日数の中の順位（12/27、記事から出た型の候補「雨の日のあいだ」。毎日の記事の材料のため） | 雨・雪 | なし |
| 続き-05 | ◆ | `rainMarksOf` | 10 分ごとの雨の記録の続き・回数（0.5mm に届かない雨も数える）（12/28、記事から出た型の候補。毎日の記事の材料のため） | 雨・雪 | なし |
| 続き-06 | ◆ | `sunMarksOf` | 10 分ごとの、日が差した時間の続きと、10 分に足りなかった所（12/28、同上） | 日照・日射 | なし |
| 続き-07 | ◆ | `windRunsOf` | 10 分ごとの風向（北・東・南・西寄り）の、1 時間以上の続き（12/28、同上） | 風・湿度・気圧ほか | なし |
| 続き-08 | ◆ | `stillOf` | 10 分ごとの気温が 0.5℃ の幅の中におさまった、いちばん長い続き（12/28、同上） | 気温 | なし |
| 傾向-01 | ○ | 傾向（A24） | 最近とこの先の気温の傾向 | 気温 | — |
| 出来事-01 | ● | `series.features@4` | 時系列の共通の特徴量（時間の格子の上で：出来事の幅・確かめた時間・連続・回数、ピーク・変動性・傾き・前後の差・変化量・集中度） | 時別（変数を選ぶ） | あり |
| 出来事-02 | ◆ | `rainShapeOf` | 雨の降り方（1 時間ごとの雨の並びから、時間の形 9 つのどれか 1 つと、集中・ピークなどの寄り方。12/23、言い方は RAIN_SHAPE_WORDS。表は docs/rain-shape.md） | 雨・雪 | あり |
| 出来事-03 | ◆ | `skyFlowOf` | 一日の中の天気の移り変わり（1 時間ごとの天気の記録から、同じ空が 3 時間以上続いた塊と、一日の形 7 つのどれか 1 つ。12/26、毎日の記事の材料のため。雨の時刻と量は rainShapeOf が言う） | 天気・空 | なし |
| 出来事-04 | ◆ | `seasonFirstOf` | 季節の始まり（冬日・夏日など 7 つの線の、今季・今年はじめて、はじめて 3 日続いた、何日ぶり、1978 年からの中の早い・遅い。12/26、毎日の記事の材料のため） | 気温 | あり |
| 出来事-05 | ○ | 今日の雨 | 今日の雨の出来事（降った時間・量） | 雨・雪 | — |
| 出来事-06 | ○ | このあと | 今日の残りの時間で知っておくこと（雨の降り始め・晴れ間） | 時別（変数を選ぶ） | — |
| 出来事-07 | ◆ | `northDryOf` | 晴れが 2 日以上続いた中で昼の風が北寄りに変わったかと、昼の露点の前の日との差（12/27、記事から出た仮説 K-04 を確かめて型に。毎日の記事の材料のため） | 日照・日射・風・湿度・気圧ほか | なし |
| 出来事-08 | ◆ | `edgeTimeOf` | 日の最高・最低が、予報の時間帯（最高 9〜18 時・最低 0〜9 時）の外で出たか（12/28、同上） | 気温 | あり |
| 出来事-10 | ◆ | `dryDayOf` | 空気がよく乾いた日：最小湿度と実効湿度が、どちらも高知市の乾燥注意報の基準（40%・60%）まで下がった日。注意報が出たとは言わない（札「体感が変わったわけ」の一言に添える） | 風・湿度・気圧ほか | あり |
| 出来事-11 | ◆ | `cozySunOf` | 風をよけられる日なたならポカポカする昼過ぎ：風だけを式の下限に替えた日なたの体感温度（UTCI）が 25 以上で、開けた日なたでは 25 未満、日照が半分以上（札「体感の一日の流れ」に添える） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 順位-01 | ● | `standing.rank@3` | 範囲の中の順位 | 気温・日照・日射 | あり |
| 順位-02 | ● | `agg.extreme@2` | いちばん低い・高い値 | 気温 | あり |
| 順位-03 | ◆ | `sameSeasonOf` | 1978 年からの前後 7 日（年ごとの同じ月日の前後）の中の順位と、もっと高い・低い（雨は多い）日のあった年の数、上位の日付（12/26、毎日の記事の材料のため。最近 5 年の幅は usualOf） | 気温・雨・雪 | あり |
| 順位-04 | ◆ | `monthTopOf` | 寒暖差・最大風速・最大瞬間風速の、月の初めからこの日までの中の順位と、上位の日付（12/28、同上。最高・最低・日照は standing.rank） | 気温・風・湿度・気圧ほか | なし |
| 数え-01 | ● | `agg.count@2` | 線を満たす日の数 | 雨・雪・気温・日照・日射 | あり |
| 数え-02 | ◆ | `shareOf` | 日数の割合（数えの答えから。分母は確かめられた日と期間全体の 2 つ、言い方は SHARE_WORDS） | 雨・雪 | なし |
| 数え-03 | ◆ | `tallyKinds` | 日の天気の種類ごとの日数（概況の初めの言葉で 晴れ・くもり・雨・雪。いちばん多かった天気の言い方は MOST_KIND_WORDS） | 天気・空 | なし |
| 数え-04 | ◆ | `monthDaysOf` | 月の初めからの日数（雨の日・最低 5℃ 未満など 8 つの線）と日付、1978 年からの同じ月・同じ日数の中の順位（12/26、記事から出た型の候補。毎日の記事の材料のため） | 気温・雨・雪 | あり |
| 差-01 | ● | `temp.change@2` | 気温の変化（ちょうど win 時間の組ごと：いちばん大きな上がり・下がり、いつもより大きい上がり） | 気温 | あり |
| 差-02 | ● | `day.delta@1` | 前の日との差 | 気温 | あり |
| 差-03 | ◆ | `pairDiffOf` | 2 つの期間の差（同じ日をそろえて比べる） | 気温・雨・雪・日照・日射 | あり |
| 差-04 | ◆ | `nearAll` | 前後の日との比べ（X1、最高気温） | 気温 | あり |
| 差-05 | ◆ | `nightFallOf` | 夜の冷え方：17 時から 24 時まで（前の日とこの日を並べる）と、そのあと 9 時までの気温の下がり、17〜24 時の天気の記録の回数（12/28、記事から出た型の候補。毎日の記事の材料のため） | 気温 | あり |
| 差-06 | ◆ | `hourDiffOf` | 前の日の同じ時刻との差：気温と露点の 24 回の差、低い・高い回数と時刻の並び、いちばん大きい差（12/28、記事から出た型の候補。毎日の記事の材料のため） | 気温・風・湿度・気圧ほか | なし |
| 差-07 | ◆ | `hourStepOf` | 気温か露点が 1 時間でいちばん大きく下がった・上がった時刻と、その前後の風向。高知の周りの地点に使う（12/28、記事から出た型の候補。毎日の記事の材料のため） | 気温・風・湿度・気圧ほか | なし |
| 差-08 | ◆ | `upperDiffOf` | 上空（高層の観測）の気温・湿度・露点の、12 時間前と前の日の同じ時刻との差（12/28、同上） | 気温・風・湿度・気圧ほか | なし |
| 差-09 | ◆ | `dewMoveOf` | 10 分ごとの露点（計算）の、1 時間でいちばん大きい下がり・上がりと時刻、前後の湿度・気温・風向、一日の低い・高い時刻（12/28、同上） | 風・湿度・気圧ほか | なし |
| 差-10 | ◆ | `threeHourlyOf` | 前の日 17 時の 3 時間ごとの予報と記録：同じ時刻の気温の差と、3 時間ごとの天気の言葉と毎正時の空（12/28、同上。当たり外れは言わない） | 気温・天気・空 | なし |
| 差-11 | ◆ | `feelReasonOf` | 昨日と今日の同じ時間帯の体感温度（UTCI、日なたと日かげ）の差と、それを日差し・風・気温・湿度の 4 つに分けた分、いちばん効いた物（決められない・予報が入るときは言わない）（12/28、今日のページの札「体感が変わったわけ」の一言） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 差-12 | ◆ | `exposuresOf` | 日なたと日かげの対比（昼過ぎ）：片方は昨日との差が小さいか、逆で、もう片方が動いた（札「体感が変わったわけ」のはじめの一言） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 差-13 | ◆ | `partsOf` | 朝と昼過ぎの対比：片方は昨日との差が小さいか、逆で、もう片方が動いた（札「体感が変わったわけ」のはじめの一言） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 差-14 | ◆ | `cancelOf` | 打ち消し：体感は昨日との差が小さいが、日差し・風・気温の 2 つが大きく逆に効いた（予報が入るときは言わない）（札「体感が変わったわけ」のはじめの一言） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 差-15 | ◆ | `againstOf` | 気温と体感が逆：平均気温の上がり下がりと、体感の向きが逆（予報が入るときは言わない）（札「体感が変わったわけ」のはじめの一言） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 差-16 | ◆ | `feelStepsOf` | 今日の時間帯と 1 つ前の時間帯（夜明け前は昨日の夜遅く）の体感温度（UTCI）の差と、それを 4 つに分けた分。一言は向きと大きさまで（札「体感が変わったわけ」の切り替え） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 差-17 | ◆ | `turnOf` | 体感の一日の流れの反転：前の日との体感温度（UTCI）の差を時間帯の順に読み、同じ向きの区間がちょうど 2 つで向きが逆（前の区間が全部観測のときだけ。札「体感の一日の流れ」） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 位置-01 | ● | `standing.stats@2` | 範囲の統計値 | 気温 | あり |
| 位置-02 | ◆ | `usualOf` | 最近 5 年のこの時季の値の幅（画面の言葉は USUAL_WORDS） | 気温 | あり |
| 位置-03 | ◆ | `normalStep` | 平年の 7 段 | 気温 | あり |
| 位置-04 | ◆ | `seasonTempClaimOf` | 季節の中の暖かさ（同じ平年の日を逆に引く） | 気温 | あり |
| 位置-05 | ◆ | `rainRangeOf` | 最近 5 年の前後 30 日（年ごとの同じ月日の前後）の、雨の日の割合と、雨の日の中での量の位置と順位（12/26、毎日の記事の材料のため） | 雨・雪 | なし |
| 位置-06 | ◆ | `seasonSpreadOf` | 最近 5 年のこの時季（同じ月日の前後 15 日）の中の、寒暖差・日照・露点の一日の平均の位置と順位、日照が 0 時間の日の割合（12/26、毎日の記事の材料のため） | 気温・日照・日射・風・湿度・気圧ほか | あり |
| 位置-07 | ○ | 雨と風のこの時季の幅 | 最近 5 年のこの時季の雨・風の幅（気温の usualOf と同じ作り方） | 雨・雪・風・湿度・気圧ほか | — |
| 類似-01 | ○ | 似た日 | 似た天気の日を過去から探す | 気温・雨・雪・天気・空 | — |
| 暦-01 | ◆ | `solsticeClaimOf` | 朝と夕方の折り返し（冬至のころ） | 暦・天文 | あり |
| 暦-02 | ◆ | `koyomiSeasonOf` | 暦の季節（二十四節気） | 暦・天文 | あり |
| 暦-03 | ◆ | `seasonOf` | 気象の季節（3 か月） | 暦・天文 | あり |
| 値-01 | ● | `hour.mean@4` | 時刻ごとの平均（何日分か） | 時別（変数を選ぶ） | あり |
| 値-02 | ● | `hour.median@4` | 時刻ごとの中央値（何日分か） | 時別（変数を選ぶ） | あり |
| 値-03 | ● | `radiation.midday@1` | 平均日射（10〜14時） | 日照・日射 | あり |
| 値-04 | ● | `agg.mean@1` | 期間の平均 | 気温 | あり |
| 値-05 | ● | `agg.sum@1` | 期間の合計 | 雨・雪・日照・日射 | あり |
| 値-06 | ○ | day.range | 日の寒暖差（最高と最低の日・時間帯・品質・出どころがそろう日だけ） | 気温 | — |

## 基本の型

型は、答える問いだけを決める。気温・雨などの対象は型の外に置き、「続き型-対象」とつないで書く（2026-12-26 渡辺さん。台帳は `shared/wpe/kinds.ts` の `BASIC_TYPES`）。最低限にとどめ、型を足すときは台帳に 1 行足すだけにする。

| 型 | 答える問い |
|---|---|
| 続き型 | 何日続いているか |
| 順位型 | 何番目か |
| 数え型 | 何日あるか（割合も） |
| 差型 | どれだけ違うか |
| 位置型 | どのあたりか |
| 値型 | いくつか（平均・合計・いちばんの値など） |

## 型-対象の一覧

対象は、項目・範囲・条件や向きを、この順につなぐ（台帳は `shared/wpe/typeIds.ts`）。型番は、どの計算を使うか。

- 日付・地点と、計算して初めて決まる向き（上がった・下がった）は入れない。「高い側」は、雨なら多い、日照なら長い、と読む。
- 「この時季」は最近5年の、年ごとの同じ月日の前後15日だけの呼び名。幅の違う物は「前後7日」「前後30日」と幅で呼ぶ（言葉の棚卸しをするまでの一旦の決め）。
- つないで書けても、確かめていない対象に計算を使ってよいわけではない。

| 型-対象 | 型番 | 機械が読む形 |
|---|---|---|
| 続き型-降水量-1mm以上でない | 続き-01 | `streak/day.rain/untilDay/not.rainDay` |
| 続き型-最高気温-前の日より下がる | 続き-02 | `streak/day.max/untilDay/down` |
| 続き型-最高気温-前の日より上がる | 続き-02 | `streak/day.max/untilDay/up` |
| 続き型-降水量-月の初めからこの日まで-1mm以上でない | 続き-04 | `streak/day.rain/monthToDay/not.rainDay` |
| 続き型-降水量（1時間ごと）-この日の10分ごと | 続き-05 | `streak/hour.rain/tenMinutes` |
| 続き型-日照時間（1時間ごと）-この日の10分ごと | 続き-06 | `streak/hour.sun/tenMinutes` |
| 続き型-風向（1時間ごと）-この日の10分ごと | 続き-07 | `streak/hour.direction/tenMinutes` |
| 続き型-気温（1時間ごと）-この日の10分ごと | 続き-08 | `streak/hour.temp/tenMinutes` |
| 順位型-最高気温-選んだ期間-高い側 | 順位-01 | `rank/day.max/period/high` |
| 順位型-最高気温-選んだ期間-低い側 | 順位-01 | `rank/day.max/period/low` |
| 順位型-最低気温-選んだ期間-高い側 | 順位-01 | `rank/day.min/period/high` |
| 順位型-最低気温-選んだ期間-低い側 | 順位-01 | `rank/day.min/period/low` |
| 順位型-平均気温-選んだ期間-高い側 | 順位-01 | `rank/day.temp/period/high` |
| 順位型-平均気温-選んだ期間-低い側 | 順位-01 | `rank/day.temp/period/low` |
| 順位型-日照時間-選んだ期間-高い側 | 順位-01 | `rank/day.sun/period/high` |
| 順位型-日照時間-選んだ期間-低い側 | 順位-01 | `rank/day.sun/period/low` |
| 順位型-最高気温-1978年からの前後7日-高い側 | 順位-03 | `rank/day.max/since1978d7/high` |
| 順位型-最高気温-1978年からの前後7日-低い側 | 順位-03 | `rank/day.max/since1978d7/low` |
| 順位型-最低気温-1978年からの前後7日-高い側 | 順位-03 | `rank/day.min/since1978d7/high` |
| 順位型-最低気温-1978年からの前後7日-低い側 | 順位-03 | `rank/day.min/since1978d7/low` |
| 順位型-降水量-1978年からの前後7日-1mm以上-高い側 | 順位-03 | `rank/day.rain/since1978d7/rainDay/high` |
| 順位型-降水量-1978年からの同じ月の同じ日数-1mm以上-高い側 | 数え-04 | `rank/day.rain/since1978month/rainDay/high` |
| 順位型-降水量-1978年からの同じ月の同じ日数-1mm以上-低い側 | 数え-04 | `rank/day.rain/since1978month/rainDay/low` |
| 順位型-寒暖差-月の初めからこの日まで-高い側 | 順位-04 | `rank/day.range/monthToDay/high` |
| 順位型-寒暖差-月の初めからこの日まで-低い側 | 順位-04 | `rank/day.range/monthToDay/low` |
| 順位型-最大風速-月の初めからこの日まで-高い側 | 順位-04 | `rank/day.windMax/monthToDay/high` |
| 順位型-最大風速-月の初めからこの日まで-低い側 | 順位-04 | `rank/day.windMax/monthToDay/low` |
| 順位型-最大瞬間風速-月の初めからこの日まで-高い側 | 順位-04 | `rank/day.gust/monthToDay/high` |
| 順位型-最大瞬間風速-月の初めからこの日まで-低い側 | 順位-04 | `rank/day.gust/monthToDay/low` |
| 順位型-降水量-最近5年の前後30日-1mm以上-高い側 | 位置-05 | `rank/day.rain/recent5d30/rainDay/high` |
| 順位型-寒暖差-最近5年のこの時季-高い側 | 位置-06 | `rank/day.range/recent5d15/high` |
| 順位型-寒暖差-最近5年のこの時季-低い側 | 位置-06 | `rank/day.range/recent5d15/low` |
| 順位型-日照時間-最近5年のこの時季-高い側 | 位置-06 | `rank/day.sun/recent5d15/high` |
| 順位型-日照時間-最近5年のこの時季-低い側 | 位置-06 | `rank/day.sun/recent5d15/low` |
| 順位型-露点の一日の平均-最近5年のこの時季-高い側 | 位置-06 | `rank/day.dew/recent5d15/high` |
| 順位型-露点の一日の平均-最近5年のこの時季-低い側 | 位置-06 | `rank/day.dew/recent5d15/low` |
| 数え型-降水量-選んだ期間-1mm以上 | 数え-01 | `count/day.rain/period/rainDay` |
| 数え型-降水量-選んだ期間-10mm以上 | 数え-01 | `count/day.rain/period/rain10Day` |
| 数え型-最高気温-選んだ期間-30℃以上 | 数え-01 | `count/day.max/period/midsummerDay` |
| 数え型-最高気温-選んだ期間-25℃以上 | 数え-01 | `count/day.max/period/summerDay` |
| 数え型-最低気温-選んだ期間-0℃未満 | 数え-01 | `count/day.min/period/winterDay` |
| 数え型-日照時間-選んだ期間-6時間以上 | 数え-01 | `count/day.sun/period/sunnyDay` |
| 数え型-降水量-選んだ期間-10mm以上-割合 | 数え-02 | `count/day.rain/period/rain10Day/share` |
| 数え型-降水量-月の初めからこの日まで-1mm以上 | 数え-04 | `count/day.rain/monthToDay/rainDay` |
| 数え型-最高気温-月の初めからこの日まで-25℃以上 | 数え-04 | `count/day.max/monthToDay/summerDay` |
| 数え型-最高気温-月の初めからこの日まで-30℃以上 | 数え-04 | `count/day.max/monthToDay/midsummerDay` |
| 数え型-最低気温-月の初めからこの日まで-0℃未満 | 数え-04 | `count/day.min/monthToDay/winterDay` |
| 数え型-天気概況（昼）-選んだ期間-種類ごと | 数え-03 | `count/day.weather/period/mostKind` |
| 数え型-降水量-最近5年の前後30日-1mm以上-割合 | 位置-05 | `count/day.rain/recent5d30/rainDay/share` |
| 数え型-日照時間-最近5年のこの時季-0時間-割合 | 位置-06 | `count/day.sun/recent5d15/zeroHours/share` |
| 差型-最高気温-前の日と | 差-02 | `diff/day.max/prevDay` |
| 差型-最低気温-前の日と | 差-02 | `diff/day.min/prevDay` |
| 差型-平均気温-前の日と | 差-02 | `diff/day.temp/prevDay` |
| 差型-露点温度（1時間ごと）-この日の10分ごと-いちばんの値-高い側 | 差-09 | `diff/hour.dew/tenMinutes/edge/high` |
| 差型-露点温度（1時間ごと）-この日の10分ごと-いちばんの値-低い側 | 差-09 | `diff/hour.dew/tenMinutes/edge/low` |
| 差型-気温（1時間ごと）-前の日17時の予報の同じ時刻と | 差-10 | `diff/hour.temp/forecast17` |
| 差型-気温（1時間ごと）-この日 | 差-01 | `diff/hour.temp/thisDay` |
| 差型-気温（1時間ごと）-17時から | 差-05 | `diff/hour.temp/from17` |
| 差型-気温（1時間ごと）-前の日の同じ時刻と | 差-06 | `diff/hour.temp/prevDayHours` |
| 差型-露点温度（1時間ごと）-前の日の同じ時刻と | 差-06 | `diff/hour.dew/prevDayHours` |
| 差型-体感温度（UTCI）（1時間ごと）-前の日の同じ時刻と | 差-11 | `diff/hour.utci/prevDayHours` |
| 差型-体感温度（UTCI）（1時間ごと）-前の日の同じ時刻と-日なたと日かげ | 差-12 | `diff/hour.utci/prevDayHours/exposures` |
| 差型-体感温度（UTCI）（1時間ごと）-前の日の同じ時刻と-朝と昼過ぎ | 差-13 | `diff/hour.utci/prevDayHours/parts` |
| 差型-体感温度（UTCI）（1時間ごと）-前の日の同じ時刻と-打ち消し | 差-14 | `diff/hour.utci/prevDayHours/cancel` |
| 差型-体感温度（UTCI）（1時間ごと）-前の日の同じ時刻と-気温と逆 | 差-15 | `diff/hour.utci/prevDayHours/against` |
| 差型-体感温度（UTCI）（1時間ごと）-前の日の同じ時刻と-一日の中で向きが変わる | 差-17 | `diff/hour.utci/prevDayHours/turn` |
| 差型-体感温度（UTCI）（1時間ごと）-1つ前の時間帯と | 差-16 | `diff/hour.utci/prevPart` |
| 差型-気温（1時間ごと）-この日-いちばんの値-高い側 | 差-07 | `diff/hour.temp/thisDay/edge/high` |
| 差型-気温（1時間ごと）-この日-いちばんの値-低い側 | 差-07 | `diff/hour.temp/thisDay/edge/low` |
| 差型-露点温度（1時間ごと）-この日-いちばんの値-高い側 | 差-07 | `diff/hour.dew/thisDay/edge/high` |
| 差型-露点温度（1時間ごと）-この日-いちばんの値-低い側 | 差-07 | `diff/hour.dew/thisDay/edge/low` |
| 差型-最高気温-比べる期間の同じ日と | 差-03 | `diff/day.max/pairedPeriod` |
| 差型-最低気温-比べる期間の同じ日と | 差-03 | `diff/day.min/pairedPeriod` |
| 差型-平均気温-比べる期間の同じ日と | 差-03 | `diff/day.temp/pairedPeriod` |
| 差型-降水量-比べる期間の同じ日と | 差-03 | `diff/day.rain/pairedPeriod` |
| 差型-日照時間-比べる期間の同じ日と | 差-03 | `diff/day.sun/pairedPeriod` |
| 差型-最高気温-1日前・7日前・1日後・7日後の日と | 差-04 | `diff/day.max/nearDays` |
| 位置型-最高気温-最近5年のこの時季 | 位置-02 | `place/day.max/recent5d15` |
| 位置型-最低気温-最近5年のこの時季 | 位置-02 | `place/day.min/recent5d15` |
| 位置型-最高気温-この日の平年 | 位置-03 | `place/day.max/normalDay` |
| 位置型-最低気温-この日の平年 | 位置-03 | `place/day.min/normalDay` |
| 位置型-平均気温-この日の平年 | 位置-03 | `place/day.temp/normalDay` |
| 位置型-降水量-最近5年の前後30日-1mm以上 | 位置-05 | `place/day.rain/recent5d30/rainDay` |
| 位置型-寒暖差-最近5年のこの時季 | 位置-06 | `place/day.range/recent5d15` |
| 位置型-日照時間-最近5年のこの時季 | 位置-06 | `place/day.sun/recent5d15` |
| 位置型-露点の一日の平均-最近5年のこの時季 | 位置-06 | `place/day.dew/recent5d15` |
| 値型-平均気温-選んだ期間-平均 | 値-04 | `value/day.temp/period/mean` |
| 値型-最高気温-選んだ期間-平均 | 値-04 | `value/day.max/period/mean` |
| 値型-最低気温-選んだ期間-平均 | 値-04 | `value/day.min/period/mean` |
| 値型-降水量-選んだ期間-合計 | 値-05 | `value/day.rain/period/sum` |
| 値型-日照時間-選んだ期間-合計 | 値-05 | `value/day.sun/period/sum` |
| 値型-最低気温-選んだ期間-いちばんの値-低い側 | 順位-02 | `value/day.min/period/edge/low` |
| 値型-最高気温-選んだ期間-いちばんの値-低い側 | 順位-02 | `value/day.max/period/edge/low` |
| 値型-最高気温-選んだ期間-いちばんの値-高い側 | 順位-02 | `value/day.max/period/edge/high` |
| 値型-最高気温-選んだ期間-統計値の組 | 位置-01 | `value/day.max/period/stats` |
| 値型-最低気温-選んだ期間-統計値の組 | 位置-01 | `value/day.min/period/stats` |
| 値型-平均気温-選んだ期間-統計値の組 | 位置-01 | `value/day.temp/period/stats` |
| 値型-1時間ごとの値-選んだ期間の同じ時刻-平均 | 値-01 | `value/hour.*/sameHours/mean` |
| 値型-1時間ごとの値-選んだ期間の同じ時刻-中央値 | 値-02 | `value/hour.*/sameHours/median` |
| 値型-全天日射量（1時間ごと）-この日の10〜14時-平均 | 値-03 | `value/hour.radiation/midday/mean` |

## 専用の計算

上の一覧に出てこない計算。対象を替えて使い回す形ではない物で、型に入れなくてよい（新しく作って、まだ一覧に載せていない物もここに並ぶ）。

| 型番 | 印 | 名前 | 何か |
|---|---|---|---|
| 出来事-01 | ● | `series.features@4` | 時系列の共通の特徴量（時間の格子の上で：出来事の幅・確かめた時間・連続・回数、ピーク・変動性・傾き・前後の差・変化量・集中度） |
| 位置-04 | ◆ | `seasonTempClaimOf` | 季節の中の暖かさ（同じ平年の日を逆に引く） |
| 続き-03 | ◆ | `flowStateOf` | 流れの状態（隣り合う日の上がり下がり 3 つから 続く・変わる・繰り返す・動き出す・横ばい・分からない。予報の日も含む。表は docs/day-flow.md） |
| 暦-01 | ◆ | `solsticeClaimOf` | 朝と夕方の折り返し（冬至のころ） |
| 暦-02 | ◆ | `koyomiSeasonOf` | 暦の季節（二十四節気） |
| 暦-03 | ◆ | `seasonOf` | 気象の季節（3 か月） |
| 出来事-02 | ◆ | `rainShapeOf` | 雨の降り方（1 時間ごとの雨の並びから、時間の形 9 つのどれか 1 つと、集中・ピークなどの寄り方。12/23、言い方は RAIN_SHAPE_WORDS。表は docs/rain-shape.md） |
| 出来事-03 | ◆ | `skyFlowOf` | 一日の中の天気の移り変わり（1 時間ごとの天気の記録から、同じ空が 3 時間以上続いた塊と、一日の形 7 つのどれか 1 つ。12/26、毎日の記事の材料のため。雨の時刻と量は rainShapeOf が言う） |
| 出来事-04 | ◆ | `seasonFirstOf` | 季節の始まり（冬日・夏日など 7 つの線の、今季・今年はじめて、はじめて 3 日続いた、何日ぶり、1978 年からの中の早い・遅い。12/26、毎日の記事の材料のため） |
| 出来事-07 | ◆ | `northDryOf` | 晴れが 2 日以上続いた中で昼の風が北寄りに変わったかと、昼の露点の前の日との差（12/27、記事から出た仮説 K-04 を確かめて型に。毎日の記事の材料のため） |
| 出来事-10 | ◆ | `dryDayOf` | 空気がよく乾いた日：最小湿度と実効湿度が、どちらも高知市の乾燥注意報の基準（40%・60%）まで下がった日。注意報が出たとは言わない（札「体感が変わったわけ」の一言に添える） |
| 出来事-11 | ◆ | `cozySunOf` | 風をよけられる日なたならポカポカする昼過ぎ：風だけを式の下限に替えた日なたの体感温度（UTCI）が 25 以上で、開けた日なたでは 25 未満、日照が半分以上（札「体感の一日の流れ」に添える） |
| 差-08 | ◆ | `upperDiffOf` | 上空（高層の観測）の気温・湿度・露点の、12 時間前と前の日の同じ時刻との差（12/28、同上） |
| 出来事-08 | ◆ | `edgeTimeOf` | 日の最高・最低が、予報の時間帯（最高 9〜18 時・最低 0〜9 時）の外で出たか（12/28、同上） |

## 型×要素

| 型 | 気温 | 雨・雪 | 日照・日射 | 風・湿度・気圧ほか | 天気・空 | 暦・天文 | 時別（変数を選ぶ） |
|---|---|---|---|---|---|---|---|
| 続き | ● `day.run@1`（画面なし）<br>◆ `flowStateOf`<br>◆ `seasonFirstOf`<br>◆ `stillOf`（画面なし） | ● `agg.streak@1`<br>◆ `rainShapeOf`<br>◆ `monthDryRunOf`（画面なし）<br>◆ `rainMarksOf`（画面なし）<br>◐ `longestRun` | ◆ `sunMarksOf`（画面なし）<br>◐ `longestRun` | ◆ `windRunsOf`（画面なし） | ◆ `skyFlowOf`（画面なし） | — | ● `series.features@4` |
| 傾向 | ◆ `flowStateOf`<br>◐ `trendOf`（画面なし）<br>◐ `aheadOf`（画面なし）<br>○ 傾向（A24） | — | — | — | — | — | ● `series.features@4` |
| 出来事 | ◆ `seasonFirstOf`<br>◆ `cozySunOf`<br>◆ `edgeTimeOf` | ◆ `rainShapeOf`<br>◐ `rainState`<br>○ 今日の雨 | ◆ `northDryOf`（画面なし）<br>◆ `cozySunOf` | ◆ `northDryOf`（画面なし）<br>◆ `dryDayOf`<br>◆ `cozySunOf`<br>◐ `rainState` | ◆ `skyFlowOf`（画面なし） | — | ● `series.features@4`<br>○ このあと |
| 順位・極値 | ● `standing.rank@3`<br>● `agg.extreme@2`<br>● `day.delta@1`<br>◆ `sameSeasonOf`<br>◆ `seasonSpreadOf`<br>◆ `seasonFirstOf`<br>◆ `monthDaysOf`<br>◆ `monthTopOf`（画面なし）<br>◐ `dayMonth`<br>◐ `standoutsOf` | ◆ `rainShapeOf`<br>◆ `sameSeasonOf`<br>◆ `rainRangeOf`（画面なし）<br>◆ `monthDaysOf`<br>◆ `monthDryRunOf`（画面なし） | ● `standing.rank@3`<br>◆ `seasonSpreadOf` | ◆ `seasonSpreadOf`<br>◆ `monthTopOf`（画面なし） | — | — | ● `series.features@4` |
| 数え・割合・最多 | ● `agg.count@2`<br>◆ `sameSeasonOf`<br>◆ `seasonSpreadOf`<br>◆ `monthDaysOf`<br>◐ `aheadState`<br>◐ `MonthReport`<br>◐ `FeelMonth`<br>◐ `WeekDetail` | ● `agg.count@2`<br>◆ `shareOf`（画面なし）<br>◆ `sameSeasonOf`<br>◆ `rainRangeOf`（画面なし）<br>◆ `monthDaysOf`<br>◆ `rainMarksOf`（画面なし）<br>◐ `WeekDetail` | ● `agg.count@2`<br>◆ `seasonSpreadOf`<br>◆ `sunMarksOf`（画面なし）<br>◐ `WeekDetail` | ◆ `seasonSpreadOf`<br>◐ `statsOf` | ◆ `tallyKinds`（画面なし） | — | — |
| 差 | ● `temp.change@2`<br>● `day.delta@1`<br>◆ `pairDiffOf`<br>◆ `nearAll`<br>◆ `nightFallOf`<br>◆ `hourDiffOf`（画面なし）<br>◆ `feelReasonOf`<br>◆ `exposuresOf`<br>◆ `partsOf`<br>◆ `cancelOf`<br>◆ `againstOf`<br>◆ `feelStepsOf`<br>◆ `turnOf`<br>◆ `hourStepOf`（画面なし）<br>◆ `upperDiffOf`（画面なし）<br>◆ `threeHourlyOf`（画面なし）<br>◐ `dayMonth`<br>◐ `standoutsOf`<br>◐ `summaryCells`<br>◐ `aheadState` | ◆ `pairDiffOf`<br>◐ `summaryCells` | ◆ `pairDiffOf`<br>◆ `northDryOf`（画面なし）<br>◆ `feelReasonOf`<br>◆ `exposuresOf`<br>◆ `partsOf`<br>◆ `cancelOf`<br>◆ `againstOf`<br>◆ `feelStepsOf`<br>◆ `turnOf`<br>◐ `summaryCells` | ◆ `northDryOf`（画面なし）<br>◆ `hourDiffOf`（画面なし）<br>◆ `feelReasonOf`<br>◆ `exposuresOf`<br>◆ `partsOf`<br>◆ `cancelOf`<br>◆ `againstOf`<br>◆ `feelStepsOf`<br>◆ `turnOf`<br>◆ `hourStepOf`（画面なし）<br>◆ `upperDiffOf`（画面なし）<br>◆ `dewMoveOf`（画面なし）<br>◐ `summaryCells` | ◆ `threeHourlyOf`（画面なし） | — | ● `series.features@4` |
| 位置（最近 5 年の幅・平年の段・季節） | ● `standing.stats@2`<br>◆ `usualOf`<br>◆ `normalStep`<br>◆ `seasonTempClaimOf`<br>◆ `seasonSpreadOf` | ◆ `rainRangeOf`（画面なし）<br>○ 雨と風のこの時季の幅 | ◆ `seasonSpreadOf` | ◆ `seasonSpreadOf`<br>○ 雨と風のこの時季の幅 | — | — | — |
| 類似 | ○ 似た日 | ○ 似た日 | — | — | ○ 似た日 | — | — |
| 暦・天文 | — | — | — | — | — | ◆ `solsticeClaimOf`<br>◆ `koyomiSeasonOf`<br>◆ `seasonOf`<br>◐ `seasonMonths`（画面なし） | — |
| 材料の値（平均・合計。ほかの型の土台） | ● `agg.mean@1`<br>○ day.range | ● `agg.sum@1` | ● `radiation.midday@1`<br>● `agg.sum@1` | — | — | — | ● `hour.mean@4`<br>● `hour.median@4` |

## WPE の外の場所

◐ は、寄せたらこの一覧から外す。場所（ファイルか export の名前）が消えたり移ったりすると、試験が落ちる。

| 番号 | 印 | 場所 | 何か | 型 | 寄せる先 | 寄せる先の番号 |
|---|---|---|---|---|---|---|
| 位置-02 | ◆ | `shared/usual.ts#usualOf` | 最近 5 年のこの時季の値の幅（画面の言葉は USUAL_WORDS） | 位置（最近 5 年の幅・平年の段・季節） | — | — |
| 位置-03 | ◆ | `shared/wpe/ops/standing.ts#normalStep` | 平年の 7 段 | 位置（最近 5 年の幅・平年の段・季節） | — | — |
| 位置-04 | ◆ | `shared/claims/seasonTemp.ts#seasonTempClaimOf` | 季節の中の暖かさ（同じ平年の日を逆に引く） | 位置（最近 5 年の幅・平年の段・季節） | — | — |
| 差-03 | ◆ | `shared/wpe/publicPeriod.ts#pairDiffOf` | 2 つの期間の差（同じ日をそろえて比べる） | 差 | — | — |
| 差-04 | ◆ | `shared/x1/near.ts#nearAll` | 前後の日との比べ（X1、最高気温） | 差 | — | — |
| 続き-03 | ◆ | `shared/claims/dayFlow.ts#flowStateOf` | 流れの状態（隣り合う日の上がり下がり 3 つから 続く・変わる・繰り返す・動き出す・横ばい・分からない。予報の日も含む。表は docs/day-flow.md） | 続き・傾向 | — | — |
| 暦-01 | ◆ | `shared/claims/solstice.ts#solsticeClaimOf` | 朝と夕方の折り返し（冬至のころ） | 暦・天文 | — | — |
| 暦-02 | ◆ | `shared/koyomiSeason.ts#koyomiSeasonOf` | 暦の季節（二十四節気） | 暦・天文 | — | — |
| 暦-03 | ◆ | `shared/seasonCalendar.ts#seasonOf` | 気象の季節（3 か月） | 暦・天文 | — | — |
| 数え-02 | ◆ | `shared/claims/share.ts#shareOf` | 日数の割合（数えの答えから。分母は確かめられた日と期間全体の 2 つ、言い方は SHARE_WORDS） | 数え・割合・最多 | — | — |
| 数え-03 | ◆ | `shared/dayKinds.ts#tallyKinds` | 日の天気の種類ごとの日数（概況の初めの言葉で 晴れ・くもり・雨・雪。いちばん多かった天気の言い方は MOST_KIND_WORDS） | 数え・割合・最多 | — | — |
| 出来事-02 | ◆ | `shared/claims/rainShape.ts#rainShapeOf` | 雨の降り方（1 時間ごとの雨の並びから、時間の形 9 つのどれか 1 つと、集中・ピークなどの寄り方。12/23、言い方は RAIN_SHAPE_WORDS。表は docs/rain-shape.md） | 出来事・続き・順位・極値 | — | — |
| 出来事-03 | ◆ | `shared/claims/skyFlow.ts#skyFlowOf` | 一日の中の天気の移り変わり（1 時間ごとの天気の記録から、同じ空が 3 時間以上続いた塊と、一日の形 7 つのどれか 1 つ。12/26、毎日の記事の材料のため。雨の時刻と量は rainShapeOf が言う） | 出来事・続き | — | — |
| 順位-03 | ◆ | `shared/claims/sameSeason.ts#sameSeasonOf` | 1978 年からの前後 7 日（年ごとの同じ月日の前後）の中の順位と、もっと高い・低い（雨は多い）日のあった年の数、上位の日付（12/26、毎日の記事の材料のため。最近 5 年の幅は usualOf） | 順位・極値・数え・割合・最多 | — | — |
| 位置-05 | ◆ | `shared/claims/rainRange.ts#rainRangeOf` | 最近 5 年の前後 30 日（年ごとの同じ月日の前後）の、雨の日の割合と、雨の日の中での量の位置と順位（12/26、毎日の記事の材料のため） | 位置（最近 5 年の幅・平年の段・季節）・数え・割合・最多・順位・極値 | — | — |
| 位置-06 | ◆ | `shared/claims/seasonSpread.ts#seasonSpreadOf` | 最近 5 年のこの時季（同じ月日の前後 15 日）の中の、寒暖差・日照・露点の一日の平均の位置と順位、日照が 0 時間の日の割合（12/26、毎日の記事の材料のため） | 位置（最近 5 年の幅・平年の段・季節）・数え・割合・最多・順位・極値 | — | — |
| 出来事-04 | ◆ | `shared/claims/seasonFirst.ts#seasonFirstOf` | 季節の始まり（冬日・夏日など 7 つの線の、今季・今年はじめて、はじめて 3 日続いた、何日ぶり、1978 年からの中の早い・遅い。12/26、毎日の記事の材料のため） | 出来事・続き・順位・極値 | — | — |
| 数え-04 | ◆ | `shared/claims/monthDays.ts#monthDaysOf` | 月の初めからの日数（雨の日・最低 5℃ 未満など 8 つの線）と日付、1978 年からの同じ月・同じ日数の中の順位（12/26、記事から出た型の候補。毎日の記事の材料のため） | 数え・割合・最多・順位・極値 | — | — |
| 続き-04 | ◆ | `shared/claims/monthDays.ts#monthDryRunOf` | 月の初めからこの日までの、1mm 以上の雨の無い日のいちばん長い続きと、1978 年からの同じ月・同じ日数の中の順位（12/27、記事から出た型の候補「雨の日のあいだ」。毎日の記事の材料のため） | 続き・順位・極値 | — | — |
| 出来事-07 | ◆ | `shared/claims/northDry.ts#northDryOf` | 晴れが 2 日以上続いた中で昼の風が北寄りに変わったかと、昼の露点の前の日との差（12/27、記事から出た仮説 K-04 を確かめて型に。毎日の記事の材料のため） | 出来事・差 | — | — |
| 差-05 | ◆ | `shared/claims/prevHours.ts#nightFallOf` | 夜の冷え方：17 時から 24 時まで（前の日とこの日を並べる）と、そのあと 9 時までの気温の下がり、17〜24 時の天気の記録の回数（12/28、記事から出た型の候補。毎日の記事の材料のため） | 差 | — | — |
| 差-06 | ◆ | `shared/claims/prevHours.ts#hourDiffOf` | 前の日の同じ時刻との差：気温と露点の 24 回の差、低い・高い回数と時刻の並び、いちばん大きい差（12/28、記事から出た型の候補。毎日の記事の材料のため） | 差 | — | — |
| 差-11 | ◆ | `shared/claims/feelReason.ts#feelReasonOf` | 昨日と今日の同じ時間帯の体感温度（UTCI、日なたと日かげ）の差と、それを日差し・風・気温・湿度の 4 つに分けた分、いちばん効いた物（決められない・予報が入るときは言わない）（12/28、今日のページの札「体感が変わったわけ」の一言） | 差 | — | — |
| 差-12 | ◆ | `shared/claims/feelReason.ts#exposuresOf` | 日なたと日かげの対比（昼過ぎ）：片方は昨日との差が小さいか、逆で、もう片方が動いた（札「体感が変わったわけ」のはじめの一言） | 差 | — | — |
| 差-13 | ◆ | `shared/claims/feelReason.ts#partsOf` | 朝と昼過ぎの対比：片方は昨日との差が小さいか、逆で、もう片方が動いた（札「体感が変わったわけ」のはじめの一言） | 差 | — | — |
| 差-14 | ◆ | `shared/claims/feelReason.ts#cancelOf` | 打ち消し：体感は昨日との差が小さいが、日差し・風・気温の 2 つが大きく逆に効いた（予報が入るときは言わない）（札「体感が変わったわけ」のはじめの一言） | 差 | — | — |
| 差-15 | ◆ | `shared/claims/feelReason.ts#againstOf` | 気温と体感が逆：平均気温の上がり下がりと、体感の向きが逆（予報が入るときは言わない）（札「体感が変わったわけ」のはじめの一言） | 差 | — | — |
| 差-16 | ◆ | `shared/claims/feelReason.ts#feelStepsOf` | 今日の時間帯と 1 つ前の時間帯（夜明け前は昨日の夜遅く）の体感温度（UTCI）の差と、それを 4 つに分けた分。一言は向きと大きさまで（札「体感が変わったわけ」の切り替え） | 差 | — | — |
| 差-17 | ◆ | `shared/claims/feelFlow.ts#turnOf` | 体感の一日の流れの反転：前の日との体感温度（UTCI）の差を時間帯の順に読み、同じ向きの区間がちょうど 2 つで向きが逆（前の区間が全部観測のときだけ。札「体感の一日の流れ」） | 差 | — | — |
| 出来事-10 | ◆ | `shared/claims/dryDay.ts#dryDayOf` | 空気がよく乾いた日：最小湿度と実効湿度が、どちらも高知市の乾燥注意報の基準（40%・60%）まで下がった日。注意報が出たとは言わない（札「体感が変わったわけ」の一言に添える） | 出来事 | — | — |
| 出来事-11 | ◆ | `shared/claims/cozySun.ts#cozySunOf` | 風をよけられる日なたならポカポカする昼過ぎ：風だけを式の下限に替えた日なたの体感温度（UTCI）が 25 以上で、開けた日なたでは 25 未満、日照が半分以上（札「体感の一日の流れ」に添える） | 出来事 | — | — |
| 差-07 | ◆ | `shared/claims/prevHours.ts#hourStepOf` | 気温か露点が 1 時間でいちばん大きく下がった・上がった時刻と、その前後の風向。高知の周りの地点に使う（12/28、記事から出た型の候補。毎日の記事の材料のため） | 差 | — | — |
| 差-08 | ◆ | `shared/claims/upperDiff.ts#upperDiffOf` | 上空（高層の観測）の気温・湿度・露点の、12 時間前と前の日の同じ時刻との差（12/28、同上） | 差 | — | — |
| 続き-05 | ◆ | `shared/claims/tenMinutes.ts#rainMarksOf` | 10 分ごとの雨の記録の続き・回数（0.5mm に届かない雨も数える）（12/28、記事から出た型の候補。毎日の記事の材料のため） | 続き・数え・割合・最多 | — | — |
| 続き-06 | ◆ | `shared/claims/tenMinutes.ts#sunMarksOf` | 10 分ごとの、日が差した時間の続きと、10 分に足りなかった所（12/28、同上） | 続き・数え・割合・最多 | — | — |
| 続き-07 | ◆ | `shared/claims/tenMinutes.ts#windRunsOf` | 10 分ごとの風向（北・東・南・西寄り）の、1 時間以上の続き（12/28、同上） | 続き | — | — |
| 差-09 | ◆ | `shared/claims/tenMoves.ts#dewMoveOf` | 10 分ごとの露点（計算）の、1 時間でいちばん大きい下がり・上がりと時刻、前後の湿度・気温・風向、一日の低い・高い時刻（12/28、同上） | 差 | — | — |
| 続き-08 | ◆ | `shared/claims/tenMoves.ts#stillOf` | 10 分ごとの気温が 0.5℃ の幅の中におさまった、いちばん長い続き（12/28、同上） | 続き | — | — |
| 順位-04 | ◆ | `shared/claims/monthTop.ts#monthTopOf` | 寒暖差・最大風速・最大瞬間風速の、月の初めからこの日までの中の順位と、上位の日付（12/28、同上。最高・最低・日照は standing.rank） | 順位・極値 | — | — |
| 差-10 | ◆ | `shared/claims/threeHourly.ts#threeHourlyOf` | 前の日 17 時の 3 時間ごとの予報と記録：同じ時刻の気温の差と、3 時間ごとの天気の言葉と毎正時の空（12/28、同上。当たり外れは言わない） | 差 | — | — |
| 出来事-08 | ◆ | `shared/claims/tenMinutes.ts#edgeTimeOf` | 日の最高・最低が、予報の時間帯（最高 9〜18 時・最低 0〜9 時）の外で出たか（12/28、同上） | 出来事 | — | — |
| — | ◐ | `shared/seasonHistory.ts#seasonMonths` | 季節の月（seasonOf と同じことをもう一度書いている：K9） | 暦・天文 | shared/seasonCalendar.ts#seasonOf | 暦-03 |
| — | ◐ | `shared/insights/month.ts#trendOf` | 最近の気温の傾向 | 傾向 | 未定（傾向の型 A24 を調べてから） | — |
| — | ◐ | `shared/insights/month.ts#aheadOf` | この先の気温の傾向 | 傾向 | 未定（傾向の型 A24 を調べてから） | — |
| — | ◐ | `shared/insights/month.ts#dayMonth` | この 1 か月の中の順位・前の日からの下がり幅の順位 | 順位・極値・差 | standing.rank@3・day.delta@1 | 順位-01・差-02 |
| — | ◐ | `src/monthReport.ts#standoutsOf` | 月の中で目立った日（前の日との差） | 差・順位・極値 | day.delta@1 | 差-02 |
| — | ◐ | `src/ui/chartDiff.ts#summaryCells` | 項目ごとの比べた日との差 | 差 | 未定 | — |
| — | ◐ | `shared/claims/ahead.ts#aheadState` | この先の日の向きの数え（高い日・低い日） | 数え・割合・最多・差 | 未定 | — |
| — | ◐ | `shared/claims/daySummary.ts#rainState` | 1 日のまとめの文（雨・風の出来事） | 出来事 | series.features@4 | 出来事-01 |
| — | ◐ | `src/monthStats.ts#statsOf` | 嵐の日の数え（月の概要、shared/storm.ts stormDays。冬日・夏日・晴れの日は 12/20 に agg.count@2 へ寄せた。予報の行は 12/21 から数えない） | 数え・割合・最多 | agg.count@2 | 数え-01 |
| — | ◐ | `src/ui/month/MonthReport.tsx#MonthReport` | 寒暖差 10℃ 以上の日の数え（月のレポート。日の寒暖差の変数 day.range が無い） | 数え・割合・最多 | 未定（day.range の定義：最高と最低の日・時間帯・品質・出どころがそろうことを先に） | — |
| — | ◐ | `src/ui/month/FeelMonth.tsx#FeelMonth` | 肌感の段ごとの日数と構成比（月の概要） | 数え・割合・最多 | 未定（割合の部品のあと） | — |
| — | ◐ | `src/ui/month/WeekDetail.tsx#WeekDetail` | 曜日をまとめた日数の割合と割合の差（月の曜日） | 数え・割合・最多 | 未定（割合の部品のあと。分母はまとめた日の数） | — |
| — | ◐ | `shared/longestRun.ts#longestRun` | いちばん長く続いた日（月のレポート。12/21 から日ごとの成立は agg.count@2 の答え） | 続き | 未定（期間の中の最長の問い。agg.streak・runBack は終わりの日からの続きで別の問い） | — |

## 画面につながっているか

アプリの入口と、サーバーで決める札の出口から import をたどって届くファイルのうち、演算の入口の名前（`OP_ENTRIES`）を import するか意味の id を書くファイル、正本の名前を import するファイル（3 つまで）。WPE の中（`shared/wpe/`）は数えない。

| 番号 | 印 | 演算・正本 | 使っている所 |
|---|---|---|---|
| 位置-01 | ● | `standing.stats@2` | `src/ui/TempStanding.tsx` |
| 順位-01 | ● | `standing.rank@3` | `shared/claims/monthDays.ts`<br>`shared/claims/recentRank.ts`<br>`shared/claims/sameSeason.ts`<br>ほか 1 |
| 値-01 | ● | `hour.mean@4` | `src/hourAverage.ts` |
| 値-02 | ● | `hour.median@4` | `src/hourAverage.ts` |
| 出来事-01 | ● | `series.features@4` | `src/ui/rainCool.ts` |
| 差-01 | ● | `temp.change@2` | `src/ui/rainCool.ts`<br>`src/ui/tempFall.ts` |
| 値-03 | ● | `radiation.midday@1` | `src/metrics.ts` |
| 値-04 | ● | `agg.mean@1` | `src/monthStats.ts`<br>`src/monthWeek.ts` |
| 値-05 | ● | `agg.sum@1` | `shared/claims/monthRain.ts`<br>`shared/claims/period.ts`<br>`shared/claims/periodRain.ts`<br>ほか 3 |
| 数え-01 | ● | `agg.count@2` | `shared/claims/monthRain.ts`<br>`shared/words/monthRainDays.ts`<br>`src/monthStats.ts`<br>ほか 1 |
| 続き-01 | ● | `agg.streak@1` | `shared/claims/rainDry.ts`<br>`shared/words/rainDry.ts` |
| 順位-02 | ● | `agg.extreme@2` | `shared/claims/lastYearMax.ts`<br>`shared/claims/periodLow.ts` |
| 差-02 | ● | `day.delta@1` | `src/ui/changeRows.ts` |
| 続き-02 | ● | `day.run@1` | 画面なし |
| 位置-02 | ◆ | `usualOf` | `shared/claims/usualTemp.ts`<br>`src/ui/StandRulers.tsx`<br>`src/ui/TempStanding.tsx` |
| 位置-03 | ◆ | `normalStep` | `shared/claims/seasonTemp.ts` |
| 位置-04 | ◆ | `seasonTempClaimOf` | `shared/claims/cardStates.ts`<br>`src/ui/todayAnswer/seasonCard.tsx` |
| 差-03 | ◆ | `pairDiffOf` | `shared/claims/monthRain.ts`<br>`shared/claims/periodRain.ts`<br>`src/monthStats.ts`<br>ほか 1 |
| 差-04 | ◆ | `nearAll` | `shared/insights/day.ts`<br>`src/ui/nearBars/NearBars.tsx` |
| 続き-03 | ◆ | `flowStateOf` | `shared/claims/maxRunCard.ts` |
| 暦-01 | ◆ | `solsticeClaimOf` | `shared/claims/cardStates.ts`<br>`src/ui/todayAnswer/NearWords.tsx` |
| 暦-02 | ◆ | `koyomiSeasonOf` | `src/koyomi/KoyomiRing.tsx`<br>`src/koyomi/KoyomiSheet.tsx`<br>`src/koyomi/koyomiNow.ts` |
| 暦-03 | ◆ | `seasonOf` | `shared/claims/moveUsual.ts`<br>`shared/claims/popMeans.ts`<br>`shared/claims/seasonTemp.ts`<br>ほか 6 |
| 数え-02 | ◆ | `shareOf` | 画面なし |
| 数え-03 | ◆ | `tallyKinds` | 画面なし |
| 出来事-02 | ◆ | `rainShapeOf` | `shared/claims/rainShapeCard.ts` |
| 出来事-03 | ◆ | `skyFlowOf` | 画面なし |
| 順位-03 | ◆ | `sameSeasonOf` | `shared/claims/sinceRankCard.ts` |
| 位置-05 | ◆ | `rainRangeOf` | 画面なし |
| 位置-06 | ◆ | `seasonSpreadOf` | `shared/claims/spreadCard.ts` |
| 出来事-04 | ◆ | `seasonFirstOf` | `shared/claims/seasonFirstCard.ts` |
| 数え-04 | ◆ | `monthDaysOf` | `shared/claims/monthRainRankCard.ts` |
| 続き-04 | ◆ | `monthDryRunOf` | 画面なし |
| 出来事-07 | ◆ | `northDryOf` | 画面なし |
| 差-05 | ◆ | `nightFallOf` | `shared/claims/nightFallCard.ts` |
| 差-06 | ◆ | `hourDiffOf` | 画面なし |
| 差-11 | ◆ | `feelReasonOf` | `worker/src/answers/feelCompare.ts` |
| 差-12 | ◆ | `exposuresOf` | `worker/src/answers/feelCompare.ts` |
| 差-13 | ◆ | `partsOf` | `worker/src/answers/feelCompare.ts` |
| 差-14 | ◆ | `cancelOf` | `worker/src/answers/feelCompare.ts` |
| 差-15 | ◆ | `againstOf` | `worker/src/answers/feelCompare.ts` |
| 差-16 | ◆ | `feelStepsOf` | `worker/src/answers/feelCompare.ts` |
| 差-17 | ◆ | `turnOf` | `worker/src/answers/feelCompare.ts` |
| 出来事-10 | ◆ | `dryDayOf` | `src/ui/today/DryLine.tsx` |
| 出来事-11 | ◆ | `cozySunOf` | `worker/src/answers/feelCompare.ts` |
| 差-07 | ◆ | `hourStepOf` | 画面なし |
| 差-08 | ◆ | `upperDiffOf` | 画面なし |
| 続き-05 | ◆ | `rainMarksOf` | 画面なし |
| 続き-06 | ◆ | `sunMarksOf` | 画面なし |
| 続き-07 | ◆ | `windRunsOf` | 画面なし |
| 差-09 | ◆ | `dewMoveOf` | 画面なし |
| 続き-08 | ◆ | `stillOf` | 画面なし |
| 順位-04 | ◆ | `monthTopOf` | 画面なし |
| 差-10 | ◆ | `threeHourlyOf` | 画面なし |
| 出来事-08 | ◆ | `edgeTimeOf` | `shared/claims/edgeTimeCard.ts` |

## まだ作っていない型

使い道（どの札・画面が要るか）と決めた日のあるものだけ（`shared/wpe/kinds.ts` の PLANNED）。作ったら、ここから外す（同じ名前の演算や場所ができると試験が落ちる）。作る順は工程表で持つ。

| 番号 | 印 | 名前 | 何か | 型／要素 | 使い道 | 決めた日 |
|---|---|---|---|---|---|---|
| 出来事-05 | ○ | 今日の雨 | 今日の雨の出来事（降った時間・量） | 出来事／雨・雪 | 今日の札「今日の目立つこと」の出来事 | 12/22 今日の札の決まり（渡辺さん「おすすめで」）：あとで作る |
| 出来事-06 | ○ | このあと | 今日の残りの時間で知っておくこと（雨の降り始め・晴れ間） | 出来事／時別（変数を選ぶ） | 今日の札「このあと」 | 12/22 渡辺さん「おすすめで」：最初の版に入れず、あとで作る |
| 位置-07 | ○ | 雨と風のこの時季の幅 | 最近 5 年のこの時季の雨・風の幅（気温の usualOf と同じ作り方） | 位置（最近 5 年の幅・平年の段・季節）／雨・雪・風・湿度・気圧ほか | 何もない日の一言に雨と風を入れる | 12/22 渡辺さん「おすすめで」：今は気温だけ。最近 5 年の日ごとの記録を取り込んでから（雨は 12/26 に記事の材料として rainRangeOf を作った。残りは札の言葉と、計器の高さがそろう 2028-03 からの風） |
| 値-06 | ○ | day.range | 日の寒暖差（最高と最低の日・時間帯・品質・出どころがそろう日だけ） | 材料の値（平均・合計。ほかの型の土台）／気温 | 月のレポートの寒暖差 10℃ 以上の数え（◐ MonthReport を寄せる先） | 12/21 外部レビュー CNT-R を照らして寄せる先に決めた（day.range の定義が先） |
| 傾向-01 | ○ | 傾向（A24） | 最近とこの先の気温の傾向 | 傾向／気温 | ◐ trendOf・aheadOf を寄せる先（月の概要の傾向の文） | 12/18 渡辺さん：外部レビュー v2 の足りない 4 つは型の表の最初の材料 |
| 類似-01 | ○ | 似た日 | 似た天気の日を過去から探す | 類似／気温・雨・雪・天気・空 | ウィジェット構想 1「天気の記憶」 | 12/18 渡辺さん：ウィジェットは後で作る。要る型は型の表の材料にする |
