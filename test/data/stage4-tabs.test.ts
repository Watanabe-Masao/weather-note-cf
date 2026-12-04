// 段階4 工程3（外部レビュー第8回 R8-06）：複数のタブが同じ保存を使うとき。
// S4-T1：タブA が取得している最中に、タブB があとから頼んだ取得の値を保存した。A の答えがあとから届いても、
// A が先に読んだ（古い）記録と比べて B の値を上書きしない。比べるのは、保存にある最新の記録。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { openStorage } from "../../src/data/db";
import { WeatherStore } from "../../src/data/store";
import { dailyRow, fakeApi, NOW, TODAY } from "./fake-api";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

const ST = "47893";
const DATE = addDays(TODAY, -2);
const KEY = `${ST}/${DATE}`;

/** 月の表の答えで、DATE の最高気温だけを変える。gate があれば、答えを返すのを待たせる。 */
function api(max: number, gate?: Promise<void>) {
  const a = fakeApi();
  const base = a.fetchJson;
  a.fetchJson = (async (path: string) => {
    const r = await base<{ rows?: WeatherRow[] }>(path);
    if (path.startsWith("/api/daily") && r.rows) {
      if (gate) await gate;
      return { ...r, rows: r.rows.map((x) => (x.date === DATE ? { ...x, max, raw: { ...x.raw, max: String(max) } } : x)) };
    }
    return r;
  }) as typeof a.fetchJson;
  return a;
}

describe("複数のタブ（段階4 工程3）", () => {
  it("S4-T1 先に頼んだタブの答えがあとから届いても、あとから頼んだタブが保存した値を上書きしない", async () => {
    const seeded = await openStorage();
    await seeded.putDays([{ key: KEY, station: ST, date: DATE, row: { ...dailyRow(DATE, TODAY), max: 10, raw: { max: "10" } }, kind: "variable", source: "jma", savedAt: NOW - 10_000, fetchedAt: NOW - 10_000, fetchedAtByOrigin: { jma: NOW - 10_000 } }]);
    let release!: () => void;
    const gate = new Promise<void>((ok) => (release = ok));
    // タブA：先に頼む（時計 NOW）。答えは待たされる。
    const a = new WeatherStore({ storage: await openStorage(), fetchJson: api(20, gate).fetchJson, now: () => NOW });
    a.setView(ST, [DATE]);
    await new Promise((r) => setTimeout(r, 50));
    expect(a.getDay(ST, DATE).row?.max).toBe(10); // A は保存の記録（10）を読んでいる
    // タブB：あとから頼む（時計 NOW + 60 秒）。すぐ答えが来て保存する。
    const b = new WeatherStore({ storage: await openStorage(), fetchJson: api(30).fetchJson, now: () => NOW + 60_000 });
    b.setView(ST, [DATE]);
    await b.idle();
    expect((await seeded.getDays([KEY]))[0]?.row?.max).toBe(30);
    // A の答え（先に頼んだ、20）があとから届く
    release();
    await a.idle();
    expect((await seeded.getDays([KEY]))[0]?.row?.max).toBe(30);
    expect(a.getDay(ST, DATE).row?.max).toBe(30); // A の画面も保存の最新に合う
  });

  it("S4-T1h 時間の記録でも同じ：先に頼んだタブの答えが、あとから頼んだタブの保存を上書きしない", async () => {
    const H = "2025-06-11";
    const HKEY = `${ST}/${H}`;
    const hourApi = (temp: number, gate?: Promise<void>) => {
      const a = fakeApi();
      const base = a.fetchJson;
      a.fetchJson = (async (path: string) => {
        const r = await base<{ days?: { date: string; rows: WeatherRow[] }[] }>(path);
        if (path.startsWith("/api/hourly") && r.days) {
          if (gate) await gate;
          return { ...r, days: r.days.map((d) => (d.date === H ? { ...d, rows: d.rows.map((x) => ({ ...x, temp, raw: { ...x.raw, temp: String(temp) } })) } : d)) };
        }
        return r;
      }) as typeof a.fetchJson;
      return a;
    };
    let release!: () => void;
    const gate = new Promise<void>((ok) => (release = ok));
    const a = new WeatherStore({ storage: await openStorage(), fetchJson: hourApi(20, gate).fetchJson, now: () => NOW });
    a.wantHours(ST, [H]);
    await new Promise((r) => setTimeout(r, 50));
    const b = new WeatherStore({ storage: await openStorage(), fetchJson: hourApi(30).fetchJson, now: () => NOW + 60_000 });
    b.wantHours(ST, [H]);
    await b.idle();
    const seeded = await openStorage();
    expect((await seeded.getHours([HKEY]))[0]?.rows[0]?.temp).toBe(30);
    release();
    await a.idle();
    expect((await seeded.getHours([HKEY]))[0]?.rows[0]?.temp).toBe(30);
    expect(a.getHours(ST, H).rows[0]?.temp).toBe(30);
  });
});

