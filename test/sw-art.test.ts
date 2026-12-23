// 物語と見出しの絵の控え（public/sw.js、2026-12-24 コールドムーンの独立検証）：アプリの新しい版が何度出ても残り、際限なくは増えない。
// 本物の sw.js を、控え（caches）と通信（fetch）の代わりを渡して動かす。
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

type Req = { url: string };
const HOST = "https://app.test";
const full = (r: Req | string) => new URL(typeof r === "string" ? r : r.url, HOST).href;
const bare = (u: string) => u.split("?")[0];

class FakeCache {
  m = new Map<string, Response>();
  async put(r: Req | string, res: Response) {
    this.m.set(full(r), res);
  }
  async match(r: Req | string) {
    return this.m.get(full(r))?.clone();
  }
  async delete(r: Req | string, o?: { ignoreSearch?: boolean }) {
    const hit = [...this.m.keys()].filter((k) => (o?.ignoreSearch ? bare(k) === bare(full(r)) : k === full(r)));
    hit.forEach((k) => this.m.delete(k));
    return hit.length > 0;
  }
  async keys() {
    return [...this.m.keys()].map((url) => ({ url }));
  }
  async addAll() {}
}

function phone() {
  const boxes = new Map<string, FakeCache>();
  let online = true;
  const caches = {
    open: async (n: string) => (boxes.has(n) ? boxes : boxes.set(n, new FakeCache())).get(n)!,
    keys: async () => [...boxes.keys()],
    delete: async (n: string) => boxes.delete(n),
    match: async (r: Req | string) => {
      for (const b of boxes.values()) if (await b.match(r)) return b.match(r);
    },
  };
  const fetch = async (r: Req | string) => {
    if (!online) throw new TypeError("圏外");
    const art = /\/event\/.*\.webp/.test(full(r)) && !full(r).includes("missing");
    return new Response("x", { headers: { "content-type": art ? "image/webp" : "text/html" } });
  };
  let on: Record<string, (e: unknown) => void> = {};
  const settle = () => new Promise((ok) => setTimeout(ok, 5));
  return {
    boxes,
    offline: () => (online = false),
    /** 新しい版が出て、受け持つ。 */
    async deploy(version: string) {
      on = {};
      const self = { addEventListener: (k: string, f: (e: unknown) => void) => (on[k] = f), skipWaiting() {}, clients: { claim() {} }, location: { origin: HOST }, registration: {} };
      vm.runInNewContext(readFileSync("public/sw.js", "utf8").replace("__VERSION__", version).replace('"__ASSETS__"', "[]"), { self, caches, fetch, URL, Response, setTimeout, console });
      for (const k of ["install", "activate"]) {
        const waits: Promise<unknown>[] = [];
        on[k]({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
        await Promise.all(waits);
      }
    },
    /** ページが絵を読む。読めなければ null。 */
    async read(path: string) {
      let got: Promise<Response> | undefined;
      on.fetch({ request: { method: "GET", mode: "no-cors", url: full(path) }, respondWith: (p: Promise<Response>) => (got = p), waitUntil() {} });
      const r = await got!.catch(() => null);
      await settle();
      return r;
    },
    has: (path: string) => [...boxes.values()].some((b) => b.m.has(full(path))),
  };
}

describe("物語と見出しの絵の控え", () => {
  it("一度読んだ絵は、新しい版が何度出ても、圏外で読める", async () => {
    const p = phone();
    await p.deploy("v1");
    await p.read("/event/story/cold/moon.webp?v=4");
    for (const v of ["v2", "v3", "v4"]) await p.deploy(v);
    p.offline();
    expect(await p.read("/event/story/cold/moon.webp?v=4")).not.toBeNull();
    expect(await p.read("/event/story/cold/perch.webp?v=4")).toBeNull(); // 読んでいない絵は無い
  });

  it("前の作り（版ごとの控え）で読んだ絵も、引きつぐ", async () => {
    const p = phone();
    const old = new FakeCache();
    await old.put("/event/cold-navy.webp?v=1", new Response("x"));
    p.boxes.set("weather-note-old", old);
    for (const v of ["v1", "v2", "v3"]) await p.deploy(v);
    expect(p.boxes.has("weather-note-old")).toBe(false);
    expect(p.has("/event/cold-navy.webp?v=1")).toBe(true);
  });

  it("版ごとの控えは、今と 1 つ前だけを残す（絵の控えを 1 つ前の版と取り違えない）", async () => {
    const p = phone();
    await p.deploy("v1");
    await p.read("/event/cold-navy.webp?v=1");
    for (const v of ["v2", "v3"]) await p.deploy(v);
    expect([...p.boxes.keys()].filter((k) => k.startsWith("weather-note-"))).toEqual(["weather-note-v2", "weather-note-v3"]);
  });

  it("絵の版が上がったら前の版を消し、絵でない返事は取っておかない", async () => {
    const p = phone();
    await p.deploy("v1");
    await p.read("/event/story/wolf/pack.webp?v=1");
    await p.read("/event/story/wolf/pack.webp?v=2");
    await p.read("/event/story/wolf/missing.webp?v=1");
    expect(["pack.webp?v=1", "pack.webp?v=2", "missing.webp?v=1"].map((f) => p.has(`/event/story/wolf/${f}`))).toEqual([false, true, false]);
  });

  it("絵は際限なく増えず、先に入れた物から消える", async () => {
    const p = phone();
    await p.deploy("v1");
    for (let i = 0; i < 200; i++) await p.read(`/event/story/a/${i}.webp?v=1`);
    await p.deploy("v2");
    expect(p.has("/event/story/a/0.webp?v=1")).toBe(false);
    expect(p.has("/event/story/a/199.webp?v=1")).toBe(true);
    expect((await p.boxes.get("wn-event-art")!.keys()).length).toBe(160);
  });
});
