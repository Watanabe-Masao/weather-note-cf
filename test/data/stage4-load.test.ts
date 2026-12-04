// 段階4 工程4（外部レビュー第5回 R5-13・第8回 R8-06）：書き込み・読みの負担を測る。
// 間引きの決まりは、測る前には作らない（計画 7章）。ここでは本物の store と保存の道（fake-indexeddb）で、よくある場面ごとに
// 保存への読み書きを数え、書いた記録を「新しい・値が変わった・管理の情報だけ・何も変わらない」に分ける。
// 数は WN_LOAD=1 のときに表で出す。試験として守るのは、負担の形（何も変わらない記録は書かない、など）だけ。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { type Merged, openStorage, type DayRecord, type HourRecord, type Storage } from "../../src/data/db";
import { LIVE_EVERY, WeatherStore } from "../../src/data/store";
import { fakeApi, NOW, TODAY } from "./fake-api";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

const ST = "47893";

interface Tally {
  reads: number; // 取引の数（getDays・getHours・getMeta）
  readKeys: number;
  writes: number; // 取引の数（putDays・putHours・setMeta）
  meta: number;
  added: number; // 保存に無かった記録
  changed: number; // 値（kind・source・行）が変わった
  bookkeeping: number; // 値は同じで、管理の情報（依頼の時刻・訂正の版）だけ
  same: number; // 何も変わらない（書く必要が無かった）
  bytes: number; // 書いた記録の大きさ（JSON の文字数）
}

const empty = (): Tally => ({ reads: 0, readKeys: 0, writes: 0, meta: 0, added: 0, changed: 0, bookkeeping: 0, same: 0, bytes: 0 });

/** 保存の道に数える層をかぶせる。分けるための読みは数えない（下の保存を直接読む）。 */
function counted(s: Storage, t: { now: Tally }): Storage {
  const classify = async <R extends DayRecord | HourRecord>(rs: R[], get: (k: string[]) => Promise<R[]>) => {
    const before = new Map((await get(rs.map((r) => r.key))).map((r) => [r.key, r] as const));
    for (const r of rs) {
      const b = before.get(r.key);
      const values = (x: R) => JSON.stringify({ kind: x.kind, source: x.source, row: "row" in x ? x.row : (x as HourRecord).rows });
      const books = (x: R) => JSON.stringify({ f: x.fetchedAt, o: x.fetchedAtByOrigin, rev: x.rev });
      t.now.bytes += JSON.stringify(r).length;
      if (!b) t.now.added++;
      else if (values(b) !== values(r)) t.now.changed++;
      else if (books(b) !== books(r)) t.now.bookkeeping++;
      else t.now.same++;
    }
  };
  const tally = <R extends DayRecord | HourRecord>(b: R | undefined, m: Merged<R>): Merged<R> => {
    const r = m.write;
    if (!r) return m;
    const values = (x: R) => JSON.stringify({ kind: x.kind, source: x.source, row: "row" in x ? x.row : (x as HourRecord).rows });
    const books = (x: R) => JSON.stringify({ f: x.fetchedAt, o: x.fetchedAtByOrigin, rev: x.rev });
    t.now.bytes += JSON.stringify(r).length;
    if (!b) t.now.added++;
    else if (values(b) !== values(r)) t.now.changed++;
    else if (books(b) !== books(r)) t.now.bookkeeping++;
    else t.now.same++;
    return m;
  };
  return {
    ...s,
    getDays: async (k) => (t.now.reads++, (t.now.readKeys += k.length), s.getDays(k)),
    getHours: async (k) => (t.now.reads++, (t.now.readKeys += k.length), s.getHours(k)),
    getMeta: async (k) => (t.now.reads++, t.now.readKeys++, s.getMeta(k)),
    putDays: async (rs) => (t.now.writes++, await classify(rs, (k) => s.getDays(k)), s.putDays(rs)),
    putHours: async (rs) => (t.now.writes++, await classify(rs, (k) => s.getHours(k)), s.putHours(rs)),
    setMeta: async (k, v) => (t.now.writes++, t.now.meta++, s.setMeta(k, v)),
    raiseMeta: async (k, v) => (t.now.writes++, t.now.meta++, s.raiseMeta(k, v)),
    // 第9回 R9-01 のあとの保存：読む・決める・書くが1つの取引。読みの鍵の数と、書いた記録を分けて数える（取引は書きの1つとして数える）。
    mergeDays: async (rs, decide) => {
      t.now.writes++;
      t.now.readKeys += rs.length;
      return s.mergeDays(rs, (stored, next) => tally(stored, decide(stored, next)));
    },
    mergeHours: async (rs, decide) => {
      t.now.writes++;
      t.now.readKeys += rs.length;
      return s.mergeHours(rs, (stored, next) => tally(stored, decide(stored, next)));
    },
    mode: s.mode,
  };
}

