// 画面側から取りに行く場所の見張り（外部レビュー第2回 6 章・段階4）。くわしくは frontOutbound.ts。
// わざと壊した入力で止まることも確かめる（Worker 側の ①⑦ と同じ考え方）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ratchet } from "./calcSites";
import { allFrontSites, cspOutside, frontCounts, type FrontListed, frontSitesIn, routeKnown, sameOrigin, toOf, workerRoutes } from "./frontOutbound";

const LIST = join(__dirname, "outbound-front.json");
const listed = (): Record<string, FrontListed> => JSON.parse(readFileSync(LIST, "utf8"));
const read = (p: string) => readFileSync(p, "utf8");

/** 今の場所と、一覧と、Worker の道で、見張りの結果を出す（空の並びならよい）。 */
function verdict(now: Record<string, number>, list = listed(), routes = workerRoutes()) {
  const r = ratchet(list, now);
  const keys = Object.keys(now);
  return {
    added: r.added,
    grown: r.grown,
    // 同じ場所でない行き先（外へ直接）。"(dynamic)" は一覧に理由があるときだけ。
    outside: keys.filter((k) => toOf(k) !== "(dynamic)" && !sameOrigin(toOf(k))),
    dynamicWithoutWhy: keys.filter((k) => toOf(k) === "(dynamic)" && !list[k]?.why),
    // Worker に無い道
    noRoute: keys.filter((k) => toOf(k).startsWith("/api/") && !routeKnown(toOf(k), routes)),
  };
}
const OK = { added: [], grown: [], outside: [], dynamicWithoutWhy: [], noRoute: [] };

describe("画面側から取りに行く場所（段階4：画面側の取得経路）", () => {
  if (process.env.WPE_WRITE)
    it("一覧を書き直す（行き先が (dynamic) の物は、人が why を書く）", () => {
      const old = existsSync(LIST) ? listed() : {};
      const out = Object.fromEntries(Object.entries(frontCounts(allFrontSites())).map(([k, n]) => [k, { ...(old[k] ?? {}), n }]));
      writeFileSync(LIST, `${JSON.stringify(out, null, 2)}\n`);
    });

  it("一覧に無い場所・数が増えた場所・外へ直接・理由の無い (dynamic)・Worker に無い道が無い", () => {
    const msg =
      "画面から取りに行く場所が変わった。気象の値は Worker を通して取る（画面から外へ直接取りに行かない）。WPE_WRITE=1 で test/wpe/outbound-front.json を書き直し、行き先が (dynamic) なら why を書く";
    expect(verdict(frontCounts(allFrontSites())), msg).toEqual(OK);
  });

  it("一覧の行き先は、どれも同じ場所か (dynamic)（外の行き先を一覧で許さない）", () => {
    for (const k of Object.keys(listed())) expect(toOf(k) === "(dynamic)" || sameOrigin(toOf(k)), k).toBe(true);
  });

  it("CSP（public/_headers）は、取りに行く先・絵・スクリプトを自分だけに保つ", () => {
    expect(cspOutside(read("public/_headers"))).toEqual([]);
  });

  it("Worker の道は、アカウントの道も含めて読めている", () => {
    const routes = workerRoutes();
    for (const r of ["/api/rain-now", "/api/sun", "/api/rain-tile/", "/api/me/photos"]) expect(routes, r).toContain(r);
  });

  describe("わざと壊すと止まる", () => {
    const now = () => frontCounts(allFrontSites());

    it("A 画面から外の気象 API へ直接取りに行く", () => {
      const text = `${read("src/data/air.ts")}\nexport const quick = () => fetch("https://api.open-meteo.com/v1/forecast?latitude=33.5");\n`;
      const v = verdict({ ...now(), ...frontCounts(frontSitesIn("src/data/air.ts", text)) });
      expect(v.added).toEqual(["src/data/air.ts#quick:fetch:https://api.open-meteo.com/v1/forecast"]);
      expect(v.outside).toEqual(["src/data/air.ts#quick:fetch:https://api.open-meteo.com/v1/forecast"]);
    });

    it("B 定数に入れた外の URL から取りに行く（定数を行き先に直す）", () => {
      const text = `${read("src/data/sun.ts")}\nconst SUN_API = "https://api.sunrise-sunset.org/json";\nexport const quick2 = () => fetch(SUN_API);\n`;
      expect(verdict({ ...now(), ...frontCounts(frontSitesIn("src/data/sun.ts", text)) }).outside).toEqual(["src/data/sun.ts#quick2:fetch:https://api.sunrise-sunset.org/json"]);
    });

    it("C Worker に無い道へ取りに行く", () => {
      const text = `${read("src/data/normals.ts")}\nexport const quick3 = (s: string) => fetch(\`/api/cloud-cover?station=\${s}\`);\n`;
      expect(verdict({ ...now(), ...frontCounts(frontSitesIn("src/data/normals.ts", text)) }).noRoute).toEqual(["src/data/normals.ts#quick3:fetch:/api/cloud-cover"]);
    });

    it("D 行き先の分からない取得を足す", () => {
      const text = `${read("src/data/normals.ts")}\nexport const quick4 = (u: string) => new EventSource(u);\n`;
      const v = verdict({ ...now(), ...frontCounts(frontSitesIn("src/data/normals.ts", text)) });
      expect(v.added).toEqual(["src/data/normals.ts#quick4:sse:(dynamic)"]);
      expect(v.dynamicWithoutWhy).toEqual(["src/data/normals.ts#quick4:sse:(dynamic)"]);
      // 今ある (dynamic) は、どれも一覧に理由がある
      expect(verdict(now()).dynamicWithoutWhy).toEqual([]);
    });

    it("E 同じ関数でもう1回取りに行く（数が増える）", () => {
      const text = read("src/data/monthForecast.ts").replace("fetch(`/api/month-forecast", 'fetch("/api/month-forecast") && fetch(`/api/month-forecast');
      expect(verdict({ ...now(), ...frontCounts(frontSitesIn("src/data/monthForecast.ts", text)) }).grown).toEqual(["src/data/monthForecast.ts#fetchIt:fetch:/api/month-forecast"]);
    });

    it("F CSP に外の取りに行く先を足す", () => {
      const h = read("public/_headers").replace("connect-src 'self'", "connect-src 'self' https://api.open-meteo.com");
      expect(cspOutside(h)).toEqual(["connect-src https://api.open-meteo.com"]);
    });
  });
});
