// Worker の API の道と定時処理の段の一覧（WPE Phase 2・V15-2-01、test/wpe/routes.ts）。
// コードの振り分けの形から作り、一覧（api-routes.json）と比べる。道・段を足す・消すときは WPE_WRITE=1 で書き直す（PR で理由を書く）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { apiRoutes, cronStages, routeOf, routesIn } from "./routes";

const LIST = join(__dirname, "api-routes.json");
type Listed = { routes: string[]; cron: string[] };
const now = (): Listed => ({ routes: apiRoutes().map((r) => `${r.match} ${r.path}`), cron: cronStages() });
const listed = (): Listed => JSON.parse(readFileSync(LIST, "utf8"));

describe("API の道と定時処理の段の一覧（V15-2-01）", () => {
  if (process.env.WPE_WRITE)
    it("一覧を書き直す", () => {
      writeFileSync(LIST, `${JSON.stringify(now(), null, 2)}\n`);
    });

  it("コードの道・段が、一覧と同じ（足した・消したら一覧を書き直して PR に理由を書く）", () => {
    expect(existsSync(LIST)).toBe(true);
    expect(now(), "API の道か定時処理の段が変わった。WPE_WRITE=1 で test/wpe/api-routes.json を書き直す").toEqual(listed());
  });

  it("道として数えるのは振り分けの形だけ：文字があるだけ（コメント・ログ・URL を作る所）は数えない", () => {
    const src = `
      const LINK = "/api/not-a-route";            // 文字だけ
      function f(url: URL) {
        log("/api/also-not");                       // 文字だけ
        if (url.pathname.startsWith("/api/tiles/")) return 1;
        switch (url.pathname) { case "/api/real": return 2; }
        const p = url.pathname;
        if (p === "/api/report") return 3;
      }`;
    expect(routesIn("worker/src/x.ts", src).map((r) => `${r.match} ${r.path}`)).toEqual(["prefix /api/tiles/", "exact /api/real", "exact /api/report"]);
  });

  it("行き先の照合：その道か、頭が合う道。振り分けの入口（accounts の /api/admin/ など）だけでは道があることにしない", () => {
    const routes = apiRoutes();
    expect(routeOf("/api/sun", routes)?.match).toBe("exact");
    expect(routeOf("/api/rain-tile/a/b/1/2/3.png", routes)?.match).toBe("prefix");
    expect(routeOf("/api/me/photos", routes)?.match).toBe("exact");
    expect(routeOf("/api/admin/no-such-thing", routes)).toBeUndefined();
    expect(routeOf("/api/cloud-cover", routes)).toBeUndefined();
  });

  it("定時処理の段は、scheduled の中の stage(…) の名前（並び順）", () => {
    const cron = cronStages();
    expect(cron.slice(0, 3)).toEqual(["notify", "typhoon archive", "typhoon watch"]);
    expect(cron).toContain("warning archive");
    expect(new Set(cron).size).toBe(cron.length);
  });
});
