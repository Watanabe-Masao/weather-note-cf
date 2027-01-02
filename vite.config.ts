import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { breakSource, PHRASE_FILES } from "./phraseBreaks";

/**
 * Writes the list of every built file (/assets/*) and a version made from it into the service
 * worker (`public/sw.js`, placeholders `__ASSETS__` and `__VERSION__`).
 *  - Every file is cached at install, including the ones the page loads later (the β fitting
 *    worker), so the app works offline in full, not only the first screen.
 *  - 暦の挿絵（候と節気の扉、80 枚で約 5MB）と、空の読みものの挿絵（約 1MB）は入れない（入口の小さい絵 …-thumb.webp は入れる。入れる絵の名前は SW_ART）：全員に全部を配らず、見た 1 枚を sw.js が取っておく
 *    （イベントの日の見出しの絵と同じ考え）。
 *  - Each deploy changes the worker's bytes, so the browser installs the new worker, which caches
 *    the new files and then drops the old ones (no cache that only grows).
 */
const SW_ART = /^(?:moon|toji-culture|[a-z]+-thumb)-/;

function serviceWorkerManifest(): Plugin {
  let outDir = "";
  return {
    name: "weather-note-sw-manifest",
    apply: "build",
    configResolved(c) {
      outDir = c.build.outDir;
    },
    async closeBundle() {
      if (this.environment && this.environment.name !== "client") return;
      const dir = this.environment?.config.build.outDir ?? outDir;
      const sw = join(dir, "sw.js");
      const src = await readFile(sw, "utf8").catch(() => null);
      if (src == null || !src.includes("__ASSETS__")) return;
      const assets = (await readdir(join(dir, "assets"))).filter((f) => !f.endsWith(".webp") || SW_ART.test(f)).sort().map((f) => `/assets/${f}`);
      const version = createHash("sha256").update(assets.join("\n")).digest("hex").slice(0, 12);
      await writeFile(sw, src.replace('"__ASSETS__"', JSON.stringify(assets)).replace("__VERSION__", version));
    },
  };
}

/** 候と節気の話の本文に、文節の切れ目を入れる（phraseBreaks.ts）。 */
function phraseBreaks(): Plugin {
  return {
    name: "weather-note-phrase-breaks",
    enforce: "pre",
    transform(code, id) {
      if (!PHRASE_FILES.test(id.split("?")[0])) return null;
      return { code: breakSource(code), map: null };
    },
  };
}

// 画面に出す文は、どの部品の物も src/ui/phrase/jsx-runtime.ts を通る（文節の切れ目に印を入れる）。React の jsx の入口をここで差し替えるので、部品の側で書き忘れようがない。
const phraseJsx = (file: string) => join(import.meta.dirname, "src/ui/phrase", file);

export default defineConfig({
  resolve: { alias: { "@phrase/jsx-runtime": phraseJsx("jsx-runtime.ts"), "@phrase/jsx-dev-runtime": phraseJsx("jsx-dev-runtime.ts") } },
  plugins: [phraseBreaks(), react({ jsxImportSource: "@phrase" }), cloudflare(), serviceWorkerManifest()],
});
