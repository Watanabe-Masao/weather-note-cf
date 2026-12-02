// ブラウザでの演算の一致（R5-06・V15-2-04）の準備：Node の答えと、ブラウザに読ませる1つのファイルを書き出す。
// WPE_PARITY_OUT（書き出す先）があるときだけ走る。CI の「parity (browsers)」が、このあと e2e/parity.py で Chromium・WebKit の答えと比べる。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { describe, expect, it } from "vitest";
import { parityCases } from "./parity";

const OUT = process.env.WPE_PARITY_OUT;

describe("ブラウザでの演算の一致の準備（R5-06）", () => {
  it("ブラウザ用のファイルは、Node の物（node:）を使わずにまとまる", async () => {
    const r = await build({ entryPoints: [join(__dirname, "parity-browser.ts")], bundle: true, format: "iife", platform: "browser", target: "es2022", write: false, logLevel: "silent" });
    expect(r.errors).toEqual([]);
    const js = r.outputFiles[0].text;
    expect(js).not.toMatch(/require\("node:/);
    if (OUT) {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(join(OUT, "parity.js"), js);
      writeFileSync(join(OUT, "node.json"), JSON.stringify(parityCases()));
    }
  }, 60_000);
});
