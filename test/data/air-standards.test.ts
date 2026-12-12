// 空気質の外の基準値を 1 か所に（shared/airStandards.ts、WPE M6 Phase 7 P1c-1：移すだけ）。
// 移す前（#882 の main）の文と数を test/data/golden/air-standards.json に記録し、移した後も同じかを確かめる。
// 記録し直すのは、意味を変える PR（P1c-2 ほか）で、承認した差だけが出たことを確かめたあと：AIR_WRITE=1 npx vitest run test/data/air-standards.test.ts
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { AirHour } from "../../shared/airQuality";
import { type HeatRow, notes } from "../../src/airBreakdown";
import { airDay, airGistText, airSummaryText, pmReading } from "../../src/airSummary";
import { mayWrite } from "../support/golden";

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** 日ごとに基準の近くの中心を選び（PM2.5 は 35・70 のすぐ上下、ppm・mg は基準のすぐ上下）、時間ごとに小さく揺らす。 */
const dayNear = (r: () => number, centers: number[], spread: number, digits: number) => {
  const c = centers[Math.floor(r() * centers.length)];
  return () => (r() < 0.02 ? null : Math.round((c + (r() - 0.5) * 2 * spread) * 10 ** digits) / 10 ** digits);
};
/** 行の桁は画面の行と同じ（src/airBreakdown.ts の CAMS・実測の項目：µg/m³ は整数、ppm・mg/m³ は小数 3 桁、AOD は 2 桁）。 */
const DIGITS: Record<string, number> = { pm2_5: 0, pm10: 0, dust: 0, aod: 2, ox: 3, spm: 3, no2: 3, so2: 3 };
const row = (key: string, values: (number | null)[]): HeatRow => ({ key, name: key, unit: "", digits: DIGITS[key], values }) as unknown as HeatRow;

function outputs() {
  const r = rng(20261209);
  const out: unknown[] = [];
  for (let k = 0; k < 100; k++) {
    const n = r() < 0.3 ? Math.floor(r() * 24) : 24;
    const pm = Array.from({ length: n }, dayNear(r, [20, 34.4, 34.6, 35, 35.3, 35.6, 69.6, 70.4], 0.3, 1));
    const dust = Array.from({ length: n }, dayNear(r, [10, 60], 20, 0));
    const hours: AirHour[] = pm.map((v, h) => ({ h, pm2_5: v, pm10: null, dust: dust[h], aod: null }));
    const kind = r() < 0.5 ? "past" : "forecast";
    const cams = [row("pm2_5", pm), row("pm10", pm.map(() => null)), row("dust", dust), row("aod", pm.map(() => null))];
    const measured =
      r() < 0.3
        ? null
        : [
            row("pm2_5", Array.from({ length: n }, dayNear(r, [34.4, 35, 35.6], 0.4, 0))),
            row("ox", Array.from({ length: n }, dayNear(r, [0.07, 0.12], 0.01, 3))),
            row("spm", Array.from({ length: n }, dayNear(r, [0.098, 0.102, 0.198], 0.004, 3))),
            row("no2", Array.from({ length: n }, dayNear(r, [0.038, 0.05, 0.062], 0.003, 3))),
            row("so2", Array.from({ length: n }, dayNear(r, [0.038, 0.042, 0.098], 0.004, 3))),
          ];
    const usual = { items: { dust: { q: [0, 5, 20, 40, 80] } } } as never;
    out.push({
      reading: pmReading(airDay(hours), kind),
      summary: airSummaryText({ kind, hours, usual }),
      gist: airGistText({ kind, hours, usual }),
      // 終わった日か（P1c-2 で足した引数）。乱数の並びを変えないように、日の番号で交互に。
      notes: notes(cams, measured, k % 2 === 0),
    });
  }
  return out;
}

describe("空気質の基準値の文と判定（移す前と同じ）", () => {
  it("乱数の 100 日（種 20261209、基準の近くに寄せた値）で、要点・まとめ・読み方・基準と用語の文が記録と同じ", () => {
    const file = join(__dirname, "golden/air-standards.json");
    const now = outputs();
    if (mayWrite(file, "AIR_WRITE")) writeFileSync(file, `${JSON.stringify(now)}\n`);
    expect(now).toEqual(JSON.parse(readFileSync(file, "utf8")));
  });
});
