// R2 に置く物の一覧（worker/src/r2Tables.ts）：R2 に書く所が増えたら、量・週の点検・原本の控えの対象に入れるか、わけを書いて外すかを必ず決める。
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ensureAmedasSchema } from "../worker/src/amedasArchive";
import { health } from "../worker/src/health";
import { ensureLongRangeSchema } from "../worker/src/longRangeArchive";
import { ensureMissSchema } from "../worker/src/missMaterials";
import { filesOfDay } from "../worker/src/offsite";
import { ensureRadarSchema } from "../worker/src/radarArchive";
import { ensureRainForecastSchema } from "../worker/src/rainForecastArchive";
import { type Bucket, ensureR2Schema } from "../worker/src/r2Archive";
import { ensureSatelliteSchema } from "../worker/src/satelliteArchive";
import { NOT_COPIED, R2_TABLES } from "../worker/src/r2Tables";
import { ensureWarningOutlookSchema } from "../worker/src/warningOutlook";
import { runWeeklyAudit } from "../worker/src/weeklyAudit";
import { d1 } from "./d1";

const DIR = new URL("../worker/src/", import.meta.url);
const NOW = Date.parse("2026-12-26T03:00:00Z");

/** 表ごとに1行（大きさ 10）。ほかの NOT NULL の列は 'x' で埋める。 */
async function oneEach() {
  const db = d1();
  for (const f of [ensureAmedasSchema, ensureLongRangeSchema, ensureMissSchema, ensureRadarSchema, ensureRainForecastSchema, ensureR2Schema, ensureSatelliteSchema, ensureWarningOutlookSchema]) await f(db);
  for (const t of R2_TABLES) {
    const cols = (db.raw.prepare(`PRAGMA table_info(${t.table})`).all() as { name: string; notnull: number; pk: number }[]).filter((c) => c.notnull || c.pk || [t.key, t.at, t.sha, t.bytes].includes(c.name));
    const value = (c: string) => (c === t.key ? `file/${t.table}` : c === t.at ? "2026-12-25T03:00:00.000Z" : c === t.bytes ? 10 : /bytes|^(z|x|y|lead_h|times|parser)$/.test(c) ? 1 : "x");
    db.raw.prepare(`INSERT INTO ${t.table} (${cols.map((c) => c.name).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).run(...cols.map((c) => value(c.name)));
  }
  return db;
}

describe("R2 に置く物の一覧", () => {
  it("R2 に書くファイルは、みな一覧にあるか、わけを書いて外してある", () => {
    const writers = readdirSync(DIR, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && f !== "r2Files.ts" && /\b(bucket|ARCHIVE)[!?]?\.put\(|\bputTelegram\(/.test(readFileSync(new URL(f, DIR), "utf8")))
      .sort();
    expect(writers).toEqual([...new Set([...R2_TABLES.map((t) => t.by), ...Object.keys(NOT_COPIED)])].sort());
  });

  it("sha256・PNG の確かめは r2Files.ts の1つだけを使う（保存の道ごとに写しを作らない。アカウントの処理は別）", () => {
    const copies = readdirSync(DIR, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts") && /subtle\.digest\("SHA-256"|=== 0x89|!== 0x89/.test(readFileSync(new URL(f, DIR), "utf8")))
      .sort();
    expect(copies).toEqual(["accounts/secrets.ts", "r2Files.ts"]);
  });

  it("一覧の表は、みな控え・R2 の量・週の点検に入る", async () => {
    const db = await oneEach();
    const keys = R2_TABLES.map((t) => `file/${t.table}`).sort();
    expect((await filesOfDay(db, "2026-12-25")).map((f) => f.key).sort()).toEqual(keys);
    expect((await health(db, NOW)).room.r2.bytes).toBe(10 * R2_TABLES.length);
    const asked: string[] = [];
    const bucket: Bucket = { put: async () => {}, get: async (k) => (asked.push(k), { arrayBuffer: async () => new ArrayBuffer(10) }) };
    const r = await runWeeklyAudit(db, bucket, NOW);
    expect(r.failed.filter((f) => f.part === "R2 の実物")).toEqual([]);
    expect(r.r2).toEqual({ checked: R2_TABLES.length, missing: [], wrongSize: [] });
    expect(asked.sort()).toEqual(keys);
  });
});
