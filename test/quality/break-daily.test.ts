// 毎日の壊して確かめる確認（.github/workflows/break-check.yml）のまとめ：気づけていない物を見落とさないか、台帳を全部回すか。
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { dailyOf, dailyReport } from "../../scripts/break-check-lib.mjs";

const L = (name: string, ms: { id: string; expectVerdict?: string }[]) => ({ name, ledger: { rules: [{ id: "R", mutations: ms.map((m) => ({ why: `${m.id} の壊し方`, ...m })) }] } });
const R = (vs: Record<string, string>, o = {}) => ({ only: false, restoredAndGreen: true, results: Object.entries(vs).map(([mutation, verdict]) => ({ mutation, verdict })), ...o });
const ids = (x: { failed: { ledger: string; id: string; verdict: string }[] }) => x.failed.map((f) => `${f.ledger}/${f.id}/${f.verdict}`);

describe("毎日の壊して確かめる確認のまとめ", () => {
  const two = [L("day", [{ id: "A" }, { id: "B" }])];
  it("全部「守られている」なら 0 件。1 つでも違えば、その判定で出す", () => {
    expect(dailyOf(two, { day: R({ A: "守られている", B: "守られている" }) })).toEqual({ total: 2, failed: [] });
    expect(ids(dailyOf(two, { day: R({ A: "守られている", B: "無効な検出" }) }))).toEqual(["day/B/無効な検出"]);
  });
  it("結果が無い台帳・一部だけの結果・結果に無い壊し方は「確かめられなかった」", () => {
    expect(ids(dailyOf(two, {}))).toEqual(["day/（全部）/確かめられなかった"]);
    expect(ids(dailyOf(two, { day: R({ A: "守られている" }, { only: true }) }))).toEqual(["day/（全部）/確かめられなかった"]);
    expect(ids(dailyOf(two, { day: R({ A: "守られている" }) }))).toEqual(["day/B/確かめられなかった"]);
  });
  it("戻しても通らなければ出す", () => {
    expect(ids(dailyOf(two, { day: R({ A: "守られている", B: "守られている" }, { restoredAndGreen: false, afterFail: ["x"] }) }))).toEqual(["day/（全部）/戻しても通らない"]);
  });
  it("負の対照は、出るはずの判定と違うときだけ出す（「守られている」になったら出す）", () => {
    const neg = [L("negative", [{ id: "N", expectVerdict: "無効な検出" }])];
    expect(dailyOf(neg, { negative: R({ N: "無効な検出" }) }).failed).toEqual([]);
    expect(ids(dailyOf(neg, { negative: R({ N: "守られている" }) }))).toEqual(["negative/N/守られている"]);
  });
  it("知らせの表は、壊し方の文の縦棒で崩れない", () => {
    const md = dailyReport({ total: 1, failed: [{ ledger: "day", id: "A", verdict: "無効な検出", why: "a|b" }] }, { sha: "abc", url: "u" });
    expect(md).toContain("| day | A | 無効な検出 | a\\|b |");
  });
  it("workflow は、台帳を全部回す（足した台帳を書き忘れない）", () => {
    const names = readdirSync("test/quality/rules").filter((f) => f.endsWith(".json") && !f.endsWith(".result.json")).map((f) => f.slice(0, -5)).sort();
    const listed = /ledger: \[(.+)\]/.exec(readFileSync(".github/workflows/break-check.yml", "utf8"))?.[1].split(", ").sort();
    expect(listed).toEqual(names);
  });
});
