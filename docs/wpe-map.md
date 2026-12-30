# WPE の依存の図

`shared/wpe/map.ts` が、登録した演算（`shared/wpe/registry.ts`）の `needs`・`uses` から作る図（`npm run wpe-map`）。手で直さない。使っている所は、`src` の import を構文木で読んで作る。
演算を足す・変えると、試験（`test/wpe/wpe-map.test.ts`）がこの文書との違いを知らせる。線があることは、コードがそう書いてあるという意味だけ（実行時の記録は持たない：A07）。

```mermaid
flowchart LR
  subgraph 材料
    m_day_max["日最高気温（max、℃）<br><code>day.max</code>"]
    m_day_min["日最低気温（min、℃）<br><code>day.min</code>"]
    m_day_temp["日平均気温（mean、℃）<br><code>day.temp</code>"]
    m_day_rain["日降水量（sum、mm）<br><code>day.rain</code>"]
    m_day_sun["日照時間（日）（sum、h）<br><code>day.sun</code>"]
    m_hour_temp["気温（毎時）（instant、℃）<br><code>hour.temp</code>"]
    m_hour_radiation["全天日射量（前1時間）（sum、MJ/㎡）<br><code>hour.radiation</code>"]
    m_hour__["時別の値（ある時刻の、何日分か。受け付ける時間の意味は演算ごと）<br><code>hour.*</code>"]
  end
  subgraph 段1
    standing_stats_2["範囲の統計値<br><code>standing.stats@2</code> 1d<br><small>数：minN</small>"]
    standing_rank_3["範囲の中の順位<br><code>standing.rank@3</code> 1d"]
    hour_mean_4["時刻ごとの平均（何日分か）<br><code>hour.mean@4</code> 1h<br><small>数：expected</small>"]
    hour_median_4["時刻ごとの中央値（何日分か）<br><code>hour.median@4</code> 1h<br><small>数：expected</small>"]
    radiation_midday_1["平均日射（10〜14時）<br><code>radiation.midday@1</code> 1h"]
    agg_mean_1["期間の平均<br><code>agg.mean@1</code> 1d<br><small>数：maxMissingShare・minDays</small>"]
    agg_sum_1["期間の合計<br><code>agg.sum@1</code> 1d"]
    agg_count_2["線を満たす日の数<br><code>agg.count@2</code> 1d<br><small>数：value・below</small>"]
    agg_streak_1["続いた日の数<br><code>agg.streak@1</code> 1d<br><small>数：atLeast・meets</small>"]
    agg_extreme_2["いちばん低い・高い値<br><code>agg.extreme@2</code> 1d<br><small>数：lowest</small>"]
    day_delta_1["前の日との差<br><code>day.delta@1</code> 1d"]
    day_run_1["前の日より下がった（上がった）日の続き<br><code>day.run@1</code> 1d<br><small>数：up</small>"]
  end
  subgraph 段2
    series_features_4["時系列の共通の特徴量（時間の格子の上で：出来事の幅・確かめた時間・連続・回数、ピーク・変動性・傾き・前後の差・変化量・集中度）<br><code>series.features@4</code> 1h<br><small>数：at・above・gap・win・cover</small>"]
    temp_change_2["気温の変化（ちょうど win 時間の組ごと：いちばん大きな上がり・下がり、いつもより大きい上がり）<br><code>temp.change@2</code> 1h<br><small>数：win・x</small>"]
  end
  subgraph 組み合わせ
    recipe_wetCool_4["雨が降り出した時間に、気温が下がり、湿度が上がった（3つに共通の時間がある）<br><code>recipe.wetCool@4</code>"]
    recipe_rainCool_1["雨の積算区間と、気温の急な下がり（観測の間の区間）が、時間の上で重なった<br><code>recipe.rainCool@1</code>"]
  end
  subgraph 使っている所
    f_src_hourAverage_ts["<code>src/hourAverage.ts</code>"]
    f_src_ui_TempStanding_tsx["<code>src/ui/TempStanding.tsx</code>"]
  end
  m_day_max --> standing_stats_2
  m_day_min --> standing_stats_2
  m_day_temp --> standing_stats_2
  m_day_max --> standing_rank_3
  m_day_min --> standing_rank_3
  m_day_temp --> standing_rank_3
  m_day_sun --> standing_rank_3
  m_hour__ --> hour_mean_4
  m_hour__ --> hour_median_4
  m_hour__ --> series_features_4
  m_hour_temp --> temp_change_2
  m_hour_radiation --> radiation_midday_1
  m_day_temp --> agg_mean_1
  m_day_max --> agg_mean_1
  m_day_min --> agg_mean_1
  m_day_rain --> agg_sum_1
  m_day_sun --> agg_sum_1
  m_day_rain --> agg_count_2
  m_day_sun --> agg_count_2
  m_day_max --> agg_count_2
  m_day_min --> agg_count_2
  m_day_rain --> agg_streak_1
  m_day_min --> agg_extreme_2
  m_day_max --> agg_extreme_2
  m_day_max --> day_delta_1
  m_day_min --> day_delta_1
  m_day_temp --> day_delta_1
  m_day_max --> day_run_1
  m_day_min --> day_run_1
  m_day_temp --> day_run_1
  day_delta_1 --> day_run_1
  series_features_4 --> recipe_wetCool_4
  series_features_4 --> recipe_rainCool_1
  temp_change_2 --> recipe_rainCool_1
  hour_mean_4 -.-> f_src_hourAverage_ts
  hour_median_4 -.-> f_src_hourAverage_ts
  standing_stats_2 -.-> f_src_ui_TempStanding_tsx
```

