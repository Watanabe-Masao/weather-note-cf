// 暦に無い日付（2026-02-29・2026-04-31）を、インサイトの受け渡しと事例の照らし合わせの入口でも通さない（#762 の続き：同じ不具合の
// 写しが2か所に残っていた。shared/dates.ts の isDay を使う）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("日付の確かめは shared/dates.ts の isDay 1か所", () => {
  it("インサイトの受け渡し・事例の照らし合わせは、自前の日付の確かめを持たない", () => {
    for (const f of ["shared/insights/wire.ts", "worker/src/forecastTypeWatch.ts"]) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/const isDay\s*=/);
      expect(src, f).toMatch(/import \{[^}]*\bisDay\b[^}]*\} from "[^"]*\/dates"/);
    }
  });
});
