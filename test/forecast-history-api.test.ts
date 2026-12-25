// 段階 6a の下ごしらえ（cx-15、2026-12-15）：予報履歴の 4 つの API（/api/forecast-history・/api/forecast-issue・
// /api/forecast-official・/api/rain-asof）の、今の契約を worker.fetch の入口から固定する。worker/src/index.ts から
// 取り出す（段階 6a）ときに、道・方法・認証・エラーの形・キャッシュの鍵と TTL・境目の答えが変わらないことを確かめるため。
// 期待は手で書く（今のコードの出力を写さない）。関数の中身（電文の読み・締め切りの再現・使える発表の選び方）は
// test/forecast-history*.test.ts・test/forecast-official.test.ts・test/forecast-parse.test.ts・test/sky-history.test.ts が持つ。
// ここは入口の振る舞いと、入口から渡す値（締め切りの丸め・今の時刻・日付の範囲）だけを見る。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "../worker/src/accounts/types";
import { isAccountPath } from "../worker/src/accounts";
import { NO_CACHE } from "../worker/src/cache";
import { CACHE_VERSION, stations } from "../worker/src/config";
import { ensureForecastSchema } from "../worker/src/forecastArchive";
import { FORECAST_PARSE_SCHEMA } from "../worker/src/forecastParse";
import worker from "../worker/src/index";
import { saveSkyForecast } from "../worker/src/skyHistory";
import { d1 } from "./d1";

const ORIGIN = "https://example.test";
/** 11/17 12:00 JST。今日は 2026-11-17。 */
const NOW = "2026-11-17T03:00:00Z";
/** 予報の場所がある地点（高知）と、無い地点。 */
const KOCHI = "47893";
const NO_PLACES = "47401";
const MIN = 60_000;
/** 手で書いた TTL（秒）：予報の履歴・発表・出典は 10 分、雨の量（参考）は 1 日。 */
const TEN_MINUTES = 600;
const ONE_DAY = 86_400;
const slot = (ttl: number) => Math.floor(Date.now() / (ttl * 1000));

/** 端の置き場所の代わり：置いた鍵（URL）と、置いた応答の cache-control を残す。 */
let stored: Map<string, { body: string; cacheControl: string | null }>;
function fakeCaches() {
  stored = new Map();
  vi.stubGlobal("caches", {
    default: {
      match: async (r: Request) => {
        const s = stored.get(r.url);
        return s ? new Response(s.body) : undefined;
      },
      put: async (r: Request, res: Response) => void stored.set(r.url, { body: await res.text(), cacheControl: res.headers.get("cache-control") }),
    },
  });
}

let pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException: () => {} } as unknown as ExecutionContext;

async function call(path: string, env: { DB?: Db } = {}, init: RequestInit = {}) {
  const res = await worker.fetch(new Request(ORIGIN + path, init), env, ctx);
  await Promise.all(pending);
  pending = [];
  return { res, body: (await res.json()) as Record<string, unknown> };
}

/** 予報の電文の表（取り込み・読み）を作っただけの D1。 */
async function forecastDb() {
  const db = d1();
  await ensureForecastSchema(db);
  for (const q of FORECAST_PARSE_SCHEMA) await db.prepare(q).run();
  return db;
}
type IssueRow = { id: string; kind: "VPFD51" | "VPFW50"; at: string; info?: string; revisionOf?: string | null; preferred?: 0 | 1; office?: string };
function addIssue(db: ReturnType<typeof d1>, r: IssueRow) {
  db.raw
    .prepare("INSERT INTO forecast_issues (issue_id, source, office, kind, issued_at, info_type, revision_of, preferred, parser, entries, problems) VALUES (?, 'jma-xml', ?, ?, ?, ?, ?, ?, 2, 1, NULL)")
    .run(r.id, r.office ?? "390000", r.kind, r.at, r.info ?? "発表", r.revisionOf ?? null, r.preferred ?? 1);
}
function addEntry(db: ReturnType<typeof d1>, issueId: string, place: string, element: string, validFrom: string) {
  db.raw
    .prepare("INSERT INTO forecast_entries (issue_id, place, place_name, place_type, element, valid_from, valid_to, period, label, value, unit, lower, upper, jma_type, condition) VALUES (?, ?, 'p', 't', ?, ?, ?, 'p', NULL, '1', NULL, NULL, NULL, 'j', NULL)")
    .run(issueId, place, element, validFrom, validFrom);
}

