// docs/wpe-research-rules.md 3章：期間とデータ利用の制御（要素ごと・日ごと、読み込む段階で）。Phase 3 外部レビュー R3-10・R3-11、工程D 最終審査。
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { allowedOn, assertComplete, assertCounts, daysBetween, loadDays, readApproval } from "../../research/wpe-common/access";

const TUNING = { humidity: { from: "2016-01-01", to: "2022-12-31" }, temp: { from: "2016-01-01", to: "2022-12-31" } };
const APPROVAL = { stage: "S3", elements: { humidity: { from: "2023-01-01", to: "2025-12-31" } }, fixed: "0b275ef4", approvedBy: "渡辺さん", approvedAt: "2026-12-10" };

describe("使ってよい日（要素ごと・日ごと）", () => {
  it("調整の期間はいつでも。評価の期間は承認の印にある要素・期間だけ", () => {
    expect(allowedOn("humidity", "2022-12-31", TUNING)).toBe(true);
    expect(allowedOn("humidity", "2023-01-01", TUNING)).toBe(false);
    expect(allowedOn("humidity", "2023-01-01", TUNING, APPROVAL)).toBe(true);
    expect(allowedOn("temp", "2023-01-01", TUNING, APPROVAL)).toBe(false); // 印に無い要素
    expect(allowedOn("humidity", "2026-01-01", TUNING, APPROVAL)).toBe(false); // 印の期間の外
    expect(allowedOn("wind", "2018-01-01", TUNING)).toBe(false); // 決めていない要素は使わない
  });
});

describe("承認の印を読む（形が違えば止める）", () => {
  const dir = mkdtempSync(join(tmpdir(), "wpe-access-"));
  const put = (name: string, v: unknown) => (writeFileSync(join(dir, name), JSON.stringify(v)), join(dir, name));
  it("正しい印は読める", () => expect(readApproval(put("ok.json", APPROVAL)).elements.humidity.to).toBe("2025-12-31"));
  it("固定のコミットが無い・日付の形が違う・始まりが終わりより後なら止める", () => {
    expect(() => readApproval(put("a.json", { ...APPROVAL, fixed: "" }))).toThrow();
    expect(() => readApproval(put("b.json", { ...APPROVAL, elements: { humidity: { from: "2023/01/01", to: "2025-12-31" } } }))).toThrow();
    expect(() => readApproval(put("c.json", { ...APPROVAL, elements: { humidity: { from: "2025-01-01", to: "2023-12-31" } } }))).toThrow();
    expect(() => readApproval(put("d.json", { ...APPROVAL, elements: {} }))).toThrow();
  });
});

describe("読み込む段階で断る（R3-10）", () => {
  const dir = mkdtempSync(join(tmpdir(), "wpe-load-"));
  const day = (d: string) => ({ [d]: [{ n: 1, raw: { humidity: "80", temp: "10.0" } }] });
  writeFileSync(join(dir, "kochi-2022.json"), JSON.stringify({ year: 2022, hourly: { ...day("2022-12-31"), ...day("2021-12-31") } }));
  writeFileSync(join(dir, "kochi-2023.json"), "これは開いたら壊れる"); // 使ってよい日が無い年のファイルは開かない
  it("使ってよい日が1日も無い年のファイルは開かない。開いたファイルでも、要素ごとに使ってよい日の値だけを渡す", () => {
    const got = loadDays(dir, { humidity: "humidity" }, TUNING);
    expect([...got.keys()]).toEqual(["2021-12-31", "2022-12-31"]);
    expect(got.get("2022-12-31")![0].raw).toEqual({ humidity: "80" }); // 決めていない欄（temp）は渡さない
  });
});

describe("期間の完全性と数（R3-11・D-04）", () => {
  it("指定した期間から日の一覧を作る（あるファイルから決めない）", () => {
    expect(daysBetween("2024-02-27", "2024-03-01")).toEqual(["2024-02-27", "2024-02-28", "2024-02-29", "2024-03-01"]);
  });
  it("足りない日があれば止める", () => {
    const have = new Map(daysBetween("2020-01-01", "2020-01-05").filter((d) => d !== "2020-01-03").map((d) => [d, []]));
    expect(() => assertComplete(have, "2020-01-01", "2020-01-05")).toThrow(/2020-01-03/);
  });
  it("日数・成り立つ日・判定できない日・版が記録と違えば止める", () => {
    expect(() => assertCounts({ days: 2557, match: 203, unknown: 5, version: "temp.fallSharp@2" }, { days: 2557, match: 203, unknown: 5, version: "temp.fallSharp@2" })).not.toThrow();
    expect(() => assertCounts({ days: 2557, match: 204, unknown: 5, version: "temp.fallSharp@2" }, { days: 2557, match: 203, unknown: 5, version: "temp.fallSharp@2" })).toThrow();
    expect(() => assertCounts({ days: 2557, match: 203, unknown: 5, version: "temp.fallSharp@3" }, { days: 2557, match: 203, unknown: 5, version: "temp.fallSharp@2" })).toThrow();
  });
});
