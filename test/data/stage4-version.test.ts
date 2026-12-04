// 外部レビュー第9回 R9-04：新しい版と古いコードが同じ保存を使うとき（ops-2 とは切り離した、小さな試験）。
//  1 更新の途中の取得：新しい版の知らせの前に頼み、知らせのあとに届いた値は、保存に書かない。
//  2 起動の途中の更新：store が知らせを受ける登録をする前に新しい版が受け持っても、登録のときに知らせる（古いコードで書き続けない）。
//  3 複数のタブ：新しい版のタブが保存したあと、古いタブに届いた答えで、その保存を壊さない。
//  4 DB の版を上げる：古い接続が残っても、新しいタブは止まり続けない → stage4-known.test.ts の S4-V1・S4-V1b・S4-V1c。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { pwaState } from "../../src/appVersion";
import { openStorage, type Storage } from "../../src/data/db";
import { WeatherStore } from "../../src/data/store";
import { onNewVersion } from "../../src/pwa";
import { dailyRow, fakeApi, NOW, TODAY } from "./fake-api";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});
afterEach(() => {
  pwaState.pending = false;
});

const ST = "47893";
const DATE = addDays(TODAY, -2);
const KEY = `${ST}/${DATE}`;

const until = async (ok: () => boolean) => {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 2));
};

/** 月の表の答え（DATE の最高気温）を、`wait` が開くまで返さない。 */
function heldApi(max: number, wait?: Promise<void>) {
  const a = fakeApi();
  const base = a.fetchJson;
  let asked = false;
  a.fetchJson = (async (path: string) => {
    const r = await base<{ rows?: WeatherRow[] }>(path);
    if (path.startsWith("/api/daily") && r.rows) {
      asked = true;
      if (wait) await wait;
      return { ...r, rows: r.rows.map((x) => (x.date === DATE ? { ...x, max, raw: { ...x.raw, max: String(max) } } : x)) };
    }
    return r;
  }) as typeof a.fetchJson;
  return { api: a, asked: () => asked };
}

const dump = async (s: Storage) => JSON.stringify({ d: await s.getDays(await s.allDayKeys()), h: await s.getHours(await s.allHourKeys()), at: await s.getMeta("lastAt") });

describe("新しい版と古いコード（第9回 R9-04）", () => {
  it("1 更新の途中の取得：知らせの前に頼み、知らせのあとに届いた値は保存に書かない（画面には出す）", async () => {
    const storage = await openStorage();
    let open!: () => void;
    const gate = new Promise<void>((ok) => (open = ok));
    const h = heldApi(20, gate);
    const store = new WeatherStore({ storage, fetchJson: h.api.fetchJson, now: () => NOW });
    store.setView(ST, [DATE]);
    await until(h.asked);
    const before = await dump(storage);
    store.stopWriting("新しい版が届きました");
    open();
    await store.idle();
    expect(store.getDay(ST, DATE).row?.max).toBe(20);
    expect(await dump(storage)).toBe(before);
  });

  it("2 起動の途中の更新：登録の前に新しい版が受け持っていても、登録のときに知らせる", () => {
    pwaState.pending = true; // controllerchange はもう来た（store の準備の前）
    let told = 0;
    const off = onNewVersion(() => told++);
    expect(told).toBe(1);
    off();
  });

  it("3 複数のタブ：新しい版のタブが保存したあと、古いタブに届いた答えで、その保存を壊さない", async () => {
    const seeded = await openStorage();
    let open!: () => void;
    const gate = new Promise<void>((ok) => (open = ok));
    // 古いタブ：先に頼んだ（10）。答えは待たされる。
    const h = heldApi(10, gate);
    const old = new WeatherStore({ storage: await openStorage(), fetchJson: h.api.fetchJson, now: () => NOW + 60_000 });
    old.setView(ST, [DATE]);
    await until(h.asked);
    // 新しい版のタブ：あとから開いて保存する（30）。
    const next = new WeatherStore({ storage: await openStorage(), fetchJson: heldApi(30).api.fetchJson, now: () => NOW });
    next.setView(ST, [DATE]);
    await next.idle();
    expect((await seeded.getDays([KEY]))[0]?.row?.max).toBe(30);
    const before = await dump(seeded);
    // 古いタブにも新しい版が届いた（Service Worker が受け持った）→ 書くのを止める。そのあと古い答えが届く。
    old.stopWriting("新しい版が届きました");
    open();
    await old.idle();
    expect(await dump(seeded)).toBe(before);
  });
});
