// 比べる表の欄の「値が無いわけ」（src/ui/CompareBoard.tsx の cellWhy）。12/13 段1 の完了審査 T-05・U-01（J1 案 1）：比べる表が正本 whyMissing に
// 何を渡すか（項目・時間ごとの記録の状態・時間ごとの項目は時間の行）を、固定の入力で確かめる（板 B の RC01〜RC03 が前は生き残り）。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { cellWhy } from "../../src/ui/CompareBoard";
import { row } from "../support/weather";

const date = "2026-11-10";
const dayRow = row({ date, n: 10, type: "actual", provider: "JMA", max: 15 });
const hour = (n: number, raw: string) => ({ ...row({ date, n, type: "actual", provider: "JMA" }), pressure: null, raw: { pressure: raw } }) as unknown as WeatherRow;
const hoursOf = (raw: string) => Array.from({ length: 24 }, (_, i) => hour(i + 1, raw));
const base = { key: "pressureMin", forecastOnly: false, hourly: true, date, state: "ready" as const, row: dayRow, station: "47893", text: "" };

describe("比べる表：時間ごとの項目（気圧の最低）の無いわけ", () => {
  it("時間ごとの記録が取れなかったら「取得失敗」（時間ごとの記録の状態を渡す。RC01）", () => {
    expect(cellWhy({ ...base, hours: { state: "error", rows: [] } })).toBe("failed");
  });
  it("時間の行が「///」なら「観測値なし」（日の行でなく時間の行で決める。RC03）", () => {
    expect(cellWhy({ ...base, hours: { state: "ready", rows: hoursOf("///") } })).toBe("unobserved");
  });
  it("時間の行が「×」なら「欠測」", () => {
    expect(cellWhy({ ...base, hours: { state: "ready", rows: hoursOf("×") } })).toBe("absent");
  });
});

describe("比べる表：値を出せる欄と、日の項目", () => {
  it("値の文字がある欄は無いわけを出さない", () => {
    expect(cellWhy({ ...base, text: "1012.3", hours: { state: "ready", rows: hoursOf("1012.3") } })).toBeNull();
  });
  it("日の項目（最高）は日の行の「×」で「欠測」（無いわけを決める。RC02）", () => {
    const r = { ...dayRow, max: null, raw: { max: "×" } } as unknown as WeatherRow;
    expect(cellWhy({ ...base, key: "max", hourly: false, row: r, hours: undefined })).toBe("absent");
  });
});
