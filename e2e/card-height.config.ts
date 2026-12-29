// 札の高さの検査（e2e/card_height.py）の材料を作る設定：部品の試験をそのまま走らせ、描いた札の HTML を書き出す。
// 条件の日だけ出る札や、印が重なる日の形は、画面の試験（e2e.py）の作りものの日には出ない。部品の試験は、その形をもう描いている。
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { defineConfig } from "vitest/config";
import base from "../vitest.config.ts";

const ROOT = resolve(import.meta.dirname, "..");
/** 部品を描く試験だけ（ほかの試験は check で走る）。 */
const draws = readdirSync(join(ROOT, "test"), { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".test.ts") && /support\/renderPart|react-dom\/server/.test(readFileSync(join(ROOT, "test", f), "utf8")))
  .map((f) => `test/${f}`);

export default defineConfig({
  ...base,
  root: ROOT,
  resolve: { alias: [{ find: /^react-dom\/server$/, replacement: join(ROOT, "test/support/serverDump.ts") }] },
  test: { ...base.test, include: draws },
});
