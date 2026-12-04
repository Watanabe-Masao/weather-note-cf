// 外部レビュー第9回（段階4の完了審査）の必須 R9-01〜03 の反例。今の main で起きることを確かめる（直すまでは it.fails）。
// どれも「読む・判定する・書く」が別々の取引に分かれていること（と、保存の代わりに記憶を使うこと）から起きる。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { openStorage, type Storage } from "../../src/data/db";
import { WeatherStore } from "../../src/data/store";
import { dailyRow, fakeApi, NOW, TODAY } from "./fake-api";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

const ST = "47893";
const DATE = addDays(TODAY, -2);
const KEY = `${ST}/${DATE}`;
const H = "2025-06-11";
const HKEY = `${ST}/${H}`;

/** 開いた合図。 */
function gate() {
  let open!: () => void;
  const p = new Promise<void>((ok) => (open = ok));
  return { p, open };
}

const until = async (ok: () => boolean) => {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 2));
};

/** 月の表の答えで、DATE の最高気温だけを変える。 */
function dayApi(max: number) {
  const a = fakeApi();
  const base = a.fetchJson;
  a.fetchJson = (async (path: string) => {
    const r = await base<{ rows?: WeatherRow[] }>(path);
    if (path.startsWith("/api/daily") && r.rows) return { ...r, rows: r.rows.map((x) => (x.date === DATE ? { ...x, max, raw: { ...x.raw, max: String(max) } } : x)) };
    return r;
  }) as typeof a.fetchJson;
  return a;
}

/** 時間別の表の答えで、H の行を `pick` で選び、気温を変える。 */
function hourApi(temp: number, pick: (n: number) => boolean = () => true, wait?: Promise<void>) {
  const a = fakeApi();
  const base = a.fetchJson;
  a.fetchJson = (async (path: string) => {
    const r = await base<{ days?: { date: string; rows: WeatherRow[] }[] }>(path);
    if (path.startsWith("/api/hourly") && r.days) {
      if (wait) await wait;
      return { ...r, days: r.days.map((d) => (d.date === H ? { ...d, fixed: false, rows: d.rows.filter((x) => pick(x.n)).map((x) => ({ ...x, temp, raw: { ...x.raw, temp: String(temp) } })) } : d)) };
    }
    return r;
  }) as typeof a.fetchJson;
  return a;
}

/** 書き込みの前で止める保存（読んだあと、書く前に別のタブが書く間を作る）。 */
function holdWrites(s: Storage, hold: Promise<void>, reached: { at: boolean }): Storage {
  return {
    ...s,
    putDays: async (r) => ((reached.at = true), await hold, s.putDays(r)),
    putHours: async (r) => ((reached.at = true), await hold, s.putHours(r)),
    mode: s.mode,
  };
}

