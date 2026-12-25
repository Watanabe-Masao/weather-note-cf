// 画面側から取りに行く場所の見張り（外部レビュー第2回 6 章・段階4）。くわしくは frontOutbound.ts。
// わざと壊した入力で止まることも確かめる（Worker 側の ①⑦ と同じ考え方）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rewriteList, unexplainedGrowth } from "../support/ratchetWhy";
import { ratchet } from "./calcSites";
import { allFrontSites, cspViolations, FRONT_ROOTS, frontCounts, type FrontListed, frontSitesIn, sameOrigin, toOf } from "./frontOutbound";
import { type ApiRoute, apiRoutes, routeOf } from "./routes";

const LIST = join(__dirname, "outbound-front.json");
const listed = (): Record<string, FrontListed> => JSON.parse(readFileSync(LIST, "utf8"));
const read = (p: string) => readFileSync(p, "utf8");

/** 今の場所と、一覧と、Worker の道で、見張りの結果を出す（空の並びならよい）。 */
// 構文木を読むのは重い（src・shared・worker/src の全ファイル）。1回だけ読んで使い回す（main の CI で 5 秒を超えた：12/2）。
// Worker の道は、振り分けの形から作った一覧（test/wpe/routes.ts、Phase 2・V15-2-01）を正本にする（第5回：文字があるだけでは道と言えない）。
let routesCache: ApiRoute[] | undefined;
const routesOnce = () => (routesCache ??= apiRoutes());
let countsCache: Record<string, number> | undefined;
const countsOnce = () => (countsCache ??= frontCounts(allFrontSites()));

function verdict(now: Record<string, number>, list = listed(), routes = routesOnce()) {
  const r = ratchet(list, now);
  const keys = Object.keys(now);
  return {
    added: r.added,
    grown: r.grown,
    // 同じ場所でない行き先（外へ直接）。"(dynamic)" は一覧に理由があるときだけ。
    outside: keys.filter((k) => !UNKNOWN.has(toOf(k)) && !sameOrigin(toOf(k))),
    dynamicWithoutWhy: keys.filter((k) => UNKNOWN.has(toOf(k)) && !list[k]?.why),
    // Worker に無い道
    noRoute: keys.filter((k) => toOf(k).startsWith("/api/") && !routeOf(toOf(k), routes)),
  };
}
/** 行き先の分からない物（行き先の分からない取得と、fetch の別名・渡し）。一覧に理由があるときだけ許す。 */
const UNKNOWN = new Set(["(dynamic)", "(alias)"]);
const OK = { added: [], grown: [], outside: [], dynamicWithoutWhy: [], noRoute: [] };