## 演算の一覧

| 演算 | 何を出すか | 段 | 細かさ | 材料 | 使う演算 | 使っている所 |
|---|---|---|---|---|---|---|
| `standing.stats@2` | 範囲の統計値 | 1 | 1d | `day.max`・`day.min`・`day.temp` | — | `src/ui/TempStanding.tsx` |
| `standing.rank@3` | 範囲の中の順位 | 1 | 1d | `day.max`・`day.min`・`day.temp`・`day.sun` | — | （まだ無い） |
| `hour.mean@4` | 時刻ごとの平均（何日分か） | 1 | 1h | `hour.*` | — | `src/hourAverage.ts` |
| `hour.median@4` | 時刻ごとの中央値（何日分か） | 1 | 1h | `hour.*` | — | `src/hourAverage.ts` |
| `series.features@4` | 時系列の共通の特徴量（時間の格子の上で：出来事の幅・確かめた時間・連続・回数、ピーク・変動性・傾き・前後の差・変化量・集中度） | 2 | 1h | `hour.*` | — | （まだ無い） |
| `temp.change@2` | 気温の変化（ちょうど win 時間の組ごと：いちばん大きな上がり・下がり、いつもより大きい上がり） | 2 | 1h | `hour.temp` | — | （まだ無い） |
| `radiation.midday@1` | 平均日射（10〜14時） | 1 | 1h | `hour.radiation` | — | （まだ無い） |
| `agg.mean@1` | 期間の平均 | 1 | 1d | `day.temp`・`day.max`・`day.min` | — | （まだ無い） |
| `agg.sum@1` | 期間の合計 | 1 | 1d | `day.rain`・`day.sun` | — | （まだ無い） |
| `agg.count@2` | 線を満たす日の数 | 1 | 1d | `day.rain`・`day.sun`・`day.max`・`day.min` | — | （まだ無い） |
| `agg.streak@1` | 続いた日の数 | 1 | 1d | `day.rain` | — | （まだ無い） |
| `agg.extreme@2` | いちばん低い・高い値 | 1 | 1d | `day.min`・`day.max` | — | （まだ無い） |
| `day.delta@1` | 前の日との差 | 1 | 1d | `day.max`・`day.min`・`day.temp` | — | （まだ無い） |
| `day.run@1` | 前の日より下がった（上がった）日の続き | 1 | 1d | `day.max`・`day.min`・`day.temp` | `day.delta@1` | （まだ無い） |

## 組み合わせ（ER-08）

登録した演算の結果を合わせて1つのことを言うもの（`shared/wpe/recipes.ts`）。汎用の実行の仕組みは作らず、1つずつ関数で書く。

| 組み合わせ | 何を言うか | 使う演算 |
|---|---|---|
| `recipe.wetCool@4` | 雨が降り出した時間に、気温が下がり、湿度が上がった（3つに共通の時間がある） | `series.features@4` |
| `recipe.rainCool@1` | 雨の積算区間と、気温の急な下がり（観測の間の区間）が、時間の上で重なった | `series.features@4`・`temp.change@2` |

