// 毎正時の観測が初めて読めた時刻の記録（worker/src/amedasArrival.ts）を、D1 の代わりで：まだ読めていない正時だけを
// 見に行き、読めた時刻（実際の時刻）とその前の無かった時刻を残す。読めたあとは取りに行かない。

import { describe, expect, it } from "vitest";
import { hourFile, recordArrival, WATCH_MS } from "../worker/src/amedasArrival";
import { d1 } from "./d1";

const body = (o: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(o) });
const none = (status: number) => ({ ok: false, status, text: async () => "" });
const at = (s: string) => Date.parse(s);
const rows = (db: ReturnType<typeof d1>) => db.raw.prepare("SELECT obs_at, first_seen_at, last_missed_at, checks FROM amedas_arrival ORDER BY obs_at").all();

describe("観測の届き：どのファイルのどの鍵か", () => {
  it("names the JST file and key of an hour (0 時は新しい日の 00 のファイル)", () => {
    expect(hourFile(at("2026-12-18T01:00:00Z"))).toEqual({ day: "2026-12-18", block: 9, key: "20261218100000" });
    expect(hourFile(at("2026-12-17T15:00:00Z"))).toEqual({ day: "2026-12-18", block: 0, key: "20261218000000" });
  });
});

describe("観測の届き：記録", () => {
  it("keeps the last miss and the first sight at the real clock, then stops fetching that hour", async () => {
    const db = d1();
    let file: Record<string, unknown> = { "20261218090000": { temp: [10.1, 0] } };
    const seen: string[] = [];
    const get = async (url: string) => {
      seen.push(url.split("/").slice(-1)[0]);
      return body(file);
    };
    // 10:02 JST：10 時はまだ無い（9 時はある）。
    const r1 = await recordArrival(db, at("2026-12-18T01:02:00Z"), get, () => at("2026-12-18T01:02:30Z"));
    expect(r1).toEqual({ checked: 3, seen: 1 });
    // 10:07：10 時が出た（同じ 09 のファイル）。読めた 9 時は見ない。
    file = { ...file, "20261218100000": { temp: [11.4, 0] } };
    seen.length = 0;
    await recordArrival(db, at("2026-12-18T01:07:00Z"), get, () => at("2026-12-18T01:07:40Z"));
    expect(seen).toEqual(["20261218_09.json", "20261218_06.json"]);
    const ten = (rows(db) as { obs_at: string }[]).find((r) => r.obs_at === "2026-12-18T01:00:00.000Z");
    expect(ten).toEqual({ obs_at: "2026-12-18T01:00:00.000Z", first_seen_at: "2026-12-18T01:07:40.000Z", last_missed_at: "2026-12-18T01:02:30.000Z", checks: 2 });
    // 10:12：3 時間以内の正時はどれも読めた → 取りに行かない。
    seen.length = 0;
    expect(await recordArrival(db, at("2026-12-18T01:12:00Z"), get)).toEqual({ checked: 1, seen: 0 });
    // 8 時は 06 のファイルで、まだ（ここでは）無い。8 時だけ取りに行く。
    expect(seen).toEqual(["20261218_06.json"]);
  });

  it("does not count a value with a quality mark, nor a missing file, as arrived", async () => {
    const db = d1();
    const get = async (url: string) => (url.endsWith("_09.json") ? body({ "20261218100000": { temp: [11, 1] } }) : none(404));
    expect(await recordArrival(db, at("2026-12-18T01:30:00Z"), get, () => 0)).toEqual({ checked: 3, seen: 0 });
    expect((rows(db) as { first_seen_at: unknown }[]).every((r) => r.first_seen_at === null)).toBe(true);
  });

  it("stops watching an hour WATCH_MS after it, leaving it unseen", async () => {
    const db = d1();
    const get = async () => body({});
    await recordArrival(db, at("2026-12-18T01:00:00Z"), get, () => 0);
    const seen: string[] = [];
    await recordArrival(db, at("2026-12-18T01:00:00Z") + WATCH_MS, async (u) => (seen.push(u), body({})), () => 0);
    // 10 時から 3 時間後（13 時）：10 時はもう見ない。11・12・13 時だけ。
    expect(seen.map((u) => u.split("/").at(-1))).toEqual(["20261218_12.json", "20261218_09.json"]);
    expect((rows(db) as { obs_at: string }[]).map((r) => r.obs_at)).toContain("2026-12-18T01:00:00.000Z");
  });

  it("throws on a failure other than 404 (the stage records it)", async () => {
    await expect(recordArrival(d1(), at("2026-12-18T01:00:00Z"), async () => none(500), () => 0)).rejects.toThrow("HTTP 500");
  });
});