beforeEach(() => {
  pending = [];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  // 外へは取りに行かない（行ったら落とす）。
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("no upstream in this test"))));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const VALID = {
  history: `/api/forecast-history?station=${KOCHI}&date=2026-11-17`,
  issue: `/api/forecast-issue?station=${KOCHI}&id=20261117020000_0_VPFD51_390000`,
  official: `/api/forecast-official?station=${KOCHI}`,
  asof: `/api/rain-asof?station=${KOCHI}&date=2026-11-17`,
};

describe("1. 道の名前と、知らない道・GET 以外", () => {
  it("4 つの道は、名前がそのまま合うときだけ（後ろに / や文字が付いたら 404 の JSON）", async () => {
    for (const p of ["/api/forecast-history/", "/api/forecast-historys", "/api/forecast-issue/x", "/api/forecast-officials", "/api/rain-asof/", "/api/rain-as-of", "/api/forecast_history"]) {
      const { res, body } = await call(`${p}?station=${KOCHI}`);
      expect(res.status, p).toBe(404);
      expect(body, p).toEqual({ error: "Not found" });
    }
  });

  it("GET 以外（POST・PUT・DELETE）は、中身を見る前に 405 の JSON（データベースがあっても）", async () => {
    const db = await forecastDb();
    for (const p of Object.values(VALID))
      for (const method of ["POST", "PUT", "DELETE"]) {
        const { res, body } = await call(p, { DB: db }, { method });
        expect(res.status, `${method} ${p}`).toBe(405);
        expect(body).toEqual({ error: "GET only" });
      }
    // 正しくない入力でも、方法が先に断られる
    expect((await call("/api/forecast-history?station=00000", {}, { method: "POST" })).res.status).toBe(405);
  });
});

describe("2. 認証は要らない", () => {
  it("4 つの道は記録（アカウント）の道ではない", () => {
    for (const p of ["/api/forecast-history", "/api/forecast-issue", "/api/forecast-official", "/api/rain-asof"]) expect(isAccountPath(p), p).toBe(false);
  });

  it("ログインの印（Cookie）が無くても、知らない印が付いていても、200 で答える", async () => {
    const db = await forecastDb();
    for (const p of Object.values(VALID)) {
      expect((await call(p, { DB: db })).res.status, p).toBe(200);
      expect((await call(p, { DB: db }, { headers: { Cookie: "wn_session=unknown" } })).res.status, p).toBe(200);
    }
  });
});

