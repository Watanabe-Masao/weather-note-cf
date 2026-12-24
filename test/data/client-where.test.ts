// @vitest-environment jsdom
// 端末のエラーに添える「起きた所」（src/clientErrors.ts whereNow、2026-12-25）。点検の側の形は test/client-errors.test.ts。
import { afterEach, describe, expect, it, vi } from "vitest";
import { whereNow } from "../../src/clientErrors";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});
const draw = (page: string, ...sheets: string[]) => {
  document.body.innerHTML = `<div class="app" data-page="${page}"></div>${sheets.map((c) => `<div class="${c}"></div>`).join("")}`;
};
const back = () => vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");

describe("起きた所", () => {
  it("画面・いちばん手前のシート・前か裏か・版", () => {
    draw("today");
    expect(whereNow(document, "BM-vAWnN")).toBe("today front BM-vAWnN");
    draw("compare", "msheet fit");
    expect(whereNow(document, "x1")).toBe("compare/sheet front x1");
    draw("today", "msheet fit event-sheet", "moon-story ready");
    expect(whereNow(document, "x1")).toBe("today/moon-story front x1");
    back();
    draw("single", "msheet fit sun-sheet", "msheet tall moon-sheet dragging");
    expect(whereNow(document, "x1")).toBe("single/moon-sheet back x1");
  });

  it("画面が描けていないとき・開発のサーバーでも、投げない", () => {
    expect(whereNow(document, "開発版")).toBe("- front dev");
    expect(whereNow(undefined, "x1")).toBe("- front x1");
  });
});
