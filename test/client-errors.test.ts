// 端末のエラーと CSP の違反の報告（worker/src/clientErrors.ts、11/29 レビュー）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cleanMessage, handleClientReport } from "../worker/src/clientErrors";
import { d1 } from "./d1";

const post = (path: string, body: unknown, type = "application/json") =>
  new Request(`https://wn.test${path}`, { method: "POST", headers: { "Content-Type": type }, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("端末のエラーの報告", () => {
  it("1 行目の 200 字だけ。メールアドレスと URL の問い合わせは落とす", () => {
    expect(cleanMessage("TypeError: x is undefined\n    at foo (app.js:1:2)")).toBe("TypeError: x is undefined");
    expect(cleanMessage("failed for someone@example.com at https://a.test/p?token=abc#x")).toBe("failed for (mail) at https://a.test/p");
    expect(cleanMessage("a".repeat(500))).toHaveLength(200);
  });

  it("描画の失敗を数え、種類の分からないものは error に。だれでも送れるので 10 分に 60 件まで", async () => {
    const db = d1();
    const now = Date.parse("2026-11-29T10:00:00Z");
    expect((await handleClientReport(post("/api/client-error", { kind: "render", place: "app", message: "TypeError: boom" }), db, now)).status).toBe(204);
    await handleClientReport(post("/api/client-error", { kind: "???", message: "x" }), db, now);
    expect(db.raw.prepare("SELECT kind, place, message FROM client_errors ORDER BY rowid").all()).toEqual([
      { kind: "render", place: "app", message: "TypeError: boom" },
      { kind: "error", place: "app", message: "x" },
    ]);
    for (let i = 0; i < 70; i++) await handleClientReport(post("/api/client-error", { message: `m${i}` }), db, now);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM client_errors").get()).toEqual({ n: 60 });
    // 壊れた中身・GET は書かない
    expect((await handleClientReport(post("/api/client-error", "not json"), db, now + 3_600_000)).status).toBe(204);
    expect((await handleClientReport(new Request("https://wn.test/api/client-error"), db, now)).status).toBe(405);
  });

  it("CSP の違反は、指示と止めた先の origin だけ", async () => {
    const db = d1();
    await handleClientReport(post("/api/csp-report", { "csp-report": { "violated-directive": "img-src", "blocked-uri": "https://evil.test/x.png?u=1" } }, "application/csp-report"), db);
    expect(db.raw.prepare("SELECT kind, place, message FROM client_errors").all()).toEqual([{ kind: "csp", place: "img-src", message: "img-src https://evil.test" }]);
  });
});

describe("安全のためのヘッダー（public/_headers）", () => {
  it("どのページにも nosniff・埋め込みの禁止・報告だけの CSP", () => {
    const h = readFileSync("public/_headers", "utf8");
    const all = h.slice(h.indexOf("\n/*\n"));
    for (const k of ["X-Content-Type-Options: nosniff", "X-Frame-Options: DENY", "Referrer-Policy:", "Content-Security-Policy-Report-Only:", "report-uri /api/csp-report", "camera=(self)"]) expect(all).toContain(k);
  });
});
