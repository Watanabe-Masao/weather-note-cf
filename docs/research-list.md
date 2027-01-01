# 見る日の一覧：研究の行き先と、作った物の棚卸し

前半は、`research/` の各 README の「行き先」の表から、道具が作った物です。ここは手で直さず、README を直して `npm run ledgers` を回します。後半は「作った物の棚卸し」です。書き方は [research/README.md](../research/README.md) にあります。

フォルダ 44個、問い 70個（使った 42・やめた 14・待つ 14）。

## 次に見る日のある物（近い順）

| 次に見る日 | 研究 | 問い | その日に決めること |
|---|---|---|---|
| 2027-01-09 | [forecast-source](../research/forecast-source/README.md) | 予報が外れやすい型はあるか（FS-05・06・08・09） | 「様子を見る」の型と、古くなった注の値を見直す |
| 2027-01-10 | [forecast-move](../research/forecast-move/README.md) | 予報がこの先動きそうかを、手がかりから言えるか（FM-01） | 採用の基準を決める |
| 2027-01-15 | [recent-weights](../research/recent-weights/README.md) | 「ここ5年」の重みを何にするか | 毎年の確かめ：2年続けて3%以上悪ければ見直す |
| 2027-01-17 | [comfort-model](../research/comfort-model/README.md) | 日なたの体感は、実際の答えと合うか | 件数を数え直し、検証を始められるか |
| 2027-01-17 | [x1-remaining](../research/x1-remaining/README.md) | 観測は、何分後に届くと見てよいか | 本番の記録を数えて、待つ時間を決める（SQL は渡辺さんに頼む） |
| 2027-01-25 | [warning-typhoon-history](../research/warning-typhoon-history/README.md) | 保存した警報に抜けが無いか、別の記録で照らせるか | 12月分に差が無いか。PDF がまだなら1週間あと。警報の出た月で合わなければ、読み方を直すか、やめるか |
| 2027-01-31 | [sky](../research/sky/README.md) | 描いた空は、実際の空の写真と合うか | 写真が足りるか。照合するか、やめるか |
| 2027-02-28 | [windshield-frost](../research/windshield-frost/README.md) | フロントガラスが凍る朝を、前の晩に言えるか | 記録が何日増えたか。車内を温めない形の計算が、新しい朝でも合うか。続けるか、やめるか |
| 2027-03-01 | [one-degree](../research/one-degree/README.md) | 1℃ の重さを、場面ごと・季節ごとに変えるか。予報の動きは 2℃ からはっきり言うか | 3か月分で 2℃ の線を数え、場面ごとの重さを入れるか |
| 2027-03-01 | [wpe-phase3](../research/wpe-phase3/README.md) | 風向の変化の、一時的な振れを外す型（S-D）を確かめるか | 今の型で足りない日があったか。無ければやめる |
| 2027-03-31 | [visibility](../research/visibility/README.md) | 視程から空気の濁りを出して、月の見え方に使うか | 春の霞んだ日に見比べられたか。無ければやめる |
| 2027-06-14 | [model-character](../research/model-character/README.md) | 4つの計算は、昼夜の差・雲と日ざしと気温のつながり・割れる前・同じ向きの外れに、決まった傾向を持つか | 2027-01〜05 の日で、線を越えた物が同じ向きかを、同じ台本と線で1回だけ数えるか（2026-12 は先に見たので入れない。1〜5月も週1の頁で1日ずつは見るので「見ていない日」とは呼ばず、数え方と線を動かさないことで守る） |
| 2027-06-25 | [ensemble-miss](../research/ensemble-miss/README.md) | アンサンブルの割れを足すと、最高気温・3日前の外れをよりよく見積もれるか（段2・段3） | 決まりを固め、段3へ進むかを渡辺さんに聞く |
| 2027-06-25 | [ensemble-spread](../research/ensemble-spread/README.md) | アンサンブルが割れた日ほど、予報が動くか | 段2の結果と一緒に、続けるかやめるか |
| 2027-11-15 | [black-globe-estimate](../research/black-globe-estimate/README.md) | 黒球温度を推定できるか | 9項目を1回だけ判定する |
| 2027-12-27 | [article-hypotheses](../research/article-hypotheses/README.md) | K-01 南風の予報が西風のまま早く雨になると、最高が低く外れるか | 1年で何日増えたか。確かめられる数に届く見込みが無ければやめる |
| 2027-12-31 | [wpe-phase3](../research/wpe-phase3/README.md) | 気温の急な下がり・上がり、風向の変化を型にできるか | 使っていない2027年の値で、3つの型を1回だけ答え合わせする |
| 2028-03-01 | [season-range](../research/season-range/README.md) | 風の幅を作れるか | 5年そろったか。作るか |