## パターン（第2層、第2回 R2-08）

共通の特徴量（`series.features`）に当てる、版のある条件の組（`shared/wpe/patterns.ts`）。型は排他にせず、それぞれ「成り立つ・成り立たない・判定できない」と理由を返す。閾値は仮（高知の観測で確かめる）。

| パターン | 何か | 変数 | 条件 |
|---|---|---|---|
| `rain.burst@3` | 一時集中（短い時間にまとまって降る） | `hour.rain` | totalObserved >= 0.5・hitH >= 4・concentration >= 0.7 |
| `rain.steady@2` | 持続（長く続けて降る） | `hour.rain` | longest >= 6 |
| `rain.intermittent@3` | 断続（降ったりやんだり） | `hour.rain` | events >= 2 |
| `rain.intensifying@4` | 強まり（後半に多く、増えていく向き。強まりの定義は段階5で確かめる） | `hour.rain` | totalObserved >= 0.5・lateShare >= 0.4・slope > 0 |
| `humidity.highPersist@2` | 高湿が続けて観測された（毎時の湿度 90% 以上が6回続く。その間ずっとかは分からない） | `hour.humidity` | longestRuns >= 6 |
| `wind.strongPersist@2` | 強い風が続けて観測された（毎時の前10分平均 10 m/s 以上が3回続く） | `hour.wind` | longestRuns >= 3 |
| `temp.fallSharp@2` | 気温の急な下がり（2時間で 3.5℃ 以上下がった組がある） | `hour.temp` | maxFall >= 3.5 |
| `temp.riseUnusual@2` | 気温の急な上がり（1時間で 2℃ 以上上がり、しかもその月・時刻のいつもの上がりより 2℃ 以上大きい組がある） | `hour.temp` | riseDev >= 2 |

## 比べる基準（ER-10）

基準の定義（`shared/wpe/reference.ts`）。結果は使った定義の名前（id@版）と、採用した年・採用しなかった年のわけを持つ。

| 基準 | 何か | 誰の | 期間 | 重み | 使う所 | 計算 |
|---|---|---|---|---|---|---|
| `ref.recent5@4` | ここ5年（過去5年の同じ日々の加重平均。Weather Note の計算） | Weather Note | 直近 5 年（見る日から数える） | 4・4・3・2・2 | 月の概要・年の概要・管理者の AI のふりかえり | `shared/recent.ts` |
| `ref.normals@1` | 平年値（気象庁、日ごとの値） | 気象庁 | 1991〜2020 | — | 気温の立ち位置（統計） | `shared/normals.ts` |
| `ref.sameHourBefore@1` | 同じ時刻の手前の日々（その日を含まない、前の 7・14・30 日。Weather Note の計算） | Weather Note | その日の前の 7・14・30 日 | — | 時刻ごとの比べ（手前の平均） | `src/hourAverage.ts` |

## 解析資産の台帳（M1a・計画 3-4）

`shared/wpe/assets.ts` の登録から作る（手で直さない）。検証状態は、確かめた条件（地点・取得の仕様）と研究で選んだ閾値と組で持つ。研究済みでも、公開の承認が無ければ画面・API に出さない。「研究は要らない」は「試験なしで公開してよい」ではない。

