import { defineConfig } from "vitest/config";

// Unit tests run in Node with fixture files; they do not need the Cloudflare runtime.
//
// 試験 1 つの時間の上限（testTimeout）はここ 1 か所で決める（2026-12-20 渡辺さん。docs/ci-flakes.md「試験の時間の上限」）。
// 既定の 5 秒では、手元で 1〜2 秒の網羅の試験が CI（GitHub の 2 コアの写し）で 3〜4 倍遅く走り、日によって違う試験が 5 秒を越えて落ちた
// （12/20 main 10ddb39 と PR #1178 で 3 回：season-temp の 1 年の網羅、comparisons の比べる表の差の欄）。上限は、CI で計った
// いちばん遅い 1 つ（約 16 秒、wpe/front の MC-03 など）の 2 倍に近い 30 秒にする。これより長く要る試験だけ、その試験に理由を書いて延ばす。
// 止まった試験（終わらない待ち）は、この上限で失敗として見える（CI のジョブの上限より十分短い）。
export const TEST_TIMEOUT_MS = 30_000;

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    testTimeout: TEST_TIMEOUT_MS,
  },
});
