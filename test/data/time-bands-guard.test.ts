// 時間の区切りの決まり（docs/time-bands.md）を、コードを読んで機械で見張る（#628 の残り 2、2026-12-01）。
//  1. 1つの計算・文・表は1つの基準だけ：時刻基準の組と太陽基準の組を同じファイルで使うなら、oneBasis で確かめている。
//  2. 時刻基準の組を使う所では、太陽の言葉（朝・昼・夕方・夜・日中 …）を画面の文字に使わない（時刻で書く）。
// 区切りの組の名前そのもの（BAND_SETS の label）は time-bands.test.ts で見ている。ここは使う側。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOTS = ["src", "shared", "worker/src"];
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
const ALL = ROOTS.flatMap(files).filter((f) => !f.endsWith("shared/timeBands.ts"));

/** 注釈を除いた中身（文字列の中の「//」は残す）。 */
const code = (src: string) =>
  src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((l) => l.replace(/(^|[^:"'`])\/\/.*$/, "$1"))
    .join("\n");

/** 時刻基準の組（気象庁の時間細分は気象庁の言葉のままなので除く）と、太陽基準の組・言い方。 */
const CLOCK = /\b(CLOCK_DAY|CLOCK_HALF|CLOCK_6H|CLOCK_3H|JMA_MAX|JMA_MIN)\b/;
const SUN = /\b(SUN_DAY|SUN_BANDS|sunDaytime|sunBandAt|sunBandName|sunBandsText|DAYTIME_IDS)\b/;
const SUN_WORDS = /日中|朝|昼|夕方|夜|宵|明け方|未明/;

describe("時間の区切りを使う側（#628）", () => {
  it("時刻基準と太陽基準の組を同じファイルで使うなら、oneBasis で1つの基準かを確かめている", () => {
    const mixed = ALL.filter((f) => {
      const c = code(readFileSync(f, "utf8"));
      return CLOCK.test(c) && SUN.test(c) && !/\boneBasis\(/.test(c);
    });
    expect(mixed).toEqual([]);
  });

  it("時刻基準の組を使うファイルの文字（注釈を除く）に、太陽の言葉が無い（時刻で書く）", () => {
    const bad: string[] = [];
    for (const f of ALL) {
      const c = code(readFileSync(f, "utf8"));
      if (!CLOCK.test(c) || SUN.test(c)) continue; // 混ぜているファイルは上の試験で見る
      c.split("\n").forEach((l, i) => {
        if (SUN_WORDS.test(l)) bad.push(`${f}:${i + 1} ${l.trim()}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it("見張りが働く：混ぜた例・太陽の言葉の例を見つける", () => {
    const mix = code(`import { JMA_MAX, SUN_DAY } from "x";\nconst a = JMA_MAX; // SUN_DAY\nconst b = SUN_DAY;`);
    expect(CLOCK.test(mix) && SUN.test(mix) && !/\boneBasis\(/.test(mix)).toBe(true);
    const ok = code(`import { JMA_MAX } from "x";\n// 朝の最低（注釈は見ない）\nconst t = "最低（0〜9時）";`);
    expect(ok.split("\n").some((l) => SUN_WORDS.test(l))).toBe(false);
    const ng = code(`import { JMA_MIN } from "x";\nconst t = "朝の最低";`);
    expect(ng.split("\n").some((l) => SUN_WORDS.test(l))).toBe(true);
    expect(code(`const u = "https://example.jp/a"; // 夜`)).toContain("https://example.jp/a");
  });
});