| 資産 | 種類 | 検証状態 | 確かめた条件 | 研究で選んだ閾値 | データ | 主張 | 公開 | 使う資産 | 限界・言わないこと | 根拠 |
|---|---|---|---|---|---|---|---|---|---|---|
| `standing.stats@2` | 演算 | 研究は要らない | — | — | past-observed | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる | — |
| `standing.rank@3` | 演算 | 研究は要らない | — | — | past-observed | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。画面（src/ui/tempStanding.ts）は、この演算の計算（ranksOf）を直に使っている（12/6 完了審査の補修 1 で、名前ごとの見張りが見つけた。今の画面の利用を止めないため公開のまま：MD-11。12/7 限定の確認で方針を承認。@3 で最後の日が使えなければ足りないに） | — |
| `hour.mean@4` | 演算 | 研究は要らない | — | — | past-observed | fact | する | `ref.sameHourBefore@1` | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる | — |
| `hour.median@4` | 演算 | 研究は要らない | — | — | past-observed | fact | する | `ref.sameHourBefore@1` | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる | — |
| `series.features@4` | 演算 | 研究は要らない | — | — | past-observed | fact | しない | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。段 2（予定の型） | — |
| `temp.change@2` | 演算 | 研究は要らない | — | — | past-observed | fact | しない | `ref.tempRiseNormal@2` | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。段 2（予定の型）。直接は公開しない（12/8 M3b 設計審査：temp.fallSharp@2 の構成資産としてだけ使う） | — |
| `radiation.midday@1` | 演算 | 研究は要らない | — | — | past-observed・today-partial・forecast | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。日本時間 10〜14時の水平面の全天日射の平均（W/㎡）。朝夕・1日全体・瞬間最大・直射光だけの強さは表さない。予報は Open-Meteo の日射（前1時間の平均）を取得の契約の換算で受け、観測と混ぜない（外部審査 12/6） | — |
| `agg.mean@1` | 演算 | 研究は要らない | — | — | past-observed | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。月・年・曜日・選んだ日々の、日の値の平均。欠けがあれば推定（estimated）、欠けが予定の日数の 10% を超えたら札（over）を付け、差・言葉・順位には使わない（集計の契約 Q7 B2） | — |
| `agg.sum@1` | 演算 | 研究は要らない | — | — | past-observed | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。日の値の合計。欠けがあれば下限（lower）で、「合計」とは言わない（集計の契約 Q2）。負にならない量だけ | — |
| `agg.count@2` | 演算 | 研究は要らない | — | — | past-observed | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。線（以上か未満か）を満たす日の数。欠けた日は不明として数え、成立の日数は下限（集計の契約 2-5 の 3 値） | — |
| `agg.streak@1` | 演算 | 研究は要らない | — | — | past-observed | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。欠けは下限・上限。下限 0 は否定にしない | — |
| `agg.extreme@2` | 演算 | 研究は要らない | — | — | past-observed | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。欠けと締めの前の速報は、最低が上限・最高が下限 | — |
| `day.delta@1` | 演算 | 研究は要らない | — | — | past-observed・today-partial | fact | する | — | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。暦で隣り合う2日だけ。欠け・締めの前・予報の日は理由つきで分からない | — |
| `day.run@1` | 演算 | 研究は要らない | — | — | past-observed | fact | する | `day.delta@1` | 品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる。差0は続きを切る。欠けは下限・上限。下限 0 は否定にしない | — |
| `rain.burst@3` | パターン | 研究・検証済み | 47893・`jma.hourly` | hitH 4・concentration 0.7 | past-observed | fact | しない | `series.features@4` | 高知（47893）の気象庁の時別観測で、2016〜2022 の調整・2023〜2025 の評価（段階5、12/2）。出る割合の安定（C1）・閾値のまわりの感度（C2）・欠測で決まらない日の少なさ（C4）を確かめた。予報・ほかの地点では確かめていない | `research/wpe-stage5/評価の結果.md`・`research/wpe-stage5/評価の決まり.md` |
| `rain.steady@2` | パターン | 研究・検証済み | 47893・`jma.hourly` | longest 6 | past-observed | fact | しない | `series.features@4` | 高知（47893）の気象庁の時別観測で、2016〜2022 の調整・2023〜2025 の評価（段階5、12/2）。出る割合の安定（C1）・閾値のまわりの感度（C2）・欠測で決まらない日の少なさ（C4）を確かめた。予報・ほかの地点では確かめていない | `research/wpe-stage5/評価の結果.md`・`research/wpe-stage5/評価の決まり.md` |
| `rain.intermittent@3` | パターン | 研究・検証済み | 47893・`jma.hourly` | gap 3・events 2 | past-observed | fact | しない | `series.features@4` | 高知（47893）の気象庁の時別観測で、2016〜2022 の調整・2023〜2025 の評価（段階5、12/2）。出る割合の安定（C1）・閾値のまわりの感度（C2）・欠測で決まらない日の少なさ（C4）を確かめた。予報・ほかの地点では確かめていない。天気概況の「時々雨」との対応は不合格（C3：55 事例中 13、23.6%）。3時間以上やんで降り直したことは言えるが、「時々」とは言えない。言わない：時々雨（天気概況の「時々」と同じものとは言えない） | `research/wpe-stage5/評価の結果.md`・`research/wpe-stage5/評価の決まり.md` |
| `rain.intensifying@4` | パターン | 研究・検証済み | 47893・`jma.hourly` | lateShare 0.4 | past-observed | fact | しない | `series.features@4` | 高知（47893）の気象庁の時別観測で、2016〜2022 の調整・2023〜2025 の評価（段階5、12/2）。出る割合の安定（C1）・閾値のまわりの感度（C2）・欠測で決まらない日の少なさ（C4）を確かめた。予報・ほかの地点では確かめていない。天気概況との対応（C3）は当てていない。量の重心 ≥0.6 は、定義を見直すときの改善の候補（今の定義の検証状態を下げる理由にしない） | `research/wpe-stage5/評価の結果.md`・`research/wpe-stage5/評価の決まり.md` |
| `humidity.highPersist@2` | パターン | 暫定 | — | — | past-observed | fact | しない | `series.features@4` | 閾値（90%・6回）は仮。研究の記録が無い。湿度の急変の研究（2026-12-30 に終えた）とは別の型 | — |
| `wind.strongPersist@2` | パターン | 暫定 | — | — | past-observed | fact | しない | `series.features@4` | 閾値（10 m/s・3回）は仮。研究の記録が無い。2023-03-02 に風速計の場所と高さが変わった | — |
| `temp.fallSharp@2` | パターン | 研究・検証済み | 47893・`jma.hourly` | win 2・maxFall 3.5 | past-observed | fact | する | `temp.change@2` | 高知（47893）の気象庁の時別観測。時期別の確かめ（K1 の内：−3.5%）は版 2 での数え直しで、新しい独立の評価ではない。前向きの評価はまだ。予報・ほかの地点では確かめていない。日の入りのあとの冷え込みが山（画面での言い方は別に決める）。言わない：寒冷前線の通過。言わない：雨による冷え込み（原因） | `research/wpe-phase3/評価の結果.md`・`research/wpe-phase3/固定するもの.md` |
| `temp.riseUnusual@2` | パターン | 研究・検証済み | 47893・`jma.hourly` | win 1・x 2・riseDev 2 | past-observed | fact | しない | `temp.change@2` | 高知（47893）の気象庁の時別観測。いつもの上がりは高知の表だけ（ほかの地点は判定できない）。時期別の確かめ（K1 の内：−17.7%）は版 2 での数え直し。前向きの評価はまだ。予報では確かめていない | `research/wpe-phase3/評価の結果.md`・`research/wpe-phase3/固定するもの.md` |
| `recipe.wetCool@4` | 組み合わせ | 暫定 | — | — | past-observed | fact | しない | `series.features@4` | 数（rainRise・tempDrop・humRise・lag・win）は仮。材料の演算 series.features の品質の保証とは別に、組み合わせとしての妥当さは確かめていない。言わない：前線の通過。言わない：雨が冷やした（原因） | — |
| `recipe.rainCool@1` | 組み合わせ | 暫定 | — | — | past-observed | fact | する | `series.features@4`・`temp.change@2`・`temp.fallSharp@2` | 言うのは「雨の積算区間と、気温が下がった観測の間の区間が、時間の上で重なった」だけ（区間の関係）。下がりの定義は研究済みの temp.fallSharp@2（高知の時別観測）、その検証状態は材料のまま。組み合わせとしての意味（雨の時間の気温の下がりとして何を拾うか）は確かめていない。rainAt・lag は仮（画面には「仮の決まり」と出す）。M1a の見本（M1a PR 4）。12/7 公開（M3a、入口は shared/wpe/public.ts）。言わない：雨と冷え込みが同時に起きた。言わない：雨が冷やした（原因）。言わない：前線の通過 | — |
| `ref.recent5@4` | 基準 | 研究は要らない | — | — | past-observed | fact | する | — | Weather Note の計算（加重平均）。重みは ER-14 の毎年の確かめで見る | — |
| `ref.normals@1` | 基準 | 研究は要らない | — | — | past-observed | fact | する | — | 気象庁の平年値（1991〜2020） | — |
| `ref.sameHourBefore@1` | 基準 | 研究は要らない | — | — | past-observed | fact | する | — | その日の前の 7・14・30 日の同じ時刻 | — |
| `ref.tempRiseNormal@2` | 基準 | 研究は要らない | — | — | past-observed | fact | しない | — | Phase 3 の研究で作った表（高知 47893 の 2016〜2022）。temp.change@2 の riseDev の材料だけ。ほかの地点には当てない（表が無い地点は判定できない） | `research/wpe-phase3/評価の結果.md`・`research/wpe-phase3/固定するもの.md` |

