// 毎日の壊して確かめる確認（.github/workflows/break-check.yml）のまとめ：気づけていない物を見落とさないか、台帳を全部回すか。
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { dailyOf, dailyReport } from "../../scripts/break-check-lib.mjs";

const L = (name: string, ms: { id: string; expectVerdict?: string }[], o = {}) => ({ name, ledger: { ...o, rules: [{ id: "R", mutations: ms.map((m) => ({ why: `${m.id} の壊し方`, ...m })) }] } });
const R = (vs: Record<string, string>, o = {}) => ({ only: false, restoredAndGreen: true, areaVerdict: "済み", results: Object.entries(vs).map(([mutation, verdict]) => ({ rule: "R", mutation, verdict })), ...o });
const ids = (x: { failed: { ledger: string; id: string; verdict: string }[] }) => x.failed.map((f) => `${f.ledger}/${f.id}/${f.verdict}`);

describe("毎日の壊して確かめる確認のまとめ", () => {
  const two = [L("day", [{ id: "A" }, { id: "B" }])];
  it("全部「守られている」なら 0 件。1 つでも違えば、その判定で出す", () => {
    expect(dailyOf(two, { day: R({ A: "守られている", B: "守られている" }) })).toEqual({ total: 2, negative: 0, failed: [] });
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
  it("同じ壊し方の結果が 2 つある・別の決まりの結果しか無いときは「確かめられなかった」", () => {
    const one = [L("day", [{ id: "A" }])];
    const r = (rule: string, verdict: string) => ({ rule, mutation: "A", verdict });
    expect(ids(dailyOf(one, { day: R({}, { results: [r("R", "守られている"), r("R", "無効な検出")] }) }))).toEqual(["day/A/確かめられなかった"]);
    expect(ids(dailyOf(one, { day: R({}, { results: [r("R0", "守られている")] }) }))).toEqual(["day/A/確かめられなかった"]);
  });
  it("壊し方が全部守られていても、台帳の判定が済んでいなければ出す（壊し方の無い必須の決まりなど）。未確認の引き継ぎだけなら出さない", () => {
    const all = { A: "守られている", B: "守られている" };
    const f = dailyOf(two, { day: R(all, { areaVerdict: "済んでいない", areaWhy: "R2（壊し方 0）" }) }).failed;
    expect(f).toEqual([{ ledger: "day", id: "（全部）", verdict: "済んでいない", why: "R2（壊し方 0）" }]);
    expect(ids(dailyOf(two, { day: R(all, { areaVerdict: undefined }) })), "判定を書く前に止まった").toEqual(["day/（全部）/確かめられなかった"]);
    expect(dailyOf(two, { day: R(all, { areaVerdict: "範囲の中で済み" }) }).failed).toEqual([]);
  });
  it("負の対照は、出るはずの判定と違うときだけ出す（「守られている」になったら出す）", () => {
    const neg = [L("negative", [{ id: "N", expectVerdict: "無効な検出" }], { purpose: "negative" })];
    expect(dailyOf(neg, { negative: R({ N: "無効な検出" }, { areaVerdict: "期待どおり" }) }).failed).toEqual([]);
    expect(ids(dailyOf(neg, { negative: R({ N: "守られている" }) }))).toEqual(["negative/N/守られている"]);
  });
  it("知らせの表は、壊し方の文の縦棒で崩れない", () => {
    const md = dailyReport({ total: 1, negative: 0, failed: [{ ledger: "day", id: "A", verdict: "無効な検出", why: "a|b" }] }, { sha: "abc", url: "u" });
    expect(md).toContain("| day | A | 無効な検出 | a\\|b |");
  });
  it("知らせは、判定の確かめ（負の対照）を、守られている数に入れない", () => {
    expect(dailyReport({ total: 10, negative: 3, failed: [] }, { sha: "abc", url: "u" })).toContain("：7 件すべて、壊すと狙った試験が気づいた。判定の確かめ 3 件も、期待どおりの判定になった");
  });
  it("workflow は、台帳を全部回す（足した台帳を書き忘れない）", () => {
    const names = readdirSync("test/quality/rules").filter((f) => f.endsWith(".json") && !f.endsWith(".result.json")).map((f) => f.slice(0, -5)).sort();
    const listed = /ledger: \[(.+)\]/.exec(readFileSync(".github/workflows/break-check.yml", "utf8"))?.[1].split(", ").sort();
    expect(listed).toEqual(names);
  });
});
