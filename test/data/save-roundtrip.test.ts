// 段階4 工程1（外部レビュー第8回 R8-06、計画 3.6・R3-14）：保存あり／なしで、正本の判定の答えと意味が同じ。
// 4段のうち、この試験は 1 構造化複製・2 本物の IndexedDB（fake-indexeddb）・3 store（開き直し）の3段。4 の e2e は別。
// 比べる物（第8回 8.1・8.2）：値・raw・quality・origin/from・unpublished、kind・source・rev・fetchedAt・fetchedAtByOrigin、
// 欠けの理由（whyMissing・wxMissing・wxMissingDetail・材料の Absence）。参照の同じさは期待しない（本物の保存は共有しない）。
// 第9回 R9-13：計算の結果（日の日射量・気圧の最高最低など）は、この試験では比べていない。計算は保存された行と管理の情報から
// 決まるので、ここで比べる物（行・raw・quality・origin・unpublished・時刻）が同じなら同じになる、という前提で、計算そのものは
// それぞれの計算の試験で見ている。3 の store の開き直しは、画面に出す値（kind と行）だけを比べる（管理の情報は 1・2 で見る）。
// 代表例は Project「段階4_工程0_保存の経路と古い形の棚卸し」5章と、端末の点検で多かった L1（取得元ごとの時刻なし）。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { whyMissing } from "../../shared/availability";
import type { WeatherRow } from "../../shared/types";
import { hourOf } from "../../src/core";
import { decideDay, decideHours } from "../../src/data/authority";
import { type DayRecord, type HourRecord, memoryStorage, openStorage, type Storage } from "../../src/data/db";
import { WeatherStore } from "../../src/data/store";
import { wxMissing, wxMissingDetail } from "../../src/ui/wxMissing";
import { fakeApi, NOW } from "./fake-api";

const ST = "47893";
const D = "2026-11-08";
const KEY = `${ST}/${D}`;
const hr = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: D, n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...over });
const fc = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: D, n, type: "forecast", provider: "OM", raw: {}, quality: {}, ...over });
const hours = (rows: WeatherRow[], t: number, source: HourRecord["source"], over: Partial<HourRecord> = {}): HourRecord => ({ key: KEY, station: ST, date: D, rows, kind: "variable", source, savedAt: t, fetchedAt: t, ...over });
const day = (row: WeatherRow | null, t: number, source: DayRecord["source"], over: Partial<DayRecord> = {}): DayRecord => ({ key: KEY, station: ST, date: D, row, kind: "variable", source, savedAt: t, fetchedAt: t, ...over });

/** 欠けの理由（時間の行ごと）：天気の印と説明、値の欄の理由、材料の Absence。 */
const reasons = (rows: WeatherRow[]) =>
  rows.map((r) => ({
    n: r.n,
    wx: r.weather ? null : [wxMissing([r], [r.n]), wxMissingDetail([r], [r.n], wxMissing([r], [r.n]))],
    temp: r.temp == null ? whyMissing({ field: "temp", date: D, state: "ready", hoursState: "ready", rows: [r], hourly: true, station: ST }) : null,
    absent: hourOf(r, ST)?.absent ?? null,
  }));

// openStorage は引数の factory を「有るか」にしか使わず、idb は大域の indexedDB を開く（db.ts の注）。試験ごとに空の DB にする。
beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