## API の道と定時処理の段（Phase 2・V15-2-01）

Worker の振り分けの形（`switch (url.pathname)` の case・`pathname.startsWith`・`=== "/api/…"`、accounts の入口）から道を作り、定時処理の `stage(…)` の名前とあわせて `test/wpe/api-routes.json` と比べる（`test/wpe/routes.ts`）。足した・消したら一覧を書き直す。画面側の取得経路の照合（`front.test.ts`）は、この道を正本に使う（文字があるだけの道は数えない）。

## 時間の区切り（Phase 2・V15-2-02）

演算に渡す系列は、`shared/wpe/bands.ts` で区切りに切る。区切りの正本は `shared/timeBands.ts`（`docs/time-bands.md`）。

- **1日の中の区切り**（`bandSeries`）：午前・午後、3・6時間ごと、気象庁の最高・最低の範囲、太陽の8区分。1時間の値の入れ方は `hoursOf` と同じ（n 時の値は n:00 で入れ、from < n×60 ≤ to）。太陽基準の境目は1時間の端に寄せ、本当の境目と寄せたこと（snapped）を系列に残す。入る1時間が無い区切りは切らない（null）。
- **日の範囲**（`recentDays`・`calendarDays`）：この日を含む直近 N 日（DS-11）と、暦の範囲。
- **基準を混ぜない**（`bandMismatch`）：合わせる系列は同じ区切り・同じ基準だけ。組み合わせ（`recipe.wetCool`）は混ざった材料を断る。
- 結果の `subject.band` に区切りの名前（`clock.half:pm` など）が残る。