## 全部

| 研究 | 問い | 今の答え | 行き先 |
|---|---|---|---|
| [air-usual](../research/air-usual/README.md) | PM2.5・黄砂の「多い」を、何と比べて言うか | 同じ季節の過去の年と比べる | 使った：`shared/airUsual.ts`・`src/airVerdict.ts` |
| [article-hypotheses](../research/article-hypotheses/README.md) | K-04 晴れの続きに昼の風が北寄りへ変わると、露点が3℃以上下がるか | 2016〜2021年で確かめ、合格 | 使った：`shared/claims/northDry.ts` |
| [article-hypotheses](../research/article-hypotheses/README.md) | K-03 雨のあと間をあけて北寄りの風に変わるか／K-05 晴れて風の弱い夜は予報より低いか | 成り立たなかった | やめた：成り立たなかった。記事で「よくあること」と書かない |
| [article-hypotheses](../research/article-hypotheses/README.md) | K-02 降水確率50%以上でモデルも昼の雨を見込む日は、最高が低く外れるか | 線に届かない（差が10ポイントに足りない） | やめた：先に決めた線に届かなかった。手がかりとしてだけ残す |
| [article-hypotheses](../research/article-hypotheses/README.md) | K-01 南風の予報が西風のまま早く雨になると、最高が低く外れるか | まだ言えない（5年で11日） | 待つ：当てはまる日が増えるのを待つ。合えば記事で使う型の候補にし、合わなければやめる |
| [article-hypotheses](../research/article-hypotheses/README.md) | 西北西の風で乾く日：晴れた日に昼の風が西北西へ変わると、露点が3℃以上下がりやすいか | まだ言えない（2016〜2021年で6日。先に決めた30日に届かない） | やめた：当てはまる日が少なく、2006〜2015年を足しても、これから待っても、30日に届く見込みが近くに無い。記事で「よくあること」と書かない |
| [black-globe](../research/black-globe/README.md) | 高知の黒球温度は取れるか。日なたの体感の確かめに使えるか | 4〜10月だけ取れる（黒球で測った値は2020年から）。冬の値は無い | 使った：`research/black-globe-estimate/analyze.ts` |
| [black-globe](../research/black-globe/README.md) | 黒球の置き場所と測り方を、気象台に問い合わせるか。夏の値を取り続けるか | 文案はあるが送っていない | やめた：待っていた研究の表が終わり、再開の合図が来ない。暑さの記事か画面で要るときに再開する（12/27 渡辺さん） |
| [black-globe-estimate](../research/black-globe-estimate/README.md) | 測る高さの違う昔の風と今の風を、そろえて使えるか | 旧観測地点の 15.5m 相当へ、統計で換算する | 使った：`shared/availability.ts` |
| [black-globe-estimate](../research/black-globe-estimate/README.md) | 照り返しを太陽の高さで変える式（R3）の方が良いか | 2026年の比べで満たさなかった | やめた：採用の条件を満たさなかった。C0 を使い続ける |
| [black-globe-estimate](../research/black-globe-estimate/README.md) | 黒球温度を推定できるか | 高知の4〜10月は、先に決めた9項目を満たした（C0）。使っていない年ではまだ。固定した物は `まとめ.md` 7章 | 待つ：2027年4〜10月の値を待つ。合えば C0 を続け、合わなければ原因を分けられる観測から見直す |
| [black-globe-estimate](../research/black-globe-estimate/README.md) | 高知のほかの地点でも合うか（PR #734） | 決まりの文書まで。値は取っていない | やめた：今は使い道が無い。PR は閉じ、ブランチ `research/black-globe-sites` を残した。暑さの記事か画面で要るときに再開する（12/27 渡辺さん） |
| [brightness](../research/brightness/README.md) | 日照から明るさをどう出すか | 日照時間と太陽の高さから出す | 使った：`shared/brightness.ts`・`src/core/estimate/sun/formula.ts` |
| [comfort-model](../research/comfort-model/README.md) | 体感のモデルをどう作るか | 数学的正本と合成データで確かめた | 使った：`src/beta` |
| [comfort-model](../research/comfort-model/README.md) | 日なたの体感は、実際の答えと合うか | 件数が足りない | 待つ：記録がたまるのを待つ。足りれば境目を直し、合わなければ日なたの足し分を見直す |
| [data](../research/data/README.md) | 同意した人の記録を、安全に取り出して分析できるか | できる（ふだんはアプリの中で分析する） | 使った：`src/research/analysis.ts` |
| [ensemble-miss](../research/ensemble-miss/README.md) | アンサンブルの割れを足すと、最高気温・3日前の外れをよりよく見積もれるか（段2・段3） | まだ（段2は 2027-01-04 から） | 待つ：段2で決まりを作り終えるのを待つ。良くなれば段3で確かめて画面の候補にし、届かなければ画面には出さない（貯めるのは続ける） |
| [ensemble-spread](../research/ensemble-spread/README.md) | アンサンブルが割れた日ほど、予報が外れるか（段1） | 見込みあり（秋〜冬の92日、探索。確かめた証拠ではない） | 使った：`research/ensemble-miss/kimekata.md` |
| [ensemble-spread](../research/ensemble-spread/README.md) | アンサンブルが割れた日ほど、予報が動くか | 決められない（92日では弱い関係を見つけられない） | 待つ：見るだけ。段2（`research/ensemble-miss`）で参考として数える |
| [flood-forecast](../research/flood-forecast/README.md) | 仁淀川・物部川の洪水予報は、どの形で配信されるか | 形は他県の実物で確かめた。高知の実物はまだ見ていない | 使った：`worker/src/warningArchive.ts` |
| [flow-trend](../research/flow-trend/README.md) | 「傾向」を、何日・何度で言うか | 仮置きの線。根拠は足りず、「傾向」とは言わず事実の数で言う（12/24 渡辺さん。`research/trend-line`） | 使った：`shared/claims/dayFlow.ts`・`shared/claims/grounds.ts` |
| [forecast-move](../research/forecast-move/README.md) | 予報がこの先動きそうかを、手がかりから言えるか（FM-01） | 画面に出さずに記録している | 待つ：影の記録がたまるのを待つ。基準に届けば画面の候補にし、届かなければ出さない |
| [forecast-move](../research/forecast-move/README.md) | ふだん予報はどのくらい動くか（FM-02） | 動いた大きさで並べる | 使った：`shared/claims/moveUsual.ts` |
| [forecast-source](../research/forecast-source/README.md) | 予報の出どころを何にするか（FS-01・02） | 気象庁を正、Open-Meteo を補完 | 使った：`docs/forecast-history.md` |
| [forecast-source](../research/forecast-source/README.md) | 予報の誤差の範囲・当たり具合をどう出すか（FS-03・04） | 求め方と線を決めた | 使った：`docs/forecast-history.md` |
| [forecast-source](../research/forecast-source/README.md) | 予報が外れやすい型はあるか（FS-05・06・08・09） | 型を選び、影で記録している | 使った：`shared/forecastTypes.ts` |
| [forecast-source](../research/forecast-source/README.md) | N% の予報で実際に降ったのは何割か（FS-08 の「降水確率の読み方」） | 高知の週間予報の 30% で 14〜22%。季節と何日前かで変わる | 使った：`shared/claims/popMeans.ts` |
| [forecast-source](../research/forecast-source/README.md) | 同じ降水確率でも、そこへ至る経路で降る割合が違うか（FS-07） | 11/25 に閉じた | やめた：渡辺さんの判断で閉じた（わけは FS-07 の結論） |
| [forecast-source](../research/forecast-source/README.md) | 雨が外れた日の気温の外れ方・雨の日のずれ（FS-10・11） | 空振りの日に気温が外れやすいとは言えない。ずれを前もって見分ける特徴も無かった | やめた：先に決めた線に届かなかった。切り口は広げない（11/25 の判断） |
| [keep-candidates](../research/keep-candidates/README.md) | 後から取れない気象庁のデータのうち、何を貯めるか | 候補を選び、保存を始めた | 使った：`worker/src/longRangeArchive.ts`・`worker/src/warningArchive.ts`・`docs/data-map.md` |
| [last-year-max](../research/last-year-max/README.md) | 「去年のこの時期」を何日の幅で比べるか | 前後15日 | 使った：`shared/claims/lastYearMax.ts` |
| [model-character](../research/model-character/README.md) | 4つの計算は、昼夜の差・雲と日ざしと気温のつながり・割れる前・同じ向きの外れに、決まった傾向を持つか | 昼夜の差は3つが小さめ、日ざしへの動きはヨーロッパとアメリカが小さめ、4つとも高すぎるのは雨の日に多い。割れる前は線に届かない | 待つ：研究用のページで週1で例を追う。次の冬〜夏も同じ向きなら傾向として残し、変われば外す。アプリの画面には使わない |
| [moon-appearance](../research/moon-appearance/README.md) | 月の色・傾き・大きさと、端末の傾きをどう計算するか | 式と根拠を決めた | 使った：`shared/moonLook.ts`・`shared/skyLook.ts`・`shared/moon.ts` |
| [one-degree](../research/one-degree/README.md) | 予報と観測を、同じ量として比べてよいか | 丸めだけで向きが食い違う。観測は丸めない | 使った：`shared/claims/flowInput.ts`・`shared/claims/grounds.ts` |
| [one-degree](../research/one-degree/README.md) | 1℃ の重さを、場面ごと・季節ごとに変えるか。予報の動きは 2℃ からはっきり言うか | 勧めはあるが決めていない | 待つ：2026年12月からの予報がたまるのを待つ。合えば札の言い方の線にし、合わなければ今の線のままにする |
| [recent-weights](../research/recent-weights/README.md) | 「ここ5年」の重みを何にするか | 4・4・3・2・2 | 使った：`shared/recent.ts`・`docs/data-selection.md` |
| [road-b](../research/road-b/README.md) | 1978年からの記録を、季節の物差しに使えるか | 区切りを原本で確かめて使う（`research/station-history`） | 使った：`shared/availability.ts` |
| [sea-night](../research/sea-night/README.md) | 夜の間ずっと海からの風の夜は、海面水温が高いほど冷え込みが弱いか | 決められない（10年で12日、10〜3月は0日） | やめた：高知の夜は陸からの風がほとんどで、日数が増える見込みが無い |
| [sea-night](../research/sea-night/README.md) | 昼に海からの風が入った日の次の夜は、海面水温が高いほど、とくに冷え込みが弱いか | 「とくに」とは言えない。風に関わらず、海が1℃高い時は夜の最低気温が0.5〜0.8℃高いが、海が暖めたとは言えない | 使った：`docs/lookback.md`（2-2章。海面水温を冷え込みのわけにしない。12/28 渡辺さんの札「足す」） |
| [season-range](../research/season-range/README.md) | 寒暖差・日照・湿り・雨の幅をどう作るか | 最近5年の前後15日。雨は別に作る | 使った：`shared/seasonSpread.ts`・`shared/rainRange.ts` |
| [season-range](../research/season-range/README.md) | 風の幅を作れるか | まだ。風速計が 2023-03 に移り、5年分がそろわない | 待つ：移ったあとの5年分を待つ。そろえば同じ作り方で足し、待つ間は風の「この時季」を言わない |
| [season-words](../research/season-words/README.md) | 「春のような暖かさ」などを、いつ言うか | 線を数えて決めた | 使った：`shared/claims/seasonTemp.ts` |
| [sky](../research/sky/README.md) | 空の色をどう描くか | 太陽の高さ・日照・雨から作る | 使った：`shared/sky.ts` |
| [sky](../research/sky/README.md) | 描いた空は、実際の空の写真と合うか | まだ | 待つ：写真との照合（#565）を待つ。合えばそのまま、合わなければ色を直す |
| [standing-normal](../research/standing-normal/README.md) | 「ふつう」を何で決めるか | 最近5年のこの時季の、実際の値の真ん中の半分 | 使った：`shared/usual.ts`・`shared/usualRange.ts` |
| [station-check](../research/station-check/README.md) | 地点の一覧は、気象庁の頁と合っているか | 合わない所を直した | 使った：`shared/stations.json` |
| [station-history](../research/station-history/README.md) | 高知の観測は、いつ・何が変わったか | 原本で確かめた | 使った：`shared/availability.ts` |
| [sun](../research/sun/README.md) | 日の出・日の入り・南中の計算は正しいか | 国立天文台の表と合う（95%点で約0.5分） | 使った：`shared/sunTimes.ts`・`src/data/sun.ts` |
| [trend-line](../research/trend-line/README.md) | 「傾向」は、何日で・何度なら言えるか | 言える線は見つからなかった。「傾向」と言わず、観測の数で言う（12/24 渡辺さん） | 使った：`shared/claims/grounds.ts` |
| [types](../research/types/README.md) | ひと月の天気を、似た日の集まりに分けて見せるか | 仕組みと見本は作った（#222） | やめた：製品には入れない。雨の日の数で足りる（11/16 の判断）。仕組みと見本は残す |
| [typhoon](../research/typhoon/README.md) | 台風が近づいた日を、どう決めるか（TY-01） | 気象庁の強風域の、ずれた円で決める | 使った：`shared/typhoon.ts` |
| [typhoon](../research/typhoon/README.md) | 過去の台風の発表は、どこで読めるか（TY-02） | 電文の形を読み、発表ごとの保存に使った | 使った：`shared/typhoonXml.ts` |
| [views](../research/views/README.md) | 予報士の見方は、高知の記録でも合うか（7つ） | 合った物・合わない物・届かない物に分かれた（上の表）。見方の蓄えの「確かめたか」の欄に書いた | 使った：`docs/lookback.md` |
| [visibility](../research/visibility/README.md) | 視程から空気の濁りを出して、月の見え方に使うか | 見本だけ。霞んだ日には差が出るが、澄んだ日は見分けられない | 待つ：春の霞んだ夜に、渡辺さんに実際の月と見比べてもらうのを待つ（12/27 渡辺さん）。合えば霞んだ日だけ月の色に使い、見比べる機会が無ければやめる |
| [warning-typhoon-history](../research/warning-typhoon-history/README.md) | 保存した警報に抜けが無いか、別の記録で照らせるか | 照らせる。11月は、変わりのあった発表（Ｒ０６）48行が、34市町村の1マスずつまで一致。定時の VPWW53 の抜けは、この方法では分からない | 使った：月に1回の点検 `research/warning-typhoon-history/wh03.mjs`。見る日が来たら前の月の分を照らし、日付を翌月へ進める |
| [warning-typhoon-history](../research/warning-typhoon-history/README.md) | 台風の発表も照らせるか | 発表1回ずつの別の記録は見つからなかった | やめた：台風は年に数個で、今の見張りで足りる |
| [warnings](../research/warnings/README.md) | 警報・注意報の履歴を、どう保存し読むか | 電文を発表ごとに保存する | 使った：`worker/src/warningArchive.ts` |
| [warnings-timeseries](../research/warnings-timeseries/README.md) | 警報の時系列と早期注意情報を保存できるか | できる | 使った：`worker/src/warningOutlook.ts` |
| [weather-map-radar](../research/weather-map-radar/README.md) | 雨雲レーダーを使ってよいか・どう取るか | 使ってよい。取り方を決めた | 使った：`shared/radar.ts` |
| [windshield-frost](../research/windshield-frost/README.md) | フロントガラスが凍る朝を、前の晩に言えるか | まだ言えない。12/30 に再開し、仮説6つを立てて2つを確かめた（`kasetsu-2026-12-30.md`、`frost7.py`）。12/27 の朝（凍った）は、第4版の標準の組では霜の条件を満たさず、内側の熱を止めるか、雲量を 0 に置くと満たした（1朝。どちらが効いたかは分けられない）。「凍った朝ほど街の外が冷えていた」は、後免との差では見えなかった。11/23（凍らなかった）と 11/29（凍った）が、どの形でも説明できない | 待つ：当日に書いた、凍った朝・濡れていた朝・乾いていた朝の記録と見た時刻を待つ（記録の画面 `src/account/FrostSurvey.tsx`）。分けられれば知らせの候補にし、分けられなければやめる |
| [wpe-common](../research/wpe-common/README.md) | 使ってよい期間を、研究の中で守れるか | 承認した設定からだけ読む道具にした | 使った：`test/research/wpe-common-access.test.ts`・`docs/wpe-research-rules.md` |
| [wpe-humidity](../research/wpe-humidity/README.md) | 湿度の急な変化を、型にするか | しない。記事で言いたかった3日（2026-11-19・11-29・12-14）は、露点の型 `dewMoveOf` で3日とも拾えた。10分ごとの値がそろった40日（2026-11-17〜12-29）で、湿度が1時間に20ポイント以上下がった14日は、どれも露点が0.6℃以上下がっていた（20は数えるための数で、線ではない。冬の初めだけで、ほかの季節は数えていない） | やめた：今の露点の型で足りる。その文に湿度と気温を並べた（PR 1572）。露点が動かず湿度だけが大きく下がる日を、記事か画面で言いたくなったら再開する［決 2026-12-30-1702b］ |
| [wpe-phase3](../research/wpe-phase3/README.md) | 気温の急な下がり・上がり、風向の変化を型にできるか | 3つとも評価の期間で合格 | 使った：`shared/wpe/patterns.ts` |
| [wpe-phase3](../research/wpe-phase3/README.md) | 風の急な強まりを型にできるか | 採用できる候補が無かった | やめた：調整の期間で、採用できる候補が無かった |
| [wpe-phase3](../research/wpe-phase3/README.md) | 風向の変化の、一時的な振れを外す型（S-D）を確かめるか | 調整の期間だけ。待っていた M2 の合図は来ない | 待つ：記事か画面で、今の風向の型では足りない日が出るのを待つ。出れば確かめ、出なければやめる |
| [wpe-prep](../research/wpe-prep/README.md) | WPE を作る前に確かめたいこと（R1〜R16） | 項目ごとに調べた | 使った：`docs/time-bands.md`・`worker/src/warningRead.ts` |
| [wpe-stage5](../research/wpe-stage5/README.md) | 雨の降り方を4つの型に分けられるか | 出る割合は評価の期間でも保たれた。断続は、気象庁の「時々雨」とは別の物（合わせる線は不合格） | 使った：`shared/wpe/patterns.ts` |
| [x1-remaining](../research/x1-remaining/README.md) | 予報の最高と、毎正時の最大を、同じ量としてよいか（U6） | 別の量のまま（90%点で1.10℃ 違う） | 使った：`shared/x1/types.ts` |
| [x1-remaining](../research/x1-remaining/README.md) | 正時の観測が欠けて、今日の比べができない日はあるか（U11） | 過ぎた1年は欠け0。見つけた16の欠けは、あとからの書き直しで消えた物で、今日の値には当たらない | やめた：直す必要が無いと分かった |
| [x1-remaining](../research/x1-remaining/README.md) | 観測は、何分後に届くと見てよいか | 届いた時刻を記録している | 待つ：1か月分の記録を待つ。足りれば待つ時間の線を直し、足りなければ今の線を続ける |