/** 代表の手順（時間）：前から順に届く写し。 */
const HOUR_CASES: Record<string, HourRecord[]> = {
  "予報の組を借りる → 観測の天気が来る": [hours([fc(9, { weather: "曇り", weatherCode: 3, solar: 200 })], 100, "forecast"), hours([hr(9, { temp: 10, raw: { temp: "10.0" }, quality: { temp: "normal" } })], 200, "jma"), hours([hr(9, { weather: "晴れ", raw: { weather: "晴れ" }, temp: 10, quality: { temp: "normal" } })], 300, "jma")],
  "暫定の × と /// に予報が重なる（R8-01）": [hours([hr(9, { weather: null, raw: { weather: "×" } }), hr(10, { weather: null, raw: { weather: "///" } })], 100, "jma"), hours([fc(9, { weather: "曇り", weatherCode: 3 }), fc(10, { weather: "雨", weatherCode: 61 })], 200, "forecast")],
  "空欄＋未公表の印・列なしを null と空にした行・未知の天気の番号": [hours([hr(9, { temp: null, raw: { temp: "" }, unpublished: ["temp"] }), hr(10, { visibility: null, raw: { visibility: "" } }), { ...hr(11), provider: "JMA-amedas", raw: { weatherCode: "4" } }], 100, "jma")],
  "アメダスの上に気象庁の表 → 管理の情報だけが変わる": [hours([{ ...hr(9), provider: "JMA-amedas", temp: 9.8, raw: { temp: "9.8" }, quality: { temp: "normal" } }], 100, "current"), hours([hr(9, { temp: 10, raw: { temp: "10.0" }, quality: { temp: "normal" } })], 200, "jma"), hours([hr(9, { temp: 10, raw: { temp: "10.0" }, quality: { temp: "normal" } })], 300, "jma", { rev: 1 })],
  "L1：取得元ごとの時刻の無い古い記録（取得元が1つ）の上に新しい写し": [hours([hr(9, { temp: 9, raw: { temp: "9.0" }, quality: { temp: "normal" } })], 100, "jma"), hours([hr(9, { temp: 10, raw: { temp: "10.0" }, quality: { temp: "normal" } })], 200, "jma")],
  // 第9回 R9-09：取得元が混ざった L1（予報の行と気象庁の行が1つの記録に。古い fetchedAt をどちらかの取得元の時刻として扱えない分岐）。
  // 混ざった記録ができたところ（2つ目の写しのあと）で時刻を外し、その上に次の取得を合わせる。
  "L1：取得元ごとの時刻の無い古い記録（取得元が混ざる）の上に新しい写し": [
    hours([fc(9, { temp: 8, raw: { temp: "8" }, weather: "曇り", weatherCode: 3, solar: 150 }), fc(10, { temp: 9, raw: { temp: "9" } })], 100, "forecast"),
    hours([hr(10, { temp: 10, raw: { temp: "10.0" }, quality: { temp: "normal" } })], 150, "jma"),
    hours([hr(9, { temp: 9.5, raw: { temp: "9.5" }, quality: { temp: "normal" } }), hr(10, { temp: 10.2, raw: { temp: "10.2" }, quality: { temp: "normal" } })], 200, "jma"),
  ],
};

/** 時刻を外す（L1 にする）手順の番号：取得元が混ざる例は、混ざった記録ができた2つ目のあと。ほかは最初のあと。L1 でなければ無し。 */
const legacyAt = (name: string): number | null => (!name.startsWith("L1") ? null : name.includes("混ざる") ? 1 : 0);

/** 時刻の無い古い記録にする（L1）：その手順の判定の結果から fetchedAtByOrigin を外す。 */
const legacy = (r: HourRecord): HourRecord => {
  const { fetchedAtByOrigin: _drop, ...rest } = r;
  return rest;
};

function inMemory(steps: HourRecord[], l1: number | null): HourRecord {
  let h: HourRecord | undefined;
  steps.forEach((s, i) => {
    h = decideHours(h, s);
    if (i === l1) h = legacy(h);
  });
  return h!;
}

/** 保存あり：毎回、保存から読み戻した記録に次の写しを重ね、結果を保存する（store の saveHours と同じ道）。 */
async function throughStorage(storage: Storage, steps: HourRecord[], l1: number | null, clone = false): Promise<HourRecord> {
  for (const [i, s] of steps.entries()) {
    const [old] = await storage.getHours([KEY]);
    let next = decideHours(clone && old ? structuredClone(old) : old, s);
    if (i === l1) next = legacy(next);
    await storage.putHours([next]);
  }
  return (await storage.getHours([KEY]))[0];
}

/** 比べる物（参照ではなく中身）。savedAt は保存の時刻なので除く。 */
const facts = (r: HourRecord) => ({ kind: r.kind, source: r.source, rev: r.rev ?? 0, fetchedAt: r.fetchedAt, fetchedAtByOrigin: r.fetchedAtByOrigin ?? null, rows: r.rows, reasons: reasons(r.rows) });

describe("保存あり／なしで、時間の記録の答えと意味が同じ（段階4 工程1）", () => {
  for (const [name, steps] of Object.entries(HOUR_CASES)) {
    const l1 = legacyAt(name);
    it(`1 構造化複製：${name}`, async () => {
      const mem = inMemory(steps, l1);
      expect(structuredClone(mem)).toEqual(mem);
      expect(facts(await throughStorage(memoryStorage(), steps, l1, true))).toEqual(facts(mem));
    });
    it(`2 本物の IndexedDB：${name}`, async () => {
      const storage = await openStorage();
      const got = await throughStorage(storage, steps, l1);
      expect(facts(got)).toEqual(facts(inMemory(steps, l1)));
      // メモリーの保存に切り替わっていない（R8-06 8.1）：別の接続で開いても同じ物が読める
      const again = await openStorage();
      expect(facts((await again.getHours([KEY]))[0])).toEqual(facts(got));
    });
  }
});