describe("画面側から取りに行く場所（段階4：画面側の取得経路）", { timeout: 30_000 }, () => {
  if (process.env.WPE_WRITE)
    it("一覧を書き直す（行き先が (dynamic) の物は、人が why を書く）", () => {
      const old = existsSync(LIST) ? listed() : {};
      const out = rewriteList<FrontListed>(old, frontCounts(allFrontSites()), (_, n) => ({ n }));
      writeFileSync(LIST, `${JSON.stringify(out, null, 2)}\n`);
    });

  it("一覧に無い場所・数が増えた場所・外へ直接・理由の無い (dynamic)・Worker に無い道が無い", () => {
    const msg =
      "画面から取りに行く場所が変わった。気象の値は Worker を通して取る（画面から外へ直接取りに行かない）。WPE_WRITE=1 で test/wpe/outbound-front.json を書き直し、行き先が (dynamic) なら why を書く";
    expect(verdict(countsOnce()), msg).toEqual(OK);
  });

  it("増えた場所には新しいわけを書く（前のわけのまま通さない）", () => {
    expect(unexplainedGrowth(listed())).toEqual([]);
  });

  it("一覧の行き先は、どれも同じ場所か (dynamic)（外の行き先を一覧で許さない）", () => {
    for (const k of Object.keys(listed())) expect(UNKNOWN.has(toOf(k)) || sameOrigin(toOf(k)), k).toBe(true);
  });

  it("CSP（public/_headers）は、どのモードの行も、ディレクティブごとの決まった許可値だけ（必要なディレクティブがそろう）", () => {
    expect(cspViolations(read("public/_headers"))).toEqual([]);
  });

  it("Worker の道は、アカウントの道も含めて読めている", () => {
    const routes = routesOnce();
    for (const r of ["/api/rain-now", "/api/sun", "/api/rain-tile/x", "/api/me/photos"]) expect(routeOf(r, routes), r).toBeTruthy();
  });

  describe("わざと壊すと止まる", () => {
    const now = () => ({ ...countsOnce() });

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
      expect(cspViolations(h)).toEqual(["Content-Security-Policy：connect-src https://api.open-meteo.com"]);
    });

    it("G window.fetch・globalThis.fetch・self.fetch・new window.WebSocket でも見つける", () => {
      const text = `${read("src/data/normals.ts")}
export const w1 = () => window.fetch("https://a.example.test/x");
export const w2 = () => globalThis.fetch("https://b.example.test/x");
export const w3 = () => self.fetch("https://c.example.test/x");
export const w4 = () => new window.WebSocket("wss://d.example.test/x");
`;
      expect(verdict({ ...now(), ...frontCounts(frontSitesIn("src/data/normals.ts", text)) }).outside).toEqual([
        "src/data/normals.ts#w1:fetch:https://a.example.test/x",
        "src/data/normals.ts#w2:fetch:https://b.example.test/x",
        "src/data/normals.ts#w3:fetch:https://c.example.test/x",
        "src/data/normals.ts#w4:ws:wss://d.example.test/x",
      ]);
      // service worker の self.fetch も
      const sw = `${read("public/sw.js")}\nself.addEventListener("sync", () => self.fetch("https://e.example.test/"));\n`;
      expect(verdict({ ...now(), ...frontCounts(frontSitesIn("public/sw.js", sw)) }).outside).toEqual(["public/sw.js#(top):fetch:https://e.example.test/"]);
    });

    it("H 共通のコード（shared）から外へ取りに行く", () => {
      expect(FRONT_ROOTS).toContain("shared");
      const text = `${read("shared/wpe/vars.ts")}\nexport const pull = () => fetch("https://api.open-meteo.com/v1/forecast");\n`;
      expect(verdict({ ...now(), ...frontCounts(frontSitesIn("shared/wpe/vars.ts", text)) }).outside).toEqual(["shared/wpe/vars.ts#pull:fetch:https://api.open-meteo.com/v1/forecast"]);
    });

    it("I CSP を報告だけのモードでも足したとき、そちらも見る（両方のモード）", () => {
      // 12/14 wpe-12 で止めるモードに替えた。報告だけのモードの行を足したときも、同じ決まりで見る。
      const base = read("public/_headers");
      const line = base.split("\n").find((l) => l.includes("Content-Security-Policy:"))!;
      const reportOnly = line.replace("Content-Security-Policy:", "Content-Security-Policy-Report-Only:").replace("connect-src 'self'", "connect-src 'self' https://api.open-meteo.com");
      expect(cspViolations(`${base}\n${reportOnly}\n`)).toEqual(["Content-Security-Policy-Report-Only：connect-src https://api.open-meteo.com"]);
      // 正しい報告だけのモードを足しても、決まりどおりなら空
      expect(cspViolations(`${base}\n${line.replace("Content-Security-Policy:", "Content-Security-Policy-Report-Only:")}\n`)).toEqual([]);
    });

    it("J CSP の必要なディレクティブを消す・ディレクティブの性質に合わない値を足す", () => {
      const base = read("public/_headers");
      expect(cspViolations(base.replace(" connect-src 'self';", ""))).toEqual(["Content-Security-Policy：connect-src が無い"]);
      expect(cspViolations(base.replace(" object-src 'none';", ""))).toEqual(["Content-Security-Policy：object-src が無い"]);
      // data: は絵には許すが、通信先には許さない
      expect(cspViolations(base.replace("connect-src 'self'", "connect-src 'self' data:"))).toEqual(["Content-Security-Policy：connect-src data:"]);
      expect(cspViolations(base.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"))).toEqual(["Content-Security-Policy：script-src 'unsafe-inline'"]);
      expect(cspViolations("/*\n  X-Frame-Options: DENY\n")).toEqual(["CSP が無い"]);
    });

    describe("第5回の反証（R5-T01・T02）", () => {
      const base = () => read("public/_headers");
      it("R5-T01 同じディレクティブを重ねる：ブラウザは最初の物を使うので、重なり自体を落とす", () => {
        const h = base().replace("connect-src 'self';", "connect-src 'self' https://external.example; connect-src 'self';");
        expect(cspViolations(h)).toEqual(["Content-Security-Policy：connect-src が重なっている", "Content-Security-Policy：connect-src https://external.example"]);
        // 後ろに外の先を重ねても落ちる
        expect(cspViolations(base().replace("connect-src 'self';", "connect-src 'self'; connect-src https://external.example;"))).toEqual(["Content-Security-Policy：connect-src が重なっている"]);
      });
      it("R5-T01 値の無い connect-src・ヘッダーの名前の大文字小文字", () => {
        expect(cspViolations(base().replace("connect-src 'self';", "connect-src;"))).toEqual(["Content-Security-Policy：connect-src の値が無い"]);
        const line = base().split("\n").find((l) => l.includes("Content-Security-Policy:"))!;
        const lower = line.replace("Content-Security-Policy", "content-security-policy-report-only").replace("connect-src 'self'", "connect-src 'self' https://x.example");
        expect(cspViolations(`${base()}\n${lower}\n`)).toEqual(["Content-Security-Policy-Report-Only：connect-src https://x.example"]);
      });
      it("R5-T02 URL として解くと外の先になる行き先（バックスラッシュ・頭が // ）", () => {
        expect(["/\\evil.example/x", "//evil.example/x", "/\t/evil.example"].map(sameOrigin)).toEqual([false, false, false]); // URL はタブを落とすので、3つ目も "//evil.example" になる
        expect(["/api/sun", "/data/x.json"].map(sameOrigin)).toEqual([true, true]);
        const text = `${read("src/data/normals.ts")}\nexport const q5 = () => fetch("/\\\\evil.example/steal");\n`;
        expect(verdict({ ...now(), ...frontCounts(frontSitesIn("src/data/normals.ts", text)) }).outside).toEqual(["src/data/normals.ts#q5:fetch:/\\evil.example/steal"]);
      });
      it("R5-T02 文字で参照した fetch と、fetch の別名", () => {
        const text = `${read("src/data/normals.ts")}
export const q6 = () => window["fetch"]("https://a.example/x");
const request = globalThis.fetch;
export const q7 = () => request("/api/sun");
export const q8 = (f: typeof fetch = fetch) => f;
`;
        const v = verdict({ ...now(), ...frontCounts(frontSitesIn("src/data/normals.ts", text)) });
        expect(v.outside).toEqual(["src/data/normals.ts#q6:fetch:https://a.example/x"]);
        expect(v.dynamicWithoutWhy).toEqual(["src/data/normals.ts#(top):alias:(alias)", "src/data/normals.ts#q8:alias:(alias)"]);
      });
    });
  });
});