## 作った物の棚卸し（近い順）

正本の文書と仕組みの「棚卸し」の表から集めました。23行（まだ見ていない 21・必要 0・まだ言えない 2・直す 0・代わりがある 0・やめる 0）。書き方は [thread-rules.md](thread-rules.md) の「作った物の棚卸し」にあります。

| 次に見る日 | 見る物 | 書いてある文書 | 今の区分 | その日の問い |
|---|---|---|---|---|
| 2027-01-04 | 朝・昼前・昼過ぎ・夕方・日中の定義 `shared/timeBands.ts`・`shared/dayParts.ts` | [time-bands.md](time-bands.md) | まだ見ていない | なぜこの境目かが一目で分かるか。画面と肌感のために決めた区切りを、記事や見方のカードの「昼」（日差し）にも使ってよいか |
| 2027-01-11 | 札の5層（事実・状態・重さ・見せ方・言葉）と、その見張り `test/layers`・`test/weight` | [engineering-principles.md](engineering-principles.md) | まだ見ていない | 見張りが止めた本物の間違いは何件で、見張りのせいで遠回りした PR は何件か。5つの分け方は、今の札の作り方に合っているか。説明がコードの注釈にしか無いままでよいか。 |
| 2027-01-11 | マージの前の読み手（「作業の流れ」の5）`docs/thread-rules.md` | [thread-rules.md](thread-rules.md) | まだ言えない（2027-01-01）：10本の PR で試している所 | 「読み手：」の行がある PR は何本で、本物の間違いは何件か。10本で0件ならやめる。10本に届いていなければ延ばす |
| 2027-01-18 | 比べる言葉（ふつう・平年・この時季・ここ5年）`shared/usual.ts`・`shared/recent.ts` | [data-selection.md](data-selection.md) | まだ見ていない | なぜこの幅と年数かが一目で分かるか。画面と記事で、同じ言葉が違う期間を指していないか |
| 2027-01-18 | この文書 | [engineering-principles.md](engineering-principles.md) | まだ見ていない | `src/core/` の4つの層は、今の画面で使われているか。札の5層と同じ「層」の名前で、取り違えが起きていないか |
| 2027-01-25 | 研究の行き先と、この棚卸しの仕組み `test/research`・`.github/workflows/stocktake.yml` | [thread-rules.md](thread-rules.md) | まだ言えない（2026-12-27）：始めたばかりで、日の来た物がまだ無い | 日の来た物は何件で、何件が決まったか。手間に見合うか。2週間で検査が落ちるのは強すぎないか。見合わなければやめる |
| 2027-02-01 | この文書 | [lookback.md](lookback.md) | まだ見ていない | この文書どおりに書いた記事で、必須の指摘とやり直しは減ったか。誰も使っていない章はどれか |
| 2027-02-01 | 「同じ形のくり返し」の印 `scripts/lookback-echo.mjs` | [lookback.md](lookback.md) | まだ見ていない | 印が付いた記事で、問いや結びを実際に変えたか。読み流されるだけなら、線を変えるか外す |
| 2027-02-08 | 大事な決まりの台帳 `test/quality`・`.github/workflows/break-check.yml` | [test-quality.md](test-quality.md) | まだ見ていない | 台帳が落として見つけた本物の間違いは何件か。毎日の確認が見つけた物は何件か。毎日回す必要があるか |
| 2027-02-15 | この文書 | [design-system.md](design-system.md) | まだ見ていない | 新しい画面を作るとき、どの章が読まれたか。今の画面と食い違う章はどれか。長さを減らせるか |
| 2027-02-22 | 見張りの表をまとめて直す `scripts/ledgers.mjs`・`test/numbers`・`test/structure` | [test-quality.md](test-quality.md) | まだ見ていない | 表が止めた PR のうち、本当に直すべきだった物は何件で、数を書き直しただけの物は何件か |
| 2027-03-01 | 素通りの型の見張り `scripts/silent-types.mjs`・`test/types` | [test-quality.md](test-quality.md) | まだ見ていない | 書き忘れを止めたのは何件か。わけを書いて残した型は何個で、わけだけ書いて逃げた物は無いか。毎回の約 2 分に見合うか |
| 2027-03-08 | この文書と、共通の決まり `docs/wpe-research-rules.md` | [wpe-research-guide.md](wpe-research-guide.md) | まだ見ていない | この手順で進めた研究はいくつか。手順のおかげで避けられた間違いと、重すぎて飛ばした段はどれか |
| 2027-03-15 | この文書 | [test-quality.md](test-quality.md) | まだ見ていない | 試験を足した PR は、7章と8章のチェックリストを使ったか。使われていない項目はどれか |
| 2027-03-22 | わざと壊す試し `test/wpe`・`.github/workflows/wpe-breaks.yml` | [test-quality.md](test-quality.md) | まだ見ていない | 毎日の試しが見つけた「破っても通る所」は何件か。毎日回す必要があるか |
| 2027-03-29 | この文書 | [thread-rules.md](thread-rules.md) | まだ見ていない | 守られていない文はどれか。証拠のある文と、無い文はいくつずつか |
| 2027-04-05 | この文書 | [data-selection.md](data-selection.md) | まだ見ていない | 番号の付いた項目のうち、コードか試験が指している物はいくつか。指されていない物は要るか |
| 2027-04-12 | この文書と、外からの見張り `.github/workflows/health.yml` | [runbook.md](runbook.md) | まだ見ていない | 届いた知らせは何件で、手順どおりに片づいた物は何件か。一度も使っていない手順はどれか |
| 2027-04-19 | この文書 | [koyomi.md](koyomi.md) | まだ見ていない | 暦の仕事を再開したか。再開していれば、書き手が使った節はどれか |
| 2027-04-26 | この文書 | [time-bands.md](time-bands.md) | まだ見ていない | 登録した区切りのうち、使われていない物はどれか。名前の取り違えが起きたか |
| 2027-05-03 | 画面の言葉（天気の種類・雨の降り方・続きと傾向・肌感の段）`shared/words`・`shared/ids`・`shared/claims`・`shared/feel.ts` | [design-system.md](design-system.md) | まだ見ていない | 定義がコードにしか無い言葉はどれか。その線（1℃・3時間など）のわけが一目で分かるか |
| 2027-05-10 | この文書 | [moon-story.md](moon-story.md) | まだ見ていない | 1月から後の満月の絵本は、この文書だけで作れたか。`docs/moon-story-quality-standard.md` と重なる所はどれか |
| 2027-05-17 | この文書 | [ci-flakes.md](ci-flakes.md) | まだ見ていない | 同じ手順の止まり（#634）は、台帳に書いたことで直しに進んだか。書き忘れた回は何件か |

