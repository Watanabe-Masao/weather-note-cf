// 自前の上限（WPE Phase 1-0・A03、2026-12-01 渡辺さん Q31）：「今の何倍まで」で決めた、作りを見直す合図。
// Cloudflare の上限（worker/src/health.ts の PLAN）よりずっと手前。越えたら「データの保守」の注意に出す（shared/healthJudge.ts）。
// 起動の時間は端末の「全部コピー」の行に出す（src/startupTiming.ts）。
// 根拠の数（12/1）と考え方は Project の「claude/WPE/Phase1_0_使用量と上限の案.md」。

export const BUDGET = {
  /** Worker の呼び出し（今月）。12/1 の直近30日は 約3.2万 → 10倍。 */
  requestsMonth: 320_000,
  /** 1回の計算時間の代表値（中央値、ms）。12/1 は 2ms。画面からの1回が重くなりすぎない合図（定時処理の長い回は別に見ている）。 */
  cpuP50Ms: 50,
  /** データベースの大きさ（bytes）。12/1 は 105MB → 約10倍。 */
  d1Bytes: 1e9,
  /** データベースの書き込み（月の見込み、込みの量の %）。12/1 は 4.4%。 */
  d1WritesPercent: 20,
  /** R2 の保存（bytes）。無料枠 10GB の半分。12/1 は 27MB、12/27 は 99MB。ひまわりの雲の画像（年 約2.4GB の見込み、satelliteArchive.ts）を貯め始めたので、1GB から上げた（12/27）。 */
  r2Bytes: 5e9,
  /** 起動して数字が出るまで（ms、端末から読んだ回）。12/1 は 1日 0.47秒・比較 0.69秒。 */
  startupDayMs: 1000,
  startupCompareMs: 1200,
} as const;