## 境目（V15-1-04）

- **演算は画面と Worker で同じコード**：`shared/wpe` は `shared` の外を import せず、どちらかにしか無い物（端末の保存・画面・Worker の束縛）を使わない（`test/wpe/boundary.test.ts`）。Worker の型の確かめ（`tsconfig.worker.json`）にも `shared` が入っている。
- **受け渡しは JSON**：系列と結果は JSON で往復でき、名前で走らせる入口 `runNamed`（`shared/wpe/registry.ts`）は、JSON を通した系列でも同じ答えを出す（同じ fixture で確かめる）。
- **Worker の実行環境でも同じ答え**（ER-15・段階4）：本番と同じ互換性の日付・フラグの workerd（wrangler の unstable_startWorker）で、登録した演算すべての fixture での結果・名前で走らせた結果・降水のパターン・組み合わせを走らせ、Node の答えと JSON の文字まで同じかを比べる（`test/wpe/parity.test.ts`）。
- **ブラウザでも同じ答え**（第5回 R5-06・V15-2-04）：同じ答え（`parityCases()`）を1つのファイルにまとめ、CI の「parity (browsers)」が Chromium と WebKit（Safari の仕組み）の空の頁で走らせて、Node の答えと文字まで比べる（`test/wpe/parity-browser.test.ts`・`e2e/parity.py`）。iPhone の実機の Safari とは同じではないので、正式に出す前には実機でも確かめる。
- **未登録の取得経路**（第2回 R2-05）：Worker と、Worker も使う共通のコード（shared）から外へ取りに行く場所（fetch・retryingFetch・https の文字、fetch を呼ばずに渡す・別名にする所＝alias：第5回 R5-02）を識別子で `test/wpe/outbound.json` に登録し、取得の仕様の id か outside に分ける。増えたら落ちる。取得のコードが読む欄・値の許容範囲・時間の区切りも契約と突き合わせる（`test/wpe/contracts.test.ts`）
- **画面側の取得経路**（段階4）：画面（`src`）・共通のコード（`shared`）・service worker から取りに行く場所（fetch（window.・globalThis.・self. を付けても）・sendBeacon・api・XMLHttpRequest・EventSource・WebSocket）・データの取得のまとめ fetchJson・fetch の別名（alias）を、行き先つきの識別子で `test/wpe/outbound-front.json` に登録する。行き先は URL として解いた origin で比べる（第5回 R5-02）。外へ直接取りに行く行き先・Worker に無い `/api/…`・理由の無い行き先の分からない取得・数の増えは落ちる。CSP（`public/_headers`）は、報告だけのモードと止めるモードのどちらの行も（ヘッダーの名前の大文字小文字を問わず）、ディレクティブごとの決まった許可値だけにする（必要なディレクティブが無い・値が無い・同じディレクティブが重なる、でも落ちる）（`test/wpe/front.test.ts`）。気象の値は Worker を通り、Worker 側は上の一覧で見張る。
- **変更の影響**（ER-05）：変わったファイルから、変数の登録の `from` → 変数 → 演算（指紋と同じコードの範囲も）→ 組み合わせ → 使っている所をたどる（`test/wpe/impact.ts`、`npm run wpe-impact`）。PR では CI が実行のまとめに書く。
- **D1 の表**は `docs/data-map.md`（4章）が正本。演算は D1 を読まない（読むのは呼ぶ側）。
- **端末に置く物**（下の表、構文木で `src`・`shared` を読んで作る）。演算はどれも端末に置かない。