棚卸しの日を持たない物：

- 小さい文書（5000字より短い。超えたら日付が要る）：[data-fetching.md](data-fetching.md)・[moon-story-quality-process.md](moon-story-quality-process.md)・[moon-story-quality-standard.md](moon-story-quality-standard.md)・[screen-shots.md](screen-shots.md)・[wpe-principles.md](wpe-principles.md)
- 道具が作る文書（元のほうを見る）：[core-map.md](core-map.md)・[data-holdings.md](data-holdings.md)・[day-flow-words.md](day-flow-words.md)・[day-flow.md](day-flow.md)・[rain-shape.md](rain-shape.md)・[research-list.md](research-list.md)・[watch-list.md](watch-list.md)・[wpe-kinds.md](wpe-kinds.md)・[wpe-map.md](wpe-map.md)
- `README.md`・`docs/data-map.md`・`docs/model-map.md`：今の作りの説明。作りを変えるときに直す
- `docs/archive.md`・`docs/event-banner.md`・`docs/forecast-history.md`：1つの道具・画面の使い方。その仕事をするときに直す
- `.github/workflows/holidays.yml`：週に1回データを照らすだけで、作業を止めない
- `.github/workflows/typhoon-tracks.yml`：月に1回データを取るだけで、作業を止めない
- `test/__snapshots__`：試験が使う記録
- `test/data`・`test/ids`・`test/insights`・`test/reading`・`test/ui`・`test/words`・`test/x1`：計算と画面の試験。確かめる相手と一緒に直す
- `test/fixtures`：試験が使う見本のデータ
- `test/support`：試験が使う道具