describe("第9回の必須（既知の違反）", () => {
  it("R9-01 読み直しと書き込みの間に別のタブが新しい値を書いても、古い依頼の値で上書きしない（日）", async () => {
    const seeded = await openStorage();
    await seeded.putDays([{ key: KEY, station: ST, date: DATE, row: { ...dailyRow(DATE, TODAY), max: 10, raw: { max: "10" } }, kind: "variable", source: "jma", savedAt: NOW - 10_000, fetchedAt: NOW - 10_000, fetchedAtByOrigin: { jma: NOW - 10_000 } }]);
    const g = gate();
    const reached = { at: false };
    // タブA：先に頼む（20）。読み直したあと、書く前で止まる。
    const a = new WeatherStore({ storage: holdWrites(await openStorage(), g.p, reached), fetchJson: dayApi(20).fetchJson, now: () => NOW });
    a.setView(ST, [DATE]);
    await until(() => reached.at);
    // タブB：あとから頼む（30）。A が止まっている間に保存する。
    const b = new WeatherStore({ storage: await openStorage(), fetchJson: dayApi(30).fetchJson, now: () => NOW + 60_000 });
    b.setView(ST, [DATE]);
    await b.idle();
    expect((await seeded.getDays([KEY]))[0]?.row?.max).toBe(30);
    g.open();
    await a.idle();
    expect((await seeded.getDays([KEY]))[0]?.row?.max).toBe(30);
  });

  it("R9-01h 同じことが時間の記録でも起きない", async () => {
    const seeded = await openStorage();
    const g = gate();
    const reached = { at: false };
    const a = new WeatherStore({ storage: holdWrites(await openStorage(), g.p, reached), fetchJson: hourApi(20).fetchJson, now: () => NOW });
    a.wantHours(ST, [H]);
    await until(() => reached.at);
    const b = new WeatherStore({ storage: await openStorage(), fetchJson: hourApi(30).fetchJson, now: () => NOW + 60_000 });
    b.wantHours(ST, [H]);
    await b.idle();
    expect((await seeded.getHours([HKEY]))[0]?.rows[0]?.temp).toBe(30);
    g.open();
    await a.idle();
    expect((await seeded.getHours([HKEY]))[0]?.rows[0]?.temp).toBe(30);
  });

  it("R9-02 別のタブで消去したあとに届いた写しに無い時間の行を、消す前の記憶から保存に戻さない", async () => {
    const seeded = await openStorage();
    const row = (n: number, temp: number): WeatherRow => ({ ...dailyRow(H, TODAY), n, type: "actual", temp, raw: { temp: String(temp) } }) as WeatherRow;
    await seeded.putHours([{ key: HKEY, station: ST, date: H, rows: [row(8, 10), row(9, 12)], kind: "variable", source: "jma", savedAt: NOW - 10_000, fetchedAt: NOW - 10_000, fetchedAtByOrigin: { jma: NOW - 10_000 } }]);
    // タブB：消す前の記録（8時 10℃・9時 12℃）を記憶に持つ。取り直しの答え（9時だけ 13℃）は消去のあとに届く。
    const g = gate();
    const b = new WeatherStore({ storage: await openStorage(), fetchJson: hourApi(13, (n) => n === 9, g.p).fetchJson, now: () => NOW });
    b.wantHours(ST, [H]);
    await until(() => b.getHours(ST, H).rows.length > 0);
    expect(b.getHours(ST, H).rows.map((r) => r.n)).toEqual([8, 9]);
    // タブA：保存データを消去する（取り直しはしない）
    await seeded.clear();
    g.open();
    await b.idle();
    const after = (await seeded.getHours([HKEY]))[0];
    expect(after?.rows.map((r) => r.n)).toEqual([9]); // 消す前の 8時は戻さない
  });

  it("R9-03 2つのタブが保存した依頼の時刻（lastAt）は、あとから小さい値で上書きされない", async () => {
    const seeded = await openStorage();
    await seeded.setMeta("lastAt", NOW - 10_000);
    const g = gate();
    let aRead = false;
    const aStorage = await openStorage();
    const held: Storage = {
      ...aStorage,
      getMeta: async <T,>(k: string) => {
        const v = await aStorage.getMeta<T>(k);
        if (k === "lastAt") aRead = true;
        return v;
      },
      setMeta: async (k, v) => {
        if (k === "lastAt") await g.p;
        return aStorage.setMeta(k, v);
      },
      mode: aStorage.mode,
    };
    const a = new WeatherStore({ storage: held, fetchJson: dayApi(20).fetchJson, now: () => NOW });
    a.setView(ST, [DATE]);
    await until(() => aRead);
    const b = new WeatherStore({ storage: await openStorage(), fetchJson: dayApi(30).fetchJson, now: () => NOW + 60_000 });
    b.setView(ST, [DATE]);
    await b.idle();
    const bAt = await seeded.getMeta<number>("lastAt");
    expect(bAt).toBeGreaterThanOrEqual(NOW + 60_000);
    g.open();
    await a.idle();
    expect(await seeded.getMeta<number>("lastAt")).toBe(bAt);
  });
});