| 置き場所 | キー・入れ物 | ファイル |
|---|---|---|
| IndexedDB | `days` | `src/data/db.ts` |
| IndexedDB | `hours` | `src/data/db.ts` |
| IndexedDB | `meta` | `src/data/db.ts` |
| IndexedDB | `reports` | `src/beta/reports.ts` |
| localStorage | `（DELETION_NOTE_KEY）` | `src/account/AccountSection.tsx` |
| localStorage | `（keyOf(s.userId)）` | `src/beta/sync.ts` |
| localStorage | `（keyOf(userId)）` | `src/beta/sync.ts` |
| localStorage | `weather-note-account` | `src/account/account.ts` |
| localStorage | `weather-note-sky-beta` | `src/ui/SunSheet.tsx` |
| localStorage | `weather-note-theme` | `src/design/theme.ts` |
| localStorage | `weather-note:admin-tab` | `src/account/AdminPage.tsx` |
| localStorage | `weather-note:chart-hidden` | `src/ui/chart/chartPrefs.ts` |
| localStorage | `weather-note:chart-look` | `src/ui/chart/chartPrefs.ts` |
| localStorage | `weather-note:feel` | `src/feelSettings.ts` |
| localStorage | `weather-note:feel-today` | `src/data/useFeelToday.ts` |
| localStorage | `weather-note:frost-shelter` | `src/account/FrostSurvey.tsx` |
| localStorage | `weather-note:hour-average` | `src/ui/HourCompare.tsx` |
| localStorage | `weather-note:light-trend` | `src/ui/LightTrend.tsx` |
| localStorage | `weather-note:startup` | `src/startupTiming.ts` |
| localStorage | `weather-note:summary-ai` | `src/data/summaryAi.ts` |
| localStorage | `weather-note:summary-beta-open` | `src/ui/CompareSummary.tsx` |
| localStorage | `weather-note:summary-collapsed` | `src/ui/CompareSummary.tsx` |
| localStorage | `weather-note:view` | `src/state.ts` |
| localStorage | `wn-deletion-note` | `src/beta/useSync.ts` |
| localStorage | `wn-event-seen` | `src/ui/Brand.tsx` |
| localStorage | `wn.hourBands` | `src/ui/HourCompare.tsx` |
| localStorage | `wn.sunHere` | `src/ui/useHere.ts` |
| sessionStorage | `weather-note:page` | `src/App.tsx` |
| sessionStorage | `weather-note:view-days` | `src/state.ts` |

## 試験が落とすもの

