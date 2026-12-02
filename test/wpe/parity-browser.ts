// ブラウザ（Chromium・WebKit）で parityCases() を走らせる入口（外部レビュー第5回 R5-06、Phase 2・V15-2-04、wpe-13）。
// esbuild で1つのファイルにまとめ（test/wpe/parity-browser.test.ts）、e2e/parity.py が頁に読み込んで window.__parity を読む。
import { parityCases } from "./parity";

(globalThis as unknown as { __parity: Record<string, string> | { error: string } }).__parity = (() => {
  try {
    return parityCases();
  } catch (e) {
    return { error: String((e as Error)?.stack ?? e) };
  }
})();
