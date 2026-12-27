# 黒球温度を、気象台の観測から推定できるか

くわしくは `adjust_report.md`・`cmp26_c0_report.md`・`cmp26_r3_report.md`・`cmp26_report.md`・`diag.md`・`edge_report.md`・`eval_ref_nowconv_report.md`・`eval_ref_wconv_0.9718_report.md`・`eval_ref_wconv_1.0292_report.md`・`eval_report.md`・`night_kochi.md`・`night_sites.md`・`nq_report.md`・`q4_asfc02_report.md`・`q4_asfc045_report.md`・`quality.md`・`readjust_report.md`・`revise_report.md`・`terms_report.md`・`wcal_report.md`・`wq_report.md`・`wt_report.md`・`wz_report.md`・`まとめ.md`・`品質4の数え直しと風・日照の段差.md`・`品質コードと夜の段差.md`・`式の候補と評価の決まり（案）.md`・`式の手直し_試作と2026年の確かめの決まり.md`・`換算の形の比べ.md`・`端と中心の確かめ.md`・`計算用の区切り.md`・`評価の結果.md`・`調整の結果.md`・`風の高さの換算の確かめ.md`。

## 行き先

書き方は `research/README.md` の「行き先の書き方」。

| 問い | 今の答え | 行き先 | 次に見る日 | その日に決めること |
|---|---|---|---|---|
| 測る高さの違う昔の風と今の風を、そろえて使えるか | 旧観測地点の 15.5m 相当へ、統計で換算する | 使った：`shared/availability.ts` | — | — |
| 照り返しを太陽の高さで変える式（R3）の方が良いか | 2026年の比べで満たさなかった | やめた：採用の条件を満たさなかった。C0 を使い続ける | — | — |
| 黒球温度を推定できるか | 高知の4〜10月は、先に決めた9項目を満たした（C0）。使っていない年ではまだ。固定した物は `まとめ.md` 7章 | 待つ：2027年4〜10月の値を待つ。合えば C0 を続け、合わなければ原因を分けられる観測から見直す | 2027-11-15 | 9項目を1回だけ判定する |
| 高知のほかの地点でも合うか（PR #734） | 決まりの文書まで。値は取っていない | やめた：今は使い道が無い。PR は閉じ、ブランチ `research/black-globe-sites` を残した。暑さの記事か画面で要るときに再開する（12/27 渡辺さん） | — | — |