- 登録に無い演算を `uses` に書く・知らない材料を `needs` に書く（材料の名前は `shared/wpe/map.ts` の `MATERIALS`）
- 循環（自分自身を使うのも含む）
- 入力の系列や、演算の登録そのものを書き換える演算
- 段 2・3（予定の型、A06）の演算を `src` で使う
- 画面（`src`）から、共通のファイルを経由しても、段 2・3 の演算・公開していないパターンと組み合わせ・資産の台帳に届く（型だけの import は数えない。`test/wpe/assets.test.ts`）
- 入力の指紋（`shared/wpe/digest.ts`）の SHA-256 が公表の値・node:crypto と違う・値や品質や疑問値や欠測の理由の訂正を見落とす・文字の中の区切りや配列の境目で違う入力が同じ指紋になる・時間の区切りの違いを見落とす（書式 2）・0:00 の値を前の日に振らない・指紋があるだけで、または保存したという申告だけで「再現できる」と言う（コミットと保存した指紋の一致が要る）・由来を付けると結果が変わる・データ不足で由来が消える（`test/wpe/provenance.test.ts`）。指紋は Node・Worker・ブラウザで同じ（parity）
- 時間区間と関係（`shared/wpe/intervals.ts`）：接するだけを重なりにする・許す差で広げた区間を実際の共通の時間として返す・3値の積の順を誤る・不明の組を捨てる・成立と不明が並ぶのに complete にする・欠測があるだけで不成立を不明にする・地点や観測と予報や asOf や区切りのそろわない系列を合わせる・存在しない日付や後ろに余計な文字のある時刻を読む（区間・対象の期間・入力の期間で同じ読み方 `strictMsOf`）・候補が空のときに不正な関係や許す差や候補を「不成立」として返す（`test/wpe/intervals.test.ts`）
- 組み合わせの答えが、資産・版・事例ごとの記録（`test/wpe/recipe-golden.json`）と違う・記録のある事例が消える・まだ記録の無い事例がある（`npm run wpe-map` で足す）・登録した組み合わせに事例が無い・境目の事例が名前のとおりの境目を確かめていない。答えが変わるなら版を上げる。欄を足すだけ（記録にある欄の値・型・意味が一切変わらない）なら、足した欄を名前で除いて記録と完全に一致することを確かめてから、版を保って記録し直せる（`WPE_GOLDEN_ADDED="id@版:欄" npm run wpe-map`。記録し直したあとは、また全体の完全一致を守る）（`test/wpe/recipe-golden.test.ts`）
- 雨と冷え込み（`recipe.rainCool@1`、`shared/wpe/rainCool.ts`）：研究済みの気温の計算（`tempChangePairs`：中の欠測は両端があれば計算・端の欠測は不明）と `temp.fallSharp@2` の閾値を使わない・前の日に終わった変化を数える・雨の欠測を「降っていない」にする（正常な 0 mm と区別しない）・区切りの本当の境目が違う系列を合わせる・由来に構成資産と値が残らない（`test/wpe/rainCool.test.ts`）
- 公開の入口（`shared/wpe/gate.ts`）：許していないデータの用途・主張の用途を通す・公開の経路で未公開の資産や未公開の資産に頼る資産を通す・研究済みの資産を確かめた地点や取得の仕様（とその版）の外で公開に使う・研究で選んだ閾値を上書きした結果を研究済みのままにする・名前での公開の実行で段 2 の演算を走らせる・断ったのに結果を返す（`test/wpe/gate.test.ts`）
- 資産の情報が登録と1対1でない・研究記録と違う検証状態（研究済みを暫定に戻すのも）・研究で選んだ閾値が定義と違う・確かめた条件の地点や取得の仕様が無い・研究で確かめた範囲より広い（無断の拡大）・研究で選んだ閾値を省く・取得の仕様の版が研究のときから変わった・根拠の文書が無い・資産の依存が登録に無いか輪になる・画面で使う演算や基準が公開でない・宣言した依存（uses・patterns）と、組み合わせごとのファイルが実際に import している演算（補助関数も）が違う（`test/wpe/assets.test.ts`）
- 結果を変えたのに版が同じ：決まった fixture（`test/wpe/fixtures.ts`）での結果を `test/wpe/op-golden.json` に記録し、違うと落ちる。結果が変わる直しは版を上げる
- 中身を変えたのに記録が古い：指紋（`defineOp({...})` の文字に、そのファイル全体と、そこから import する共通の関数・定数・参照表を足したもの）を `test/wpe/op-versions.json` に記録し、違うと落ちる。`npm run wpe-map` で記録し直せるのは、結果（golden）が変わらない演算だけ（変わっていれば記録し直しが止まる：外部レビュー ER-06）