/** 1つの場面を流して数える。 */
async function scene(rows: [string, Tally][], name: string, t: { now: Tally }, run: () => Promise<void>) {
  t.now = empty();
  await run();
  // idle のあとに続く保存（依頼の時刻の meta など）も、この場面に数える。
  await new Promise((r) => setTimeout(r, 100));
  rows.push([name, { ...t.now }]);
  t.now = empty(); // 場面の外の読み書き（次の場面の準備）は数えない
}

function report(rows: [string, Tally][]) {
  if (!process.env.WN_LOAD) return;
  const head = "| 場面 | 読み（取引／鍵） | 書き（取引。保存の読み直しを含む） | 記録：新しい | 値が変わった | 管理の情報だけ | 何も変わらない | meta | 書いた大きさ（文字） |";
  const line = "|---|---|---|---|---|---|---|---|---|";
  const body = rows.map(([n, x]) => `| ${n} | ${x.reads}／${x.readKeys} | ${x.writes} | ${x.added} | ${x.changed} | ${x.bookkeeping} | ${x.same} | ${x.meta} | ${x.bytes.toLocaleString()} |`);
  console.log(["", head, line, ...body, ""].join("\n"));
}

describe("書き込み・読みの負担（段階4 工程4、R5-13）", () => {
  it("よくある場面ごとに、保存への読み書きを数える", async () => {
    const rows: [string, Tally][] = [];
    const t = { now: empty() };
    const base = await openStorage();
    const storage = counted(base, t);
    let now = NOW;
    const make = () => new WeatherStore({ storage, fetchJson: fakeApi().fetchJson, now: () => now });

    // 1. 初めて開く（保存は空）：今日を真ん中に、今日の時間も。
    let a = make();
    await scene(rows, "1 初めて開く（今日・今日の時間）", t, async () => {
      await a.start();
      a.setView(ST, [TODAY]);
      a.wantHours(ST, [TODAY]);
      await a.idle();
    });

    // 2. すぐ開き直す（保存あり、同じ時刻）
    a = make();
    await scene(rows, "2 すぐ開き直す", t, async () => {
      await a.start();
      a.setView(ST, [TODAY]);
      a.wantHours(ST, [TODAY]);
      await a.idle();
    });

    // 3. 開いたまま1時間（10分ごとに今日の観測を取り直す、6回）
    await scene(rows, "3 開いたまま1時間（取り直し6回）", t, async () => {
      for (let i = 0; i < 6; i++) {
        now += LIVE_EVERY;
        a.refreshLive();
        await a.idle();
      }
    });

    // 4. 日付を1日ずつ30日さかのぼる（帯の日ごとに）
    await scene(rows, "4 1日ずつ30日さかのぼる", t, async () => {
      for (let i = 1; i <= 30; i++) {
        a.setView(ST, [addDays(TODAY, -i)]);
        await a.idle();
      }
    });

    // 5. 同じ30日をもう一度（保存・記憶にある）
    await scene(rows, "5 同じ30日をもう一度", t, async () => {
      for (let i = 1; i <= 30; i++) {
        a.setView(ST, [addDays(TODAY, -i)]);
        await a.idle();
      }
    });

    // 6. 2つのタブを開いたまま1時間（どちらも10分ごとに取り直す）
    const b = make();
    await b.start();
    b.setView(ST, [TODAY]);
    b.wantHours(ST, [TODAY]);
    await b.idle();
    a.setView(ST, [TODAY]);
    await a.idle();
    await scene(rows, "6 2つのタブで1時間（それぞれ6回）", t, async () => {
      for (let i = 0; i < 6; i++) {
        now += LIVE_EVERY;
        a.refreshLive();
        b.refreshLive();
        await Promise.all([a.idle(), b.idle()]);
      }
    });

    report(rows);
    // 守る形（1つのタブ）：何も変わらない記録は書かない（値も管理の情報も同じなら書く必要が無い）。
    for (const [n, x] of rows.slice(0, 5)) expect(x.same, n).toBe(0);
    // 新しい日を開くときは、新しい記録だけを書く（ほかの記録を巻き込んで書き直さない）。
    expect(rows[3][1].added).toBe(30);
    expect(rows[3][1].bookkeeping + rows[3][1].changed).toBe(0);
    // 記憶にある日をもう一度見るときは、保存を読みも書きもしない。
    expect([rows[4][1].reads, rows[4][1].writes], rows[4][0]).toEqual([0, 0]);
    // 2つのタブ：同じ時計で同時に取り直すと、もう片方が書いた記録と同じものを書くことがある（読み直しと書き込みの間に
    // 別のタブが書く）。値は変わらないので害は無い。数は記録として残す（工程5 の判断の材料）。
    expect(rows[5][1].changed).toBe(0);
  });
});
