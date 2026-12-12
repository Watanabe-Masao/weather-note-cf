// break-check の判定の部品（scripts/break-check-lib.mjs）：落ちた知らせの「受け取った側」だけを返す（12/13 完了審査 T-01・Q1）。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { receivedOf } from "../../scripts/break-check-lib.mjs";

describe("受け取った側だけを返す", () => {
  it("文字の toMatch：期待の正規表現の中の文字は返さない（板 B の実演の形）", () => {
    expect(receivedOf(["AssertionError: expected '月 12.00 （5日中4日）' to match /月 \\S* ?1[0-6]\\.0 （5日中4日）/"])).toEqual(["月 12.00 （5日中4日）"]);
  });
  it("toBe・not.toMatch・数・undefined", () => {
    expect(receivedOf(["AssertionError: expected '12.0' to be '12.0（4日中3日）' // Object.is equality"])).toEqual(["12.0"]);
    expect(receivedOf(["AssertionError: expected '12.0（5日中4日）' not to match /\\d+\\.\\d/"])).toEqual(["12.0（5日中4日）"]);
    expect(receivedOf(["AssertionError: expected 365 to be close to 385, received difference is 20"])).toEqual(["365"]);
    expect(receivedOf(["AssertionError: expected undefined to be '…'"])).toEqual(["undefined"]);
  });
  it("自分で投げた知らせは全文（呼び出しの跡を除く）", () => {
    expect(receivedOf(["Error: 最高は資料不足のはずが 12.3\n    at foo (x.ts:1:1)"])).toEqual(["Error: 最高は資料不足のはずが 12.3"]);
  });
});
