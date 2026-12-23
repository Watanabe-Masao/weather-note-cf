// 層の決まりの見張り（test/layers）が外されていないことを、別の置き場から見る。
// 見張りだけに任せると、試験の設定で test/layers を外したときに、それを見る決まりも一緒に回らなくなる（12/23、本当のファイルを壊して分かった）。
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { RULES, textLine, violationsOf } from "../layers/rules";
import { realSources, worldOf } from "../layers/world";

it("層の決まりの見張りが、全部そろって回る形になっている", () => {
  const whole = RULES.filter((r) => r.id === "guard.whole");
  expect(whole).toHaveLength(1);
  expect(violationsOf(worldOf(realSources()), whole).map(textLine)).toEqual([]);
});

it("Worker の入口は、見張りが読む worker/src の中にある", () => {
  expect(readFileSync("wrangler.jsonc", "utf8").match(/^\s*"main":.*$/gm)?.map((l) => l.trim())).toEqual(['"main": "worker/src/index.ts",']);
});