// S4-T2（消去と取得の競合）：タブA で「保存データを消去」したとき、タブB の取得が飛んでいた。B の答えがあとから届いても、
// 消す前の（B の記憶にある）値を保存に戻さない。消去は「取り直す」ためなので、保存に書くのは取り直した値だけ。
// 第9回 R9-10：この試験が確かめるのは「そろった確定の写しで置き換わる」場面だけ（#787 の前でも通る、正しい挙動を守る試験）。
// 時間の行・欄の補完で消す前の値が戻る場面は R9-02（#791、test/data/stage4-r9.test.ts）で直して確かめている。
describe("消去と取得（段階4 工程3）", () => {
  it("S4-T2 別のタブで消去したあとに届いた、そろった確定の写しは、消す前の値を保存に戻さない", async () => {
    const D = "2025-06-15"; // 確定の月
    const DK = `${ST}/${D}`;
    const monthApi = (max: number, gate?: Promise<void>) => {
      const a = fakeApi();
      const base = a.fetchJson;
      a.fetchJson = (async (path: string) => {
        const r = await base<{ rows?: WeatherRow[] }>(path);
        if (path.startsWith("/api/daily") && r.rows) {
          if (gate) await gate;
          return { ...r, rows: r.rows.map((x) => (x.date === D ? { ...x, max, raw: { ...x.raw, max: String(max) } } : x)) };
        }
        return r;
      }) as typeof a.fetchJson;
      return a;
    };
    const seeded = await openStorage();
    const old = { ...dailyRow(D, TODAY), max: 10, raw: { ...dailyRow(D, TODAY).raw, max: "10" } };
    await seeded.putDays([{ key: DK, station: ST, date: D, row: old, kind: "fixed", source: "jma", savedAt: NOW - 10_000, fetchedAt: NOW - 10_000, fetchedAtByOrigin: { "jma-fixed": NOW - 10_000 } }]);
    // タブB：消す前の確定の記録（10）を読んでいて、同じ月の別の日を頼む。答えは待たされる。
    let release!: () => void;
    const gate = new Promise<void>((ok) => (release = ok));
    const b = new WeatherStore({ storage: await openStorage(), fetchJson: monthApi(20, gate).fetchJson, now: () => NOW });
    b.setView(ST, [D]);
    await new Promise((r) => setTimeout(r, 50));
    expect(b.getDay(ST, D).row?.max).toBe(10);
    b.setView(ST, [D, "2025-06-16"]);
    await new Promise((r) => setTimeout(r, 50));
    // タブA：保存データを消去する
    const a = new WeatherStore({ storage: await openStorage(), fetchJson: monthApi(20).fetchJson, now: () => NOW + 60_000 });
    await a.clear();
    await a.idle();
    expect(await seeded.getDays([DK])).toEqual([]);
    // B の答え（取り直した値は 20）があとから届く
    release();
    await b.idle();
    // B は、消す前の記憶（10）ではなく、取り直した値（20）を保存する。B の依頼は記憶の記録より新しい、行のそろった確定の写しなので、
    // 確定の決まり（新しい確定の写しで置き換わる）で 20 になる。
    expect((await seeded.getDays([DK]))[0]?.row?.max).toBe(20);
    expect(b.getDay(ST, D).row?.max).toBe(20);
    // A がこの日を開くと、取り直した値が出る
    a.setView(ST, [D]);
    await a.idle();
    expect(a.getDay(ST, D).row?.max).toBe(20);
  });
});
