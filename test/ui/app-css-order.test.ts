// アプリ全体の見た目（src/styles.css）は、styles/ のファイルを当たる順に並べるだけの物。同じ強さの決まりは後ろが勝つので、抜け・重なり・並びの入れ替わりは崩れになる。
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { APP_CSS_FILES } from "../support/appCss";

it("styles/ のファイルは、番号の順に 1 回ずつ全部読む", () => {
  expect(APP_CSS_FILES).toEqual(readdirSync("src/styles").sort().map((f) => `src/styles/${f}`));
});
it("styles.css には、並びと説明のほかに決まりを書かない", () => {
  const rest = readFileSync("src/styles.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^@import "[^"]+";/gm, "");
  expect(rest.trim()).toBe("");
});
