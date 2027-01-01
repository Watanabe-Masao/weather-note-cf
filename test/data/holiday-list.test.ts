// 祝日の一覧を内閣府の CSV から作り直す道具（scripts/holidays.mjs）。
// 想定する故障：壊れた・途中で切れた CSV を「祝日が消えた」と読む／変わった日を知らせない／表の外まで書き換える。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い台本
import { diff, missingYear, notice, parseCsv, readTable, writeTable } from "../../scripts/holidays.mjs";
import { HOLIDAYS } from "../../shared/holidays";

const SRC = readFileSync(new URL("../../shared/holidays.ts", import.meta.url), "utf8");
// 見出し（Shift_JIS）：国民の祝日・休日月日,国民の祝日・休日名称
const HEAD = Buffer.from("8d9196af82cc8f6a93fa81458b7893fa8c8e93fa2c8d9196af82cc8f6a93fa81458b7893fa96bc8fcc", "hex");
const GANJITSU = Buffer.from("8cb393fa", "hex"); // 元日
const line = (date: string) => Buffer.concat([Buffer.from(`\r\n${date},`), GANJITSU]);
const csv = (...dates: string[]) => Buffer.concat([HEAD, ...dates.map(line), Buffer.from("\r\n")]);

describe("内閣府の CSV を読む", () => {
  it("Shift_JIS の日付と名前を読む", () => {
    expect(parseCsv(csv("1955/1/1", "1956/1/1"))).toEqual([["1955-01-01", "元日"], ["1956-01-01", "元日"]]);
  });
  it("形の違う物は、変わりなしにも祝日なしにもせず落とす", () => {
    expect(() => parseCsv(Buffer.from("<!DOCTYPE html><title>404</title>"))).toThrow("見出し");
    expect(() => parseCsv(HEAD)).toThrow();
    expect(() => parseCsv(csv("1955/2/30"))).toThrow("読めない行");
    expect(() => parseCsv(csv("1955/1/1", "1957/1/1"))).toThrow("1956年が無い");
    expect(() => parseCsv(csv("1956/1/1"))).toThrow("1955年が無い");
    expect(() => parseCsv(csv("1955/1/1", "1955/1/1"))).toThrow("順");
  });
});

describe("アプリの一覧を直す", () => {
  const now = readTable(SRC) as [string, string][];
  it("今の表を全部読み、同じ中身なら1字も変えない", () => {
    expect(Object.fromEntries(now)).toEqual(HOLIDAYS);
    expect(writeTable(SRC, now)).toBe(SRC);
  });
  it("足した年だけが変わり、表のほかの所は残る", () => {
    const text = writeTable(SRC, [...now, ["2099-01-01", "元日"]]);
    expect(text.replace('  "2099-01-01": "元日",\n', "")).toBe(SRC);
  });
});

describe("知らせ", () => {
  const a = [["2026-01-01", "元日"], ["2027-01-01", "元日"], ["2027-10-11", "体育の日"]];
  const b = [["2026-01-01", "元日"], ["2027-10-11", "スポーツの日"], ["2028-01-01", "元日"]];
  it("増えた・消えた・名前の変わった日を全部言い、過ぎた日の変わりは別に言う", () => {
    const text = notice(diff(a, b), null, "2027-02-05");
    for (const s of ["3 件", "| 増えた | 2028-01-01 | 元日 |", "| 消えた | 2027-01-01 | 元日 |", "体育の日 → スポーツの日", "過ぎた日が 1 件"]) expect(text).toContain(s);
  });
  it("違いが無ければ何も言わない", () => {
    expect(notice(diff(a, a), null, "2027-02-05")).toBe("");
  });
  it("来年の分が無いことは、3月から知らせる", () => {
    expect(missingYear(a, "2027-02-28")).toBeNull();
    expect(missingYear(a, "2027-03-01")).toBe(2028);
    expect(missingYear(b, "2027-03-01")).toBeNull();
    expect(notice(diff(a, a), 2028, "2027-03-01")).toContain("2028年の祝日が、内閣府の一覧にまだありません");
  });
});
