// 端末のエラーと CSP の違反の報告（worker/src/clientErrors.ts、11/29 レビュー）。
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cleanMessage, clientErrorPlaces, cspLast7Days, handleClientReport } from "../worker/src/clientErrors";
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

describe("起きた所（画面・前か裏か・版、12/25）", () => {
  it("点検の数：同じ所・同じ名前をまとめ、文言は出さない。形の合わない物は other", async () => {
    const db = d1();
    const now = Date.parse("2026-12-25T10:00:00Z");
    const send = (place: string, message: string, at = now) => handleClientReport(post("/api/client-error", { kind: "rejection", place, message }), db, at);
    const here = "promise today/koyomi-sheet back BM-vAWnN"; // 端末の形は test/data/client-where.test.ts
    await send(here, "AbortError: AbortError");
    await send(here, "AbortError: secret text");
    await send("promise buy at spam.example", "Visit spam.example: now");
    await send(here, "TypeError: old", now - 25 * 3_600_000);
    const got = await clientErrorPlaces(db, now);
    expect(got).toEqual([
      { kind: "rejection", place: "promise today/koyomi-sheet back BM-vAWnN", name: "AbortError", n: 2 },
      { kind: "rejection", place: "other", name: "other", n: 1 },
    ]);
  });
});

describe("CSP の違反の 7 日分（強制モードへ移る判断の材料、wpe-12）", () => {
  it("日・指示・止めた先ごとに数える。CSP 以外と 7 日より前は入れない", async () => {
    const db = d1();
    const at = (iso: string) => Date.parse(iso);
    const csp = (dir: string, uri: string, when: string) => handleClientReport(post("/api/csp-report", { "csp-report": { "effective-directive": dir, "blocked-uri": uri } }, "application/csp-report"), db, at(when));
    await csp("img-src", "https://a.test/x.png", "2026-12-01T01:00:00Z");
    await csp("img-src", "https://a.test/y.png", "2026-12-01T02:00:00Z");
    await csp("connect-src", "https://b.test/api", "2026-12-02T03:00:00Z");
    await csp("script-src", "inline", "2026-12-02T04:00:00Z");
    await handleClientReport(post("/api/client-error", { kind: "render", message: "x" }), db, at("2026-12-02T04:00:00Z"));
    const now = at("2026-12-02T06:00:00Z");
    expect(await cspLast7Days(db, now)).toEqual([
      { day: "2026-12-02", directive: "connect-src", blocked: "https://b.test", n: 1 },
      { day: "2026-12-02", directive: "script-src", blocked: "inline", n: 1 },
      { day: "2026-12-01", directive: "img-src", blocked: "https://a.test", n: 2 },
    ]);
    // 8 日たてば数えない（記録も 7 日で消える）
    expect(await cspLast7Days(db, at("2026-12-09T03:00:01Z"))).toEqual([{ day: "2026-12-02", directive: "script-src", blocked: "inline", n: 1 }]);
  });

  it("どのファイルから来たか（source-file）は場所だけを残し、止めた先と分けて数える（12/7、eval の出どころ）", async () => {
    const db = d1();
    const at = (iso: string) => Date.parse(iso);
    const csp = (body: Record<string, unknown>) => handleClientReport(post("/api/csp-report", { "csp-report": body }, "application/csp-report"), db, at("2026-12-07T01:00:00Z"));
    await csp({ "effective-directive": "script-src", "blocked-uri": "eval", "source-file": "chrome-extension://abcdef/content.js" });
    await csp({ "effective-directive": "script-src", "blocked-uri": "eval", "source-file": "https://example.test/a/b.js?x=1" });
    await csp({ "effective-directive": "img-src", "blocked-uri": "https://www.data.jma.go.jp/yoho/x.png" });
    expect(db.raw.prepare("SELECT message FROM client_errors ORDER BY rowid").all()).toEqual([
      { message: "script-src eval ← chrome-extension" },
      { message: "script-src eval ← https://example.test" },
      { message: "img-src https://www.data.jma.go.jp" },
    ]);
    // 同じ件数の行の順番は決まっていないので、並べ替えて比べる
    const rows = (await cspLast7Days(db, at("2026-12-07T02:00:00Z"))).sort((x, y) => `${x.directive}${x.from ?? ""}`.localeCompare(`${y.directive}${y.from ?? ""}`));
    expect(rows).toEqual([
      { day: "2026-12-07", directive: "img-src", blocked: "https://www.data.jma.go.jp", n: 1 },
      { day: "2026-12-07", directive: "script-src", blocked: "eval", from: "chrome-extension", n: 1 },
      { day: "2026-12-07", directive: "script-src", blocked: "eval", from: "https://example.test", n: 1 },
    ]);
  });
});

describe("安全のためのヘッダー（public/_headers）", () => {
  it("どのページにも nosniff・埋め込みの禁止・止めるモードの CSP（12/14 wpe-12。違反は今も報告する）", () => {
    const h = readFileSync("public/_headers", "utf8");
    const all = h.slice(h.indexOf("\n/*\n"));
    for (const k of ["X-Content-Type-Options: nosniff", "X-Frame-Options: DENY", "Referrer-Policy:", "  Content-Security-Policy: ", "report-uri /api/csp-report", "camera=(self)"]) expect(all).toContain(k);
    expect(all).not.toContain("Content-Security-Policy-Report-Only:");
  });
});
