# WPE の依存の図

`shared/wpe/map.ts` が、登録した演算（`shared/wpe/registry.ts`）の `needs`・`uses` から作る図（`npm run wpe-map`）。手で直さない。使っている所は、`src` の import を構文木で読んで作る。
演算を足す・変えると、試験（`test/wpe/wpe-map.test.ts`）がこの文書との違いを知らせる。線があることは、コードがそう書いてあるという意味だけ（実行時の記録は持たない：A07）。

```mermaid
flowchart LR
  subgraph 材料
    m_max["最高気温（日別）<br><code>max</code>"]
    m_min["最低気温（日別）<br><code>min</code>"]
    m_temp["平均気温（日別）<br><code>temp</code>"]
    m_hourly["時別の値（ある時刻の、何日分か。どの欄でも）<br><code>hourly</code>"]
  end
  subgraph 段1
    standing_stats_1["範囲の統計値<br><code>standing.stats@1</code> 1d<br><small>数：minN</small>"]
    standing_rank_1["範囲の中の順位<br><code>standing.rank@1</code> 1d"]
    hour_mean_1["時刻ごとの平均（何日分か）<br><code>hour.mean@1</code> 1h<br><small>数：expected</small>"]
    hour_median_1["時刻ごとの中央値（何日分か）<br><code>hour.median@1</code> 1h<br><small>数：expected</small>"]
  end
  subgraph 使っている所
    f_src_hourAverage_ts["<code>src/hourAverage.ts</code>"]
    f_src_ui_TempStanding_tsx["<code>src/ui/TempStanding.tsx</code>"]
  end
  m_max --> standing_stats_1
  m_min --> standing_stats_1
  m_temp --> standing_stats_1
  m_max --> standing_rank_1
  m_min --> standing_rank_1
  m_temp --> standing_rank_1
  m_hourly --> hour_mean_1
  m_hourly --> hour_median_1
  hour_mean_1 -.-> f_src_hourAverage_ts
  hour_median_1 -.-> f_src_hourAverage_ts
  standing_stats_1 -.-> f_src_ui_TempStanding_tsx
```

## 演算の一覧

| 演算 | 何を出すか | 段 | 細かさ | 材料 | 使う演算 | 使っている所 |
|---|---|---|---|---|---|---|
| `standing.stats@1` | 範囲の統計値 | 1 | 1d | `max`・`min`・`temp` | — | `src/ui/TempStanding.tsx` |
| `standing.rank@1` | 範囲の中の順位 | 1 | 1d | `max`・`min`・`temp` | — | （まだ無い） |
| `hour.mean@1` | 時刻ごとの平均（何日分か） | 1 | 1h | `hourly` | — | `src/hourAverage.ts` |
| `hour.median@1` | 時刻ごとの中央値（何日分か） | 1 | 1h | `hourly` | — | `src/hourAverage.ts` |

## 試験が落とすもの

- 登録に無い演算を `uses` に書く・知らない材料を `needs` に書く（材料の名前は `shared/wpe/map.ts` の `MATERIALS`）
- 循環（自分自身を使うのも含む）
- 入力の系列や、演算の登録そのものを書き換える演算
- 段 2・3（予定の型、A06）の演算を `src` で使う
- 中身（`defineOp({...})` の文字）を変えたのに版が同じ：`test/wpe/op-versions.json` の指紋と違うと落ちる。結果が変わる直しなら版を上げる。結果が変わらない直し（書き方だけ）なら `npm run wpe-map` で記録し直し、PR にそう書く
