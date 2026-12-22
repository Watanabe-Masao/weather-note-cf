// 読めなかった値を確定にしない（shared/fixed.ts isFixedDay、12/22 渡辺さん、提案書「日ごとの観測の欠けを確かめる見張り」段2）。
// 気象庁の表の見出しや書き方が変わって読めなかった日を確定にすると、空のまま端末（永久）・端（1年）・daily_history に残る。
// 入力は 2025-11 の高知の実物のページ（test/fixtures/daily.html）を書き換えたもの。表の読み取り（parseTable）から通す。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isFixedDay, isFixedMonth } from "../shared/fixed";
import type { Station, WeatherRow } from "../shared/types";
import { memoryStorage, type Storage } from "../src/data/db";
import { WeatherStore } from "../src/data/store";
import { FIXED_CACHE, NO_CACHE } from "../worker/src/cache";
import { collectDailyHistory, ensureDailyHistorySchema, historyMonths } from "../worker/src/dailyHistory";
import worker from "../worker/src/index";
import { parseTable } from "../worker/src/jma-tables";
import { d1 } from "./d1";
import { fixture } from "./fixture";

const NOV = fixture("daily.html");
const TODAY = "2026-11-10";

/** 書き換えが実際に効いたことも確かめる。 */
function edit(from: string | RegExp, to: string): string {
  const out = NOV.replace(from, to);
  expect(out).not.toBe(NOV);
  return out;
}
const NO_SUN = edit(/日照/g, "日の照り");
const rowsOf = (html: string): WeatherRow[] => parseTable(html).map((r) => ({ ...r, date: `2025-11-${String(r.n).padStart(2, "0")}`, type: "actual" as const, provider: "JMA" }));
/** 11/1 の最高気温（実物は 22.7）のマスを書き換えたときに、11/1 が確定か。 */
const withMax = (cell: string) => isFixedDay(rowsOf(edit(">22.7<", `>${cell}<`))[0], TODAY);

describe("確定の判定", () => {
  it("5項目の列が見つからない表は、どの日も確定にしない", () => {
    expect(isFixedMonth("2025-11", rowsOf(NOV), TODAY)).toBe(true);
    for (const html of [NO_SUN, edit(/>最高</g, ">高い方<"), edit(/>最低</g, ">低い方<")]) {
      const rows = rowsOf(html);
      expect(rows).toHaveLength(30);
      expect(rows.filter((r) => isFixedDay(r, TODAY))).toEqual([]);
      expect(isFixedMonth("2025-11", rows, TODAY)).toBe(false);
    }
  });

  it("知らない書き方のマスがある日だけ確定にせず、月も確定にしない", () => {
    const rows = rowsOf(edit(">22.7<", ">22.7&amp;<"));
    expect(rows.filter((r) => !isFixedDay(r, TODAY)).map((r) => r.date)).toEqual(["2025-11-01"]);
    expect(isFixedMonth("2025-11", rows, TODAY)).toBe(false);
  });

  it("気象庁が値なし・資料不足と示した日は、読めているので確定のまま（取り直し続けない）", () => {
    for (const cell of ["×", "///", "22.7 ]", "22.7 )", "22.7 #"]) expect(withMax(cell), cell).toBe(true);
  });

  it("5項目の外の列（雪・湿度など）は、見つからなくても確定にできる", () => {
    for (const html of [edit(/雪/g, "ゆき"), edit(/湿度/g, "しめり")]) expect(isFixedMonth("2025-11", rowsOf(html), TODAY)).toBe(true);
  });

  it("列の記録（columns）が無い古い保存の行は、今までどおり確定（値が無い日も、列が無かったとは決めつけない）", () => {
    for (const html of [NOV, edit(">22.7<", ">×<")]) {
      const { columns: _, ...old } = rowsOf(html)[0];
      expect(isFixedDay(old as WeatherRow, TODAY)).toBe(true);
    }
  });
});

