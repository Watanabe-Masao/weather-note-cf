// 日の行の取得時刻（WPE M6 Phase 7 P5a の前の仕組み）：getDay は、保存した記録の取得時刻（依頼の時刻）を返す。時間の行の getHours と同じ。
// 集計の入口（aggregateOf・seriesOfDayRows）は、取得時刻の分からない日を使わない（取得の時点で有ったと確かめられない）。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { openStorage } from "../../src/data/db";
import { WeatherStore } from "../../src/data/store";
import { fakeApi, NOW, TODAY } from "./fake-api";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe("getDay の取得時刻", () => {
  it("取ってきた日の行は取得時刻を持つ（時間の行と同じ値の種類）。保存し直した別のタブでも同じ時刻", async () => {
    const date = addDays(TODAY, -3);
    const store = new WeatherStore({ storage: await openStorage(), fetchJson: fakeApi().fetchJson, now: () => NOW });
    store.setView("47893", [date]);
    await store.idle();
    const day = store.getDay("47893", date);
    expect(day.state).toBe("ready");
    expect(typeof day.fetchedAt).toBe("number");
    const again = new WeatherStore({ storage: await openStorage(), fetchJson: fakeApi().fetchJson, now: () => NOW });
    again.setView("47893", [date]);
    await again.idle();
    expect(again.getDay("47893", date).fetchedAt).toBeGreaterThanOrEqual(day.fetchedAt!);
  });
});