describe("3. エラーの形（状態の番号と本文）", () => {
  const bad = async (path: string, message: string, env: { DB?: Db } = {}) => {
    const { res, body } = await call(path, env);
    expect(res.status, path).toBe(400);
    expect(body, path).toEqual({ error: message });
    expect(res.headers.get("cache-control"), path).toBe(NO_CACHE);
  };

  it("地点が無い・知らない地点：4 つとも 400「観測地点を選んでください。」（日付などより先に見る）", async () => {
    for (const p of ["/api/forecast-history?date=2026-11-17", "/api/forecast-issue?id=abcdef", "/api/forecast-official", "/api/rain-asof?date=2026-11-17"]) {
      await bad(p, "観測地点を選んでください。");
      await bad(`${p}${p.includes("?") ? "&" : "?"}station=00000`, "観測地点を選んでください。");
    }
    await bad("/api/forecast-history?station=00000&date=nope", "観測地点を選んでください。");
  });

  it("予報の履歴の日付：1977-01-01 から 今日の 15 日先まで。外・形の違いは 400「日付を確認してください。」", async () => {
    const db = await forecastDb();
    for (const d of ["1976-12-31", "2026-12-03", "2026-11-5", "20261117", "", "x"]) await bad(`/api/forecast-history?station=${KOCHI}&date=${d}`, "日付を確認してください。", { DB: db });
    await bad(`/api/forecast-history?station=${KOCHI}`, "日付を確認してください。");
    for (const d of ["1977-01-01", "2026-11-17", "2026-12-02"]) expect((await call(`/api/forecast-history?station=${KOCHI}&date=${d}`, { DB: db })).res.status, d).toBe(200);
  });

  it("発表の id：6〜120 文字の英数字と _ : . + - だけ。ほかは 400「id を確認してください。」", async () => {
    const db = await forecastDb();
    for (const id of ["", "abcde", "a".repeat(121), "abc/def", "abc def", "abc%2Fdef", "あいうえおか"]) await bad(`/api/forecast-issue?station=${KOCHI}&id=${encodeURIComponent(id)}`, "id を確認してください。", { DB: db });
    await bad(`/api/forecast-issue?station=${KOCHI}`, "id を確認してください。");
    for (const id of ["abcdef", "a".repeat(120), "A0_:.+-b"]) expect((await call(`/api/forecast-issue?station=${KOCHI}&id=${encodeURIComponent(id)}`, { DB: db })).res.status, id).toBe(200);
  });

  it("雨の量（参考）の日付：1977-01-01 から今日まで（先の日は受けない）。外は 400「日付を確認してください。」（締め切りより先に見る）", async () => {
    for (const d of ["1976-12-31", "2026-11-18", "x"]) await bad(`/api/rain-asof?station=${KOCHI}&date=${d}`, "日付を確認してください。");
    await bad(`/api/rain-asof?station=${KOCHI}&date=2026-11-18&cutoff=nope`, "日付を確認してください。");
  });

  it("雨の量（参考）の締め切り：対象日の 8 日前の 0 時〜対象日の終わり（翌日 0 時）で、今より後でない。外・読めない時刻は 400「時点を確認してください。」", async () => {
    const db = d1();
    const q = (date: string, cutoff: string) => `/api/rain-asof?station=${KOCHI}&date=${date}&cutoff=${encodeURIComponent(cutoff)}`;
    // 読めない
    for (const c of ["nope", "", "2026-13-01T00:00:00+09:00"]) await bad(q("2026-11-16", c), "時点を確認してください。", { DB: db });
    // 8 日前の 0 時ちょうどは受け、その 1 ミリ秒前は受けない
    expect((await call(q("2026-11-16", "2026-11-08T00:00:00+09:00"), { DB: db })).res.status).toBe(200);
    await bad(q("2026-11-16", "2026-11-07T23:59:59.999+09:00"), "時点を確認してください。", { DB: db });
    // 対象日の終わり（翌日 0 時）ちょうどは受け、その 1 ミリ秒後は受けない
    expect((await call(q("2026-11-16", "2026-11-17T00:00:00+09:00"), { DB: db })).res.status).toBe(200);
    await bad(q("2026-11-16", "2026-11-17T00:00:00.001+09:00"), "時点を確認してください。", { DB: db });
    // 今ちょうど（12:00:00）は受け、1 秒先は受けない（締め切りは過ぎた時刻だけ）
    expect((await call(q("2026-11-17", "2026-11-17T12:00:00+09:00"), { DB: db })).res.status).toBe(200);
    await bad(q("2026-11-17", "2026-11-17T12:00:01+09:00"), "時点を確認してください。", { DB: db });
  });

  it("中で失敗したとき（データベースの誤り）：502 と、中身を隠した決まりの文。誤りはログに出す", async () => {
    const broken = { prepare: () => { throw new Error("internal: D1 at 10.0.0.1 failed"); }, batch: async () => { throw new Error("internal"); } } as unknown as Db;
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const p of Object.values(VALID)) {
      const { res, body } = await call(p, { DB: broken });
      expect(res.status, p).toBe(502);
      expect(body, p).toEqual({ error: "取得に失敗しました。時間をおいて再試行してください。" });
    }
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it("データベースが無い・予報の場所が無い地点は、エラーではなく 200 の supported: false（その形）", async () => {
    // データベースが無い
    expect((await call(`/api/forecast-history?station=${KOCHI}&date=2026-11-17`)).body).toEqual({ v: 1, station: KOCHI, date: "2026-11-17", supported: false });
    expect((await call(`/api/forecast-issue?station=${KOCHI}&id=abcdef`)).body).toEqual({ v: 1, station: KOCHI, supported: false });
    expect((await call(`/api/forecast-official?station=${KOCHI}`)).body).toEqual({ v: 1, station: KOCHI, today: "2026-11-17", supported: false });
    expect((await call(`/api/rain-asof?station=${KOCHI}&date=2026-11-17`)).body).toEqual({ v: 1, station: KOCHI, date: "2026-11-17", supported: false });
    // 予報の場所が無い地点（データベースはある）
    const db = await forecastDb();
    expect((await call(`/api/forecast-history?station=${NO_PLACES}&date=2026-11-17`, { DB: db })).body).toEqual({ v: 1, station: NO_PLACES, date: "2026-11-17", supported: false });
    expect((await call(`/api/forecast-issue?station=${NO_PLACES}&id=abcdef`, { DB: db })).body).toEqual({ v: 1, station: NO_PLACES, supported: false });
    expect((await call(`/api/forecast-official?station=${NO_PLACES}`, { DB: db })).body).toEqual({ v: 1, station: NO_PLACES, today: "2026-11-17", supported: false });
    expect((await call(`/api/rain-asof?station=${NO_PLACES}&date=2026-11-17`, { DB: db })).body).toEqual({ v: 1, station: NO_PLACES, date: "2026-11-17", supported: false });
  });
});

describe("4. キャッシュの鍵と TTL", () => {
  beforeEach(fakeCaches);
  const key = (rest: string, ttl: number) => `${ORIGIN}/__cache/${CACHE_VERSION}/${rest}/${slot(ttl)}`;

  it("鍵：版・道・地点・日（・締め切り・発表の id）・時間の枠。端には max-age を付けて置き、画面へは no-store", async () => {
    const db = await forecastDb();
    const cases: [string, string, number][] = [
      [`/api/forecast-history?station=${KOCHI}&date=2026-11-18`, `forecast-history/${KOCHI}/2026-11-18`, TEN_MINUTES],
      [`/api/forecast-official?station=${KOCHI}`, `forecast-official/${KOCHI}/2026-11-17`, TEN_MINUTES],
      [`/api/forecast-issue?station=${KOCHI}&id=20261117020000_0_VPFD51_390000`, `forecast-issue/${KOCHI}/20261117020000_0_VPFD51_390000`, TEN_MINUTES],
      // id の : と + は鍵の中で %3A・%2B に（. と - と _ はそのまま）
      [`/api/forecast-issue?station=${KOCHI}&id=${encodeURIComponent("a:b+c.d-e_f")}`, `forecast-issue/${KOCHI}/a%3Ab%2Bc.d-e_f`, TEN_MINUTES],
      // 締め切りが無ければ前日 14 時（JST）、UTC のミリ秒つきの書き方で
      [`/api/rain-asof?station=${KOCHI}&date=2026-11-17`, `rain-asof/${KOCHI}/2026-11-17/2026-11-16T05:00:00.000Z`, ONE_DAY],
      // 締め切りは分にそろえる（秒・ミリ秒は切り捨て）
      [`/api/rain-asof?station=${KOCHI}&date=2026-11-17&cutoff=${encodeURIComponent("2026-11-17T09:30:45.678+09:00")}`, `rain-asof/${KOCHI}/2026-11-17/2026-11-17T00:30:00.000Z`, ONE_DAY],
    ];
    for (const [path, rest, ttl] of cases) {
      stored.clear();
      const { res } = await call(path, { DB: db });
      expect(res.status, path).toBe(200);
      expect(res.headers.get("cache-control"), path).toBe(NO_CACHE);
      expect([...stored.keys()], path).toEqual([key(rest, ttl)]);
      expect(stored.get(key(rest, ttl))?.cacheControl, path).toBe(`public, max-age=${ttl}`);
    }
  });

  it("同じ分の別の書き方の締め切りは、同じ鍵を分け合う（09:30:00 と 09:30:59.999、+09:00 と Z）", async () => {
    const db = d1();
    for (const c of ["2026-11-17T09:30:00+09:00", "2026-11-17T09:30:59.999+09:00", "2026-11-17T00:30:20Z"])
      await call(`/api/rain-asof?station=${KOCHI}&date=2026-11-17&cutoff=${encodeURIComponent(c)}`, { DB: db });
    expect([...stored.keys()]).toEqual([key(`rain-asof/${KOCHI}/2026-11-17/2026-11-17T00:30:00.000Z`, ONE_DAY)]);
  });

  it("データベースが無いときの supported: false、雨の量の場所が無い地点、エラーは端に置かない", async () => {
    for (const p of Object.values(VALID)) await call(p);
    const db = await forecastDb();
    await call(`/api/rain-asof?station=${NO_PLACES}&date=2026-11-17`, { DB: db });
    await call(`/api/forecast-history?station=${KOCHI}&date=1900-01-01`, { DB: db });
    await call(`/api/forecast-issue?station=${KOCHI}&id=bad`, { DB: db });
    expect(stored.size).toBe(0);
  });

  it("予報の場所が無い地点の supported: false は、履歴・発表・出典では端に置く（場所の有無は関数の中で見るため。雨の量は入口で見るので置かない）", async () => {
    const db = await forecastDb();
    await call(`/api/forecast-history?station=${NO_PLACES}&date=2026-11-17`, { DB: db });
    await call(`/api/forecast-issue?station=${NO_PLACES}&id=abcdef`, { DB: db });
    await call(`/api/forecast-official?station=${NO_PLACES}`, { DB: db });
    expect([...stored.keys()]).toEqual([
      key(`forecast-history/${NO_PLACES}/2026-11-17`, TEN_MINUTES),
      key(`forecast-issue/${NO_PLACES}/abcdef`, TEN_MINUTES),
      key(`forecast-official/${NO_PLACES}/2026-11-17`, TEN_MINUTES),
    ]);
  });

  it("予報の履歴：同じ 10 分の枠の中は、あとから増えた発表を出さない。次の枠で出す", async () => {
    const db = await forecastDb();
    const ids = async () => ((await call(`/api/forecast-history?station=${KOCHI}&date=2026-11-18`, { DB: db })).body.issues as { issue_id: string }[]).map((i) => i.issue_id);
    // 枠の始まりにそろえる（12:00:00 は 10 分の枠のちょうど始まり）
    expect(Date.now() % (TEN_MINUTES * 1000)).toBe(0);
    addIssue(db, { id: "a", kind: "VPFD51", at: "2026-11-17T05:00:00+09:00" });
    expect(await ids()).toEqual(["a"]);
    addIssue(db, { id: "b", kind: "VPFD51", at: "2026-11-17T11:00:00+09:00" });
    vi.setSystemTime(Date.parse(NOW) + 10 * MIN - 1); // 12:09:59.999：同じ枠
    expect(await ids()).toEqual(["a"]);
    vi.setSystemTime(Date.parse(NOW) + 10 * MIN); // 12:10：次の枠
    expect(await ids()).toEqual(["a", "b"]);
  });

  it("発表の出典：鍵に今日が入るので、0 時をまたいだら同じ 10 分の枠でも前の日の答えを返さない", async () => {
    const db = await forecastDb();
    vi.setSystemTime(new Date("2026-11-17T14:55:00Z")); // 23:55 JST（10 分の枠は 14:50Z〜15:00Z）
    expect((await call(`/api/forecast-official?station=${KOCHI}`, { DB: db })).body.today).toBe("2026-11-17");
    vi.setSystemTime(new Date("2026-11-17T15:00:00Z")); // 11/18 0:00 JST
    expect((await call(`/api/forecast-official?station=${KOCHI}`, { DB: db })).body.today).toBe("2026-11-18");
    expect([...stored.keys()].map((k) => k.split("/").slice(-2, -1)[0])).toEqual(["2026-11-17", "2026-11-18"]);
  });

  it("雨の量（参考）：1 日の枠（UTC の日、JST の 9 時に替わる）。同じ鍵の 2 回目は端から", async () => {
    const db = d1();
    const path = `/api/rain-asof?station=${KOCHI}&date=2026-11-16`;
    await call(path, { DB: db });
    vi.setSystemTime(new Date("2026-11-17T23:59:59Z")); // 11/18 8:59 JST：同じ枠
    await call(path, { DB: db });
    expect(stored.size).toBe(1);
    vi.setSystemTime(new Date("2026-11-18T00:00:00Z")); // 11/18 9:00 JST：次の枠
    await call(path, { DB: db });
    expect(stored.size).toBe(2);
  });
});

describe("5. 発表と訂正・取消、締め切りの直前と直後、0 時をまたぐ所（入口から渡す値）", () => {
  // 電文の読み（訂正の結び付け・取消の扱い）は test/forecast-parse.test.ts、出典の使える発表の選び方（訂正の優先・
  // 取消・今より後を使わない）は test/forecast-official.test.ts の usableIssues、締め切りちょうど・直後の受信は
  // test/sky-history.test.ts が関数で固定している。ここはその関数へ、入口が何を渡すかだけ。

  it("予報の履歴：発表・訂正・取消を、保存したまま全部（preferred もそのまま）、時刻・種類・id の順で返す", async () => {
    const db = await forecastDb();
    addIssue(db, { id: "w-a", kind: "VPFW50", at: "2026-11-17T11:00:00+09:00", preferred: 0 });
    addIssue(db, { id: "w-b", kind: "VPFW50", at: "2026-11-17T11:00:00+09:00", info: "訂正", revisionOf: "w-a", preferred: 1 });
    addIssue(db, { id: "d-x", kind: "VPFD51", at: "2026-11-17T11:00:00+09:00", info: "取消", preferred: 0 });
    addIssue(db, { id: "d-a", kind: "VPFD51", at: "2026-11-17T05:00:00+09:00" });
    const { body } = await call(`/api/forecast-history?station=${KOCHI}&date=2026-11-18`, { DB: db });
    expect((body.issues as { issue_id: string; info_type: string; revision_of: string | null; preferred: number }[]).map((i) => [i.issue_id, i.info_type, i.revision_of, i.preferred])).toEqual([
      ["d-a", "発表", null, 1],
      ["d-x", "取消", null, 0],
      ["w-a", "発表", null, 0],
      ["w-b", "訂正", "w-a", 1],
    ]);
  });

  it("予報の履歴：発表の範囲は、対象日の 8 日前の 0 時ちょうどから、対象日の終わり（翌日 0 時）の手前まで", async () => {
    const db = await forecastDb();
    addIssue(db, { id: "before", kind: "VPFD51", at: "2026-11-09T23:59:59+09:00" });
    addIssue(db, { id: "first", kind: "VPFD51", at: "2026-11-10T00:00:00+09:00" });
    addIssue(db, { id: "last", kind: "VPFD51", at: "2026-11-18T23:59:59+09:00" });
    addIssue(db, { id: "after", kind: "VPFD51", at: "2026-11-19T00:00:00+09:00" });
    addIssue(db, { id: "other-office", kind: "VPFD51", at: "2026-11-17T05:00:00+09:00", office: "380000" });
    const { body } = await call(`/api/forecast-history?station=${KOCHI}&date=2026-11-18`, { DB: db });
    expect((body.issues as { issue_id: string }[]).map((i) => i.issue_id)).toEqual(["first", "last"]);
  });

  it("予報の履歴：受ける日付の上の端（今日の 15 日先）は、JST の 0 時で 1 日進む", async () => {
    const db = await forecastDb();
    vi.setSystemTime(new Date("2026-11-17T14:59:59Z")); // 11/17 23:59:59 JST
    expect((await call(`/api/forecast-history?station=${KOCHI}&date=2026-12-02`, { DB: db })).res.status).toBe(200);
    expect((await call(`/api/forecast-history?station=${KOCHI}&date=2026-12-03`, { DB: db })).res.status).toBe(400);
    vi.setSystemTime(new Date("2026-11-17T15:00:00Z")); // 11/18 0:00 JST
    expect((await call(`/api/forecast-history?station=${KOCHI}&date=2026-12-03`, { DB: db })).res.status).toBe(200);
  });

  it("1 つの発表：府県天気予報には、その時刻以前で 2 日前の 0 時からの週間（取消を除き、同じ時刻なら preferred の訂正）を添える", async () => {
    const db = await forecastDb();
    addIssue(db, { id: "issue-d11", kind: "VPFD51", at: "2026-11-17T11:00:00+09:00" });
    addIssue(db, { id: "week-old", kind: "VPFW50", at: "2026-11-16T17:00:00+09:00" });
    addIssue(db, { id: "week-a", kind: "VPFW50", at: "2026-11-17T11:00:00+09:00", preferred: 0 });
    addIssue(db, { id: "week-b", kind: "VPFW50", at: "2026-11-17T11:00:00+09:00", info: "訂正", revisionOf: "week-a", preferred: 1 });
    addIssue(db, { id: "week-later", kind: "VPFW50", at: "2026-11-17T17:00:00+09:00" });
    addEntry(db, "issue-d11", "390010", "pop", "2026-11-17T12:00:00+09:00");
    addEntry(db, "issue-d11", "999999", "pop", "2026-11-17T12:00:00+09:00"); // 地点の場所でない
    addEntry(db, "issue-d11", "390010", "not_listed", "2026-11-17T12:00:00+09:00"); // 画面の読む項目でない
    addEntry(db, "week-b", "390000", "pop", "2026-11-18T00:00:00+09:00");
    addEntry(db, "week-a", "390000", "pop", "2026-11-18T00:00:00+09:00"); // 選ばれなかった週間
    const issue = async (id: string) => (await call(`/api/forecast-issue?station=${KOCHI}&id=${id}`, { DB: db })).body;
    const r = await issue("issue-d11");
    expect(r).toMatchObject({ v: 1, station: KOCHI, supported: true, found: true, places: { office: "390000", area: "390010", point: "74182" } });
    expect((r.issue as { issue_id: string }).issue_id).toBe("issue-d11");
    expect((r.weekly as { issue_id: string }).issue_id).toBe("week-b");
    expect((r.entries as { issue_id: string; place: string }[]).map((e) => [e.issue_id, e.place])).toEqual([
      ["issue-d11", "390010"],
      ["week-b", "390000"],
    ]);
    // 同じ時刻の週間が取消だけなら、取消は選ばない
    const db2 = await forecastDb();
    addIssue(db2, { id: "issue-d11", kind: "VPFD51", at: "2026-11-17T11:00:00+09:00" });
    addIssue(db2, { id: "week-old", kind: "VPFW50", at: "2026-11-16T17:00:00+09:00" });
    addIssue(db2, { id: "week-x", kind: "VPFW50", at: "2026-11-17T11:00:00+09:00", info: "取消", preferred: 0 });
    expect(((await call(`/api/forecast-issue?station=${KOCHI}&id=issue-d11`, { DB: db2 })).body.weekly as { issue_id: string }).issue_id).toBe("week-old");
  });

  it("1 つの発表：週間を探すのは 2 日前の 0 時ちょうどまで。週間の発表には週間を添えない。無い id・別の府県の id は found: false", async () => {
    const db = await forecastDb();
    addIssue(db, { id: "issue-d11", kind: "VPFD51", at: "2026-11-17T11:00:00+09:00" });
    addIssue(db, { id: "week-edge", kind: "VPFW50", at: "2026-11-15T00:00:00+09:00" });
    addIssue(db, { id: "other-office-d", kind: "VPFD51", at: "2026-11-17T11:00:00+09:00", office: "380000" });
    const weekly = async (id: string) => (await call(`/api/forecast-issue?station=${KOCHI}&id=${id}`, { DB: db })).body.weekly as { issue_id: string } | null;
    expect((await weekly("issue-d11"))?.issue_id).toBe("week-edge");
    expect(await weekly("week-edge")).toBeNull();
    const db2 = await forecastDb();
    addIssue(db2, { id: "issue-d11", kind: "VPFD51", at: "2026-11-17T11:00:00+09:00" });
    addIssue(db2, { id: "week-early", kind: "VPFW50", at: "2026-11-14T23:59:59+09:00" });
    expect(((await call(`/api/forecast-issue?station=${KOCHI}&id=issue-d11`, { DB: db2 })).body.weekly)).toBeNull();
    expect((await call(`/api/forecast-issue?station=${KOCHI}&id=nothing`, { DB: db })).body).toEqual({ v: 1, station: KOCHI, supported: true, found: false });
    expect((await call(`/api/forecast-issue?station=${KOCHI}&id=other-office-d`, { DB: db })).body).toEqual({ v: 1, station: KOCHI, supported: true, found: false });
    // 表がまだ無い（定時処理の前）も found: false
    expect((await call(`/api/forecast-issue?station=${KOCHI}&id=issue-d11`, { DB: d1() })).body).toEqual({ v: 1, station: KOCHI, supported: true, found: false });
  });

  it("発表の出典：入口が渡す「今」は要求の時刻。今ちょうどの発表は数え、1 秒先の発表はまだ数えない", async () => {
    const db = await forecastDb();
    addIssue(db, { id: "d12", kind: "VPFD51", at: "2026-11-17T12:00:01+09:00" });
    expect((await call(`/api/forecast-official?station=${KOCHI}`, { DB: db })).body).toMatchObject({ supported: true, today: "2026-11-17", available: false });
    const db2 = await forecastDb();
    addIssue(db2, { id: "d12", kind: "VPFD51", at: "2026-11-17T12:00:00+09:00" });
    expect((await call(`/api/forecast-official?station=${KOCHI}`, { DB: db2 })).body).toMatchObject({ supported: true, today: "2026-11-17", available: true });
  });

  describe("雨の量（参考）：締め切りの丸めと、答えの形", () => {
    const kochi = stations.find((s) => s.blockNo === KOCHI)!;
    /** Open-Meteo の予報の応答（今日 0 時から 16 日、雨はどの時間も `rain`）。 */
    const body = (rain: number) => {
      const time: string[] = [];
      for (let d = 0; d < 16; d++) for (let h = 0; h < 24; h++) time.push(`${new Date(Date.parse("2026-11-17T00:00:00Z") + d * 86_400_000).toISOString().slice(0, 10)}T${String(h).padStart(2, "0")}:00`);
      const all = (v: number) => time.map(() => v);
      const days = time.filter((t) => t.endsWith("T00:00")).map((t) => t.slice(0, 10));
      return JSON.stringify({
        latitude: 33.5625,
        longitude: 133.5625,
        hourly: { time, weather_code: all(3), precipitation: all(rain), cloud_cover: all(50), cloud_cover_low: all(10), cloud_cover_mid: all(20), cloud_cover_high: all(30), visibility: all(24_000), temperature_2m: all(10) },
        daily: { time: days, weather_code: days.map(() => 3) },
      });
    };
    /** `jst` に受け取り終えた予報を 1 回残す。 */
    const receive = (db: ReturnType<typeof d1>, jst: string, rain: number) => {
      const t = Date.parse(`2026-11-17T${jst}+09:00`);
      return saveSkyForecast(db, [kochi], t, { get: async () => ({ ok: true, status: 200, text: async () => body(rain) }), clock: () => t });
    };
    const asof = async (db: Db, cutoff: string) =>
      (await call(`/api/rain-asof?station=${KOCHI}&date=2026-11-17&cutoff=${encodeURIComponent(cutoff)}`, { DB: db })).body as {
        cutoff: string;
        source: string | null;
        hours: { n: number; value: number | null; fetchedAt: string | null }[];
      };

    it("記録が無ければ 24 時間とも値も時刻も null、出典も null（無いと 0 を分ける）", async () => {
      const r = await asof(d1(), "2026-11-17T09:00:00+09:00");
      expect(r).toMatchObject({ v: 1, station: KOCHI, date: "2026-11-17", supported: true, cutoff: "2026-11-17T00:00:00.000Z", source: null });
      expect(r.hours).toEqual(Array.from({ length: 24 }, (_, i) => ({ n: i + 1, value: null, fetchedAt: null })));
    });

    it("締め切りの分の頭より後に受け取った値は、同じ分の中の締め切りでも入らない（分に切り捨ててから選ぶ）", async () => {
      const db = d1();
      await receive(db, "08:00:00", 1);
      await receive(db, "09:30:20", 5);
      const A = new Date(Date.parse("2026-11-17T08:00:00+09:00")).toISOString();
      const B = new Date(Date.parse("2026-11-17T09:30:20+09:00")).toISOString();
      // 09:30:45 の締め切り → 09:30:00 に切り捨て：09:30:20 の回は入らない
      const before = await asof(db, "2026-11-17T09:30:45+09:00");
      expect(before.cutoff).toBe("2026-11-17T00:30:00.000Z");
      expect(before.source).toBe("open-meteo-forecast");
      expect(before.hours.map((h) => [h.n, h.value, h.fetchedAt])).toEqual(Array.from({ length: 24 }, (_, i) => [i + 1, 1, A]));
      // 09:31:00 の締め切り：入る
      const after = await asof(db, "2026-11-17T09:31:00+09:00");
      expect(after.hours.map((h) => [h.n, h.value, h.fetchedAt])).toEqual(Array.from({ length: 24 }, (_, i) => [i + 1, 5, B]));
    });
  });
});