describe("/api/daily：読めない月を端に置かない", () => {
  let html = NOV;
  let calls = 0;
  const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;
  const get = () => worker.fetch(new Request("https://example.test/api/daily?station=47893&month=2025-11"), {}, ctx);
  beforeEach(() => {
    calls = 0;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-10T03:00:00Z"));
    const kept = new Map<string, Response>();
    vi.stubGlobal("caches", { default: { match: async (r: Request) => kept.get(r.url)?.clone(), put: async (r: Request, v: Response) => void kept.set(r.url, v) } });
    vi.stubGlobal("fetch", async () => {
      calls++;
      return new Response(html);
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("読めない間は1回の依頼ごとに気象庁へ1回。読めるようになった次の依頼で値が戻り、そこから端に置く", async () => {
    html = NO_SUN;
    for (const n of [1, 2]) {
      const res = await get();
      expect(res.headers.get("cache-control")).toBe(NO_CACHE);
      expect(((await res.json()) as { fixed: boolean }).fixed).toBe(false);
      expect(calls).toBe(n);
    }
    html = NOV;
    const res = await get();
    expect(res.headers.get("cache-control")).toBe(FIXED_CACHE);
    expect(((await res.json()) as { rows: WeatherRow[] }).rows.every((r) => typeof r.sun === "number")).toBe(true);
    await get();
    expect(calls).toBe(3);
  });
});

describe("daily_history：読めない月は確定の印を付けず、7日たったら取り直す", () => {
  it("読めるようになれば、値が入って確定になる", async () => {
    const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
    const now = Date.parse("2026-11-09T18:10:00Z");
    const DAY = 86_400_000;
    const db = d1();
    await ensureDailyHistorySchema(db);
    let html = NO_SUN;
    let asked = 0;
    const get = async () => {
      asked++;
      return { ok: true, status: 200, text: async () => html };
    };
    const run = async (at: number) => {
      // ほかの月は「さっき失敗した」ことにして、2025-11 だけを選ばせる
      const log = db.raw.prepare("INSERT OR REPLACE INTO daily_history_fetch_log (at, station, month, ok, rows, fixed, error) VALUES (?, '47893', ?, 0, 0, 0, 'x')");
      for (const m of historyMonths(new Date(at).toISOString().slice(0, 10))) if (m !== "2025-11") log.run(new Date(at - 60_000).toISOString(), m);
      await collectDailyHistory(db, null, [KOCHI], at, get);
      return db.raw.prepare("SELECT COUNT(*) AS n, SUM(fixed) AS fixed, COUNT(sun) AS sun FROM daily_history").get();
    };
    expect(await run(now)).toEqual({ n: 30, fixed: 0, sun: 0 });
    html = NOV;
    expect(await run(now + 6 * DAY)).toEqual({ n: 30, fixed: 0, sun: 0 }); // まだ待つ
    expect(asked).toBe(1);
    expect(await run(now + 7 * DAY)).toEqual({ n: 30, fixed: 30, sun: 30 });
    expect(await run(now + 30 * DAY)).toEqual({ n: 30, fixed: 30, sun: 30 });
    expect(asked).toBe(2); // 確定したあとは取り直さない
  });
});

describe("端末の保存", () => {
  /** 1回の起動：2025-11-15 を開き、日の行と、2025-11 を頼んだ回数を返す。 */
  async function launch(storage: Storage, html: string, now: string) {
    let asked = 0;
    const store = new WeatherStore({
      storage,
      now: () => Date.parse(now),
      fetchJson: async <T>(path: string): Promise<T> => {
        if (!path.startsWith("/api/daily") || !path.includes("month=2025-11")) throw new Error("この試験では使わない");
        asked++;
        return { station: "47893", month: "2025-11", rows: rowsOf(html), fixed: false, source: null, fetchedAt: "" } as T;
      },
      setTimer: () => 0,
      clearTimer: () => {},
      localStore: { getItem: () => null, setItem: () => {} },
    });
    store.setView("47893", ["2025-11-15"]);
    await store.idle();
    const day = store.getDay("47893", "2025-11-15");
    return { asked, kind: day.kind, sun: day.row?.sun };
  }
  const sun = rowsOf(NOV)[14].sun;

  it("読めない日は確定で残さず、次の起動で取り直して値が戻る（1回の起動では1回だけ）", async () => {
    const storage = memoryStorage();
    expect(await launch(storage, NO_SUN, "2026-11-10T03:00:00Z")).toEqual({ asked: 1, kind: "variable", sun: null });
    expect(await launch(storage, NOV, "2026-11-10T04:00:00Z")).toEqual({ asked: 1, kind: "fixed", sun });
    expect(await launch(storage, NOV, "2026-11-10T05:00:00Z")).toEqual({ asked: 0, kind: "fixed", sun });
  });

  it("再確認の30日の間に読めない表が来ても、持っている確定の値を空で上書きしない", async () => {
    const storage = memoryStorage();
    expect(await launch(storage, NOV, "2025-12-05T03:00:00Z")).toMatchObject({ kind: "fixed", sun });
    expect(await launch(storage, NO_SUN, "2025-12-06T03:00:00Z")).toEqual({ asked: 1, kind: "fixed", sun });
  });
});
