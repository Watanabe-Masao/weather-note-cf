// 変わったファイルから WPE への影響を出す（外部レビュー 12/1 ER-05）。
// WPE_IMPACT_BASE（例 origin/main）があれば、その差分で影響を出して、WPE_IMPACT_OUT（CI では実行のまとめ）か画面に書く（npm run wpe-impact）。
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { codeOf, SOURCES } from "../../shared/wpe/vars";
import { impactOf, impactText } from "./impact";

const names = (xs: { id?: string; name?: string }[]) => xs.map((x) => x.id ?? x.name);

describe("変わったファイルから影響をたどる（ER-05）", () => {
  it("取得のコード → 変数 → 演算 → 組み合わせ（アメダスの取得を変えた）", () => {
    const im = impactOf(["worker/src/amedas.ts"], {});
    expect(names(im.vars)).toContain("hour.rain");
    // アメダスは直近2日の日別の速報も作る：日の気温（順位の材料）にも影響が出る（12/2 渡辺さん）
    expect(names(im.vars)).toEqual(expect.arrayContaining(["day.max", "day.min", "day.temp"]));
    expect(names(im.ops)).toEqual(expect.arrayContaining(["standing.stats@2", "standing.rank@3"]));
    expect(names(im.ops)).toEqual(expect.arrayContaining(["series.features@4", "hour.mean@4", "hour.median@4"]));
    expect(names(im.recipes)).toEqual(["recipe.wetCool@4", "recipe.rainCool@1"]);
  });

  it("日別だけのコードなら、日の演算だけ", () => {
    const im = impactOf(["worker/src/jma-tables.ts"], {});
    expect(names(im.ops)).toContain("standing.stats@2");
    const day = impactOf(["src/data/store.ts"], {});
    expect(names(day.vars)).toContain("day.max");
  });

  it("推定のディレクトリ（src/core の中）は、肌感の変数に当たる", () => {
    expect(names(impactOf(["src/core/estimate/engine.ts"], {}).vars)).toEqual(["hour.feel"]);
  });

  it("演算のコードとその import（打ち切りの計算）を変えた", () => {
    const im = impactOf(["shared/wpe/censored.ts"], {});
    expect(names(im.vars)).toEqual([]);
    expect(names(im.ops)).toEqual(expect.arrayContaining(["hour.mean@4", "hour.median@4"]));
    expect(im.ops.find((o) => o.name === "hour.mean@4")?.because).toEqual(["shared/wpe/censored.ts"]);
    expect(names(impactOf(["shared/wpe/ops/features.ts"], {}).recipes)).toEqual(["recipe.wetCool@4", "recipe.rainCool@1"]);
    // 気温の変化の計算だけを変えた：temp.change を使う雨と冷え込みだけ（wetCool は使わない）
    expect(names(impactOf(["shared/wpe/ops/tempChange.ts"], {}).recipes)).toEqual(["recipe.rainCool@1"]);
  });

  it("パターンの定義だけを変えた：演算は無く、パターンと、その定義を借りる組み合わせ（雨と冷え込み）", () => {
    const im = impactOf(["shared/wpe/patterns.ts"], {});
    expect(names(im.ops)).toEqual([]);
    expect(names(im.recipes)).toEqual(["recipe.rainCool@1"]);
    expect(names(im.patterns)).toEqual(expect.arrayContaining(["rain.burst@3", "humidity.highPersist@2"]));
  });

  it("組み合わせのファイルだけを変えた（ファイルごと：recipes.ts は wetCool、rainCool.ts は雨と冷え込み）", () => {
    const im = impactOf(["shared/wpe/recipes.ts"], {});
    expect(names(im.ops)).toEqual([]);
    expect(names(im.recipes)).toEqual(["recipe.wetCool@4"]);
    expect(names(impactOf(["shared/wpe/rainCool.ts"], {}).recipes)).toEqual(["recipe.rainCool@1"]);
  });

  it("関係の無いファイルは、どれにも当たらない", () => {
    const im = impactOf(["docs/runbook.md", "src/ui/NoValue.tsx"], {});
    expect(im).toEqual({ vars: [], ops: [], recipes: [], patterns: [], refs: [], users: [] });
    expect(impactText(["docs/runbook.md"], im)).toContain("当たるものはありません");
  });

  it("比べる基準：定義のファイルか、その計算のコードを変えた（ER-10）", () => {
    expect(names(impactOf(["shared/recent.ts"], {}).refs)).toEqual(["ref.recent5@2"]);
    expect(names(impactOf(["shared/wpe/reference.ts"], {}).refs)).toEqual(["ref.recent5@2", "ref.normals@1", "ref.sameHourBefore@1"]);
    expect(names(impactOf(["src/hourAverage.ts"], {}).refs)).toEqual(["ref.sameHourBefore@1"]);
    expect(names(impactOf(["shared/normals.ts"], {}).refs)).toEqual(["ref.normals@1"]);
  });

  it("使っている所は、影響を受けた演算の分だけ", () => {
    const im = impactOf(["worker/src/jma-tables.ts"], { "standing.stats@2": ["src/ui/tempStanding.ts"], "hour.mean@4": ["src/hourAverage.ts"] });
    expect(im.users).toEqual(["src/hourAverage.ts", "src/ui/tempStanding.ts"]);
    expect(impactText(["worker/src/jma-tables.ts"], im)).toContain("`src/ui/tempStanding.ts`");
  });

  it("取得の仕様の取得のコードは、どれも実在するファイルかディレクトリ（登録が古くならない）", () => {
    for (const s of SOURCES) for (const f of codeOf(s)) expect(existsSync(f), `${s.id} → ${f}`).toBe(true);
  });

  const base = process.env.WPE_IMPACT_BASE;
  if (base)
    it(`差分（${base}...HEAD）の影響を書く`, () => {
      const changed = execFileSync("git", ["diff", "--name-only", `${base}...HEAD`], { encoding: "utf8" }).split("\n").filter(Boolean);
      const text = impactText(changed, impactOf(changed));
      if (process.env.WPE_IMPACT_OUT) appendFileSync(process.env.WPE_IMPACT_OUT, `${text}\n`);
      else console.log(text);
    });
});