it("R9-09 取得元が混ざる L1 の例は、本当に混ざった記録の上に合わせている（答えは新しい気象庁の値）", () => {
  const steps = HOUR_CASES["L1：取得元ごとの時刻の無い古い記録（取得元が混ざる）の上に新しい写し"];
  const mixed = legacy(decideHours(decideHours(undefined, steps[0]), steps[1]));
  expect(new Set(mixed.rows.map((r) => r.type))).toEqual(new Set(["forecast", "actual"]));
  expect(mixed.fetchedAtByOrigin).toBeUndefined();
  const got = inMemory(steps, 1);
  expect(got.rows.map((r) => [r.n, r.type, r.temp])).toEqual([
    [9, "actual", 9.5],
    [10, "actual", 10.2],
  ]);
});

describe("保存あり／なしで、日の記録の答えが同じ（段階4 工程1）", () => {
  const dr = (over: Partial<WeatherRow>): WeatherRow => ({ date: D, n: 8, type: "actual", provider: "JMA", raw: {}, quality: {}, ...over });
  const CASES: Record<string, DayRecord[]> = {
    "速報 → 暫定 → 確定": [
      day({ ...dr({ temp: 15, raw: { temp: "15" }, quality: { temp: "normal" }, sun: null, unpublished: ["sun"] }), provider: "JMA-recent", provisional: true }, 100, "recent"),
      day(dr({ temp: 15.1, raw: { temp: "15.1", sun: "" }, quality: { temp: "normal" }, sun: null, unpublished: ["sun"] }), 200, "jma"),
      day(dr({ temp: 15.2, sun: 5, dayWeather: "晴", raw: { temp: "15.2", sun: "5.0" }, quality: { temp: "normal", sun: "normal" }, unpublished: [] }), 300, "jma", { kind: "fixed" }),
    ],
    "確定の訂正の版が上がる（値は同じ）": [day(dr({ temp: 15.2, dayWeather: "晴", raw: { temp: "15.2" }, quality: { temp: "normal" }, unpublished: [] }), 100, "jma", { kind: "fixed" }), day(dr({ temp: 15.2, dayWeather: "晴", raw: { temp: "15.2" }, quality: { temp: "normal" }, unpublished: [] }), 200, "jma", { kind: "fixed", rev: 1 })],
  };
  const dayFacts = (r: DayRecord) => ({ kind: r.kind, source: r.source, rev: r.rev ?? 0, fetchedAt: r.fetchedAt, fetchedAtByOrigin: r.fetchedAtByOrigin ?? null, row: r.row });
  for (const [name, steps] of Object.entries(CASES)) {
    it(`本物の IndexedDB：${name}`, async () => {
      let mem: DayRecord | undefined;
      for (const s of steps) mem = decideDay(mem, s);
      const storage = await openStorage();
      for (const s of steps) {
        const [old] = await storage.getDays([KEY]);
        await storage.putDays([decideDay(old, s)]);
      }
      expect(dayFacts((await storage.getDays([KEY]))[0])).toEqual(dayFacts(mem!));
    });
  }
});

describe("3 store：保存した store と、開き直した store の画面の値が同じ（段階4 工程1）", () => {
  it("日と時間：取得したあとの store と、同じ保存を開き直して取得しない store で、getDay・getHours の中身が同じ", async () => {
    const first = new WeatherStore({ storage: await openStorage(), fetchJson: fakeApi().fetchJson, now: () => NOW });
    first.setView(ST, ["2025-06-15"]);
    first.wantHours(ST, ["2025-06-14", "2025-06-15"]);
    await first.idle();
    // 開き直し：取得はすべて失敗させ、保存から読むだけ
    const offline = fakeApi();
    offline.failing.add("/api/");
    const second = new WeatherStore({ storage: await openStorage(), fetchJson: offline.fetchJson, now: () => NOW });
    second.setView(ST, ["2025-06-15"]);
    second.wantHours(ST, ["2025-06-14", "2025-06-15"]);
    await second.idle();
    for (const d of ["2025-06-12", "2025-06-15", "2025-06-18"]) {
      const a = first.getDay(ST, d);
      const b = second.getDay(ST, d);
      expect({ kind: b.kind, row: b.row }).toEqual({ kind: a.kind, row: a.row });
    }
    for (const d of ["2025-06-14", "2025-06-15"]) {
      const a = first.getHours(ST, d);
      const b = second.getHours(ST, d);
      expect(b.state).toBe("ready");
      expect({ kind: b.kind, rows: b.rows, fetchedAt: b.fetchedAt }).toEqual({ kind: a.kind, rows: a.rows, fetchedAt: a.fetchedAt });
    }
  });
});
