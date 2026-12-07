// 解析資産の登録の試験（WPE M1a PR 1、設計 第3版 4章、設計審査 MD-07〜11・MD-16・M1A-13、反証 MD-T01〜T04）。
// 守ること：登録と資産の情報が1対1・研究記録どおりの検証状態（研究済みを暫定に戻さない）・研究で選んだ閾値が定義と同じ・
//   確かめた条件が実在の地点と取得の仕様・根拠の文書がある・依存が登録にあり輪が無い・今の画面の利用を止めない（公開のまま）・
//   画面から、共通のファイルを経由しても、段 2・3 の演算や公開していないパターン・組み合わせに届かない・宣言した依存と実際の import が同じ。
// 「わざと壊す」は、ここで偽の登録・偽のファイル・書き換えた文字を作って、検査が落とすことを確かめる。
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import stations from "../../shared/stations.json";
import { type Asset, type AssetMeta, ASSET_META, assetDepProblems, assetsOf, depsClosure } from "../../shared/wpe/assets";
import { opName } from "../../shared/wpe/op";
import { PATTERNS, PATTERN_USES, patternName } from "../../shared/wpe/patterns";
import { RECIPES } from "../../shared/wpe/recipes";
import { OP_REFS } from "../../shared/wpe/opRefs";
import { REFERENCES } from "../../shared/wpe/reference";
import { OPS } from "../../shared/wpe/registry";
import { REF_TEMP_RISE_NORMAL, TEMP_RISE_NORMAL_META } from "../../shared/wpe/tempNormals";
import { SOURCES } from "../../shared/wpe/vars";
import { sourceFiles } from "./calcSites";
import { importedOpModules, opPrints, opsReached, opUsers, PUBLIC_ENTRY, unnamedOpRefs, wpeReach } from "./opSources";
import { NOT_PUBLIC } from "../../shared/wpe/gate";

/**
 * 研究記録で確かめた検証状態（12/6 の設計審査 MD-07・08 と渡辺さんの承認）。登録がこれと違えば落ちる（MD-T01）。
 * 研究の結果が変わったら、研究の文書とここと登録を、同じ PR で直す。
 */
const RESEARCHED: Record<string, AssetMeta["verification"]> = {
  "temp.fallSharp@2": "validated", // Phase 3：固定・時期別の確かめ・本体と研究の 3,653 日の一致
  "temp.riseUnusual@2": "validated",
  "rain.burst@3": "validated", // 段階5：C1・C2・C4 合格
  "rain.steady@2": "validated",
  "rain.intermittent@3": "validated", // C3 の不合格は「時々雨」との対応だけ（claimsNot・限界に残す）
  "rain.intensifying@4": "validated", // C3 は当てていない。量の重心は改善の候補で、検証状態を下げる理由にしない
  "humidity.highPersist@2": "provisional", // 閾値の研究の記録が無い
  "wind.strongPersist@2": "provisional",
  "recipe.wetCool@4": "provisional",
};

/**
 * 研究で確かめた範囲と、研究で選んだ閾値の名前（研究の文書から。中間審査 MI-13）。登録の scope がこれより広い・閾値の名前が欠けると落ちる。
 * 研究で範囲を広げたら、研究の文書・ここ・登録を同じ PR で直す。
 */
const RESEARCH_SCOPE: Record<string, { where: string[]; source: string; spec: number; params: string[] }> = {
  "temp.fallSharp@2": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["win", "maxFall"] },
  "temp.riseUnusual@2": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["win", "x", "riseDev"] },
  "rain.burst@3": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["hitH", "concentration"] },
  "rain.steady@2": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["longest"] },
  "rain.intermittent@3": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["gap", "events"] },
  "rain.intensifying@4": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["lateShare"] },
};

/** 登録の値（パターンの features と条件の値）。研究で選んだ閾値は、ここと同じでなければならない。 */
const definitionValues = (name: string): Record<string, number> => {
  const d = PATTERNS.find((p) => patternName(p) === name);
  return d ? { ...d.features, ...Object.fromEntries(d.all.map((c) => [c.feature, c.value])) } : {};
};

/** 資産の情報の誤り（試験と「わざと壊す」で同じ検査を使う）。 */
function metaProblems(list: readonly Asset[], researched = RESEARCHED): string[] {
  const out: string[] = [];
  const stationIds = new Set(stations.map((s) => s.blockNo));
  const sourceIds = new Set(SOURCES.map((s) => s.id));
  for (const a of list) {
    const m = a.meta;
    if (!m) {
      out.push(`${a.name}：資産の情報が無い`);
      continue;
    }
    if (researched[a.name] && researched[a.name] !== m.verification) out.push(`${a.name}：研究記録は ${researched[a.name]}、登録は ${m.verification}`);
    if (!m.dataUses.length || !m.claimUses.length) out.push(`${a.name}：用途が無い`);
    if (m.verification === "validated") {
      if (!m.scope) out.push(`${a.name}：研究済みなのに、確かめた条件（scope）が無い`);
      else {
        for (const w of m.scope.where) if (!stationIds.has(w)) out.push(`${a.name}：地点 ${w} が地点の一覧に無い`);
        if (!sourceIds.has(m.scope.source)) out.push(`${a.name}：取得の仕様 ${m.scope.source} が登録に無い`);
        const rs = RESEARCH_SCOPE[a.name];
        if (!rs) out.push(`${a.name}：研究で確かめた範囲（RESEARCH_SCOPE）が無い`);
        else {
          for (const w of m.scope.where) if (!rs.where.includes(w)) out.push(`${a.name}：地点 ${w} は研究で確かめた範囲の外（無断の拡大）`);
          if (m.scope.source !== rs.source || m.scope.spec !== rs.spec) out.push(`${a.name}：取得の仕様 ${m.scope.source}@${m.scope.spec} は研究で確かめたもの（${rs.source}@${rs.spec}）と違う`);
          const sp = SOURCES.find((x) => x.id === rs.source)?.spec;
          if (sp !== rs.spec) out.push(`${a.name}：取得の仕様 ${rs.source} の版が変わった（研究は ${rs.spec}、今 ${sp}）。確かめ直すまで研究済みとして公開しない`);
          for (const k of rs.params) if (m.researchParams?.[k] === undefined) out.push(`${a.name}：研究で選んだ閾値 ${k} が登録に無い（省略）`);
        }
      }
      if (!m.evidence?.length) out.push(`${a.name}：研究済みなのに、根拠の文書が無い`);
      if (!m.researchParams || !Object.keys(m.researchParams).length) out.push(`${a.name}：研究済みなのに、研究で選んだ閾値が無い`);
    }
    for (const e of m.evidence ?? []) if (!existsSync(resolve(__dirname, "../..", e))) out.push(`${a.name}：根拠の文書 ${e} が無い`);
    const def = definitionValues(a.name);
    for (const [k, v] of Object.entries(m.researchParams ?? {})) if (def[k] !== v) out.push(`${a.name}：研究で選んだ ${k}=${v} が定義の値（${def[k]}）と違う`);
  }
  return out;
}

describe("解析資産の登録（M1a PR 1）", () => {
  const list = assetsOf();

  it("登録したすべての資産に情報があり、登録に無い名前の情報は無い（1対1）", () => {
    expect(list.filter((a) => !a.meta).map((a) => a.name)).toEqual([]);
    const names = new Set(list.map((a) => a.name));
    expect(Object.keys(ASSET_META).filter((k) => !names.has(k))).toEqual([]);
    expect(new Set(list.map((a) => a.name)).size).toBe(list.length);
  });

  it("今の数：演算 7・パターン 8・組み合わせ 2・基準 4（数を固定するのではなく、登録の漏れを見つけるため。足したら直す）", () => {
    const count = (k: Asset["kind"]) => list.filter((a) => a.kind === k).length;
    expect([count("op"), count("pattern"), count("recipe"), count("reference")]).toEqual([7, 8, 2, 4]);
  });

  it("研究記録どおりの検証状態・確かめた条件・研究で選んだ閾値・根拠の文書（MD-07〜10）", () => {
    expect(metaProblems(list)).toEqual([]);
    for (const name of Object.keys(RESEARCHED)) expect(list.some((a) => a.name === name), name).toBe(true);
  });

  it("わざと壊す（MD-T01）：研究済みの気温の型を暫定に・根拠を外す・閾値を変える・地点を変えると落ちる", () => {
    const fall = list.find((a) => a.name === "temp.fallSharp@2")!;
    const broken = (meta: Partial<AssetMeta>) => metaProblems([{ ...fall, meta: { ...fall.meta!, ...meta } }]);
    expect(broken({ verification: "provisional" })).toEqual(["temp.fallSharp@2：研究記録は validated、登録は provisional"]);
    expect(broken({ evidence: [] }).join()).toContain("根拠の文書が無い");
    expect(broken({ evidence: ["research/無い.md"] }).join()).toContain("research/無い.md が無い");
    expect(broken({ researchParams: { win: 2, maxFall: 4 } }).join()).toContain("maxFall=4 が定義の値（3.5）と違う");
    expect(broken({ scope: { where: ["99999"], source: "jma.hourly", spec: 1 } }).join()).toContain("地点 99999");
    // MI-13：実在する地点でも、研究で確かめていない地点を足す（無断の拡大）・閾値を省く・取得の仕様の版を変える
    expect(broken({ scope: { where: ["47893", "47898"], source: "jma.hourly", spec: 1 } }).join()).toContain("47898 は研究で確かめた範囲の外");
    expect(broken({ researchParams: { maxFall: 3.5 } }).join()).toContain("閾値 win が登録に無い");
    expect(broken({ scope: { where: ["47893"], source: "jma.hourly", spec: 2 } }).join()).toContain("研究で確かめたもの");
    expect(broken({ scope: undefined }).join()).toContain("scope");
    expect(metaProblems([{ ...fall, meta: undefined }])).toEqual(["temp.fallSharp@2：資産の情報が無い"]);
  });

  it("依存は登録にあり、輪が無い（演算・パターン・組み合わせ・基準をまとめて）", () => {
    expect(assetDepProblems(list)).toEqual([]);
    expect(depsClosure(list, "temp.fallSharp@2")).toEqual(["temp.change@2", "ref.tempRiseNormal@2"]);
  });

  it("わざと壊す（MD-T02）：登録に無い依存・輪・自分自身を見つける", () => {
    const a = (name: string, deps: string[]): Asset => ({ kind: "recipe", name, label: name, deps, meta: undefined });
    expect(assetDepProblems([a("x@1", ["none@1"])])).toEqual(["x@1 → none@1（登録に無い）"]);
    expect(assetDepProblems([a("x@1", ["y@1"]), a("y@1", ["x@1"])])).toEqual(["循環：x@1 → y@1 → x@1"]);
    expect(assetDepProblems([a("x@1", ["x@1"])])).toEqual(["循環：x@1 → x@1"]);
  });

  it("今の画面の利用を止めない：画面が使う演算・基準は公開のまま（MD-11）", () => {
    const users = opUsers();
    for (const name of Object.keys(users)) expect(ASSET_META[name]?.published, `${name} は画面（${users[name].join("・")}）で使っている`).toBe(true);
    const reach = wpeReach(sourceFiles("src"));
    const inRefFile = new Set(REFERENCES.map((r) => `${r.id}@${r.version}`));
    if (reach["shared/wpe/reference.ts"]) for (const a of list.filter((x) => x.kind === "reference" && inRefFile.has(x.name))) expect(a.meta?.published, a.name).toBe(true);
  }, 120_000);
});

describe("公開の印の決まり（完了審査の補修 1、MC-03・MF-03・MF-07）", () => {
  const list = assetsOf();

  it("段 2・3 の演算は公開の印を持たない（直接は公開しない。材料として使うなら componentOf）", () => {
    expect(list.filter((a) => a.kind === "op" && (a.stage ?? 1) > 1 && a.meta?.published).map((a) => a.name)).toEqual([]);
  });

  it("研究の状態が failed・on-hold・superseded の資産は公開の印を持たない", () => {
    expect(list.filter((a) => a.meta && NOT_PUBLIC.includes(a.meta.verification) && a.meta.published).map((a) => a.name)).toEqual([]);
  });

  it("componentOf に書いた資産は登録にあり、その資産が（たどって）実際に使っている", () => {
    for (const a of list)
      for (const owner of a.meta?.componentOf ?? []) {
        expect(list.map((x) => x.name), `${a.name} → ${owner}`).toContain(owner);
        expect(depsClosure(list, owner), `${owner} は ${a.name} を使っていない`).toContain(a.name);
      }
  });

  it("MC-03：画面から（共通のファイル経由・補助関数も）使う演算は、名前ごとに公開した段 1 の演算だけ", () => {
    const used = opsReached(sourceFiles("src"));
    const bad = Object.entries(used).filter(([n]) => { const a = list.find((x) => x.name === n); return !a?.meta?.published || (a.stage ?? 1) > 1; }).map(([n, f]) => `${n}（${f.join("・")}）`);
    expect(bad).toEqual([]);
  }, 120_000);

  it("MR-04：画面から届くファイルに、演算のファイルへの名前の分からない参照（import * as・既定の import・export *）が無い", () => {
    expect(unnamedOpRefs(sourceFiles("src"))).toEqual([]);
  }, 120_000);
});

// ── 間接の使用（MD-16・M1A-13、反証 MD-T03）────────────────────────────────────
/** 資産を定義しているファイル（リポジトリの相対パス）→ そこで定義した資産。演算は段 2・3 だけを見る（段 1 の公開は opUsers で名前ごとに見る）。 */
function guardedFiles(list: readonly Asset[]): Record<string, string[]> {
  const byFile: Record<string, string[]> = {};
  const add = (f: string, n: string) => (byFile[f] ??= []).push(n);
  for (const p of opPrints()) if ((OPS.find((o) => opName(o) === p.name)?.stage ?? 1) > 1) add(relative(".", p.file), p.name);
  for (const a of list) {
    if (a.meta?.published) continue;
    if (a.kind === "pattern") add("shared/wpe/patterns.ts", a.name);
    if (a.kind === "recipe") add(RECIPES.find((r) => `${r.id}@${r.version}` === a.name)?.file ?? "shared/wpe/recipes.ts", a.name);
    if (a.kind === "reference") add(a.name.startsWith("ref.tempRiseNormal@") ? "shared/wpe/tempNormals.ts" : "shared/wpe/reference.ts", a.name);
  }
  // 台帳そのもの（assets.ts）は、すべての登録を import する。画面からは読まない（公開の入口は PR 5 で決める）。
  add("shared/wpe/assets.ts", "（資産の台帳）");
  return byFile;
}

/** 入口のファイルから届いてはいけないファイル（届いた入口つき）。 */
function forbiddenReach(entries: readonly string[], list: readonly Asset[]): string[] {
  const reach = wpeReach(entries);
  return Object.entries(guardedFiles(list)).flatMap(([f, names]) => (reach[f] ? [`${reach[f].join("・")} → ${f}（${names.join("・")}）`] : []));
}

describe("段 2・3 の演算と公開していない資産を、画面から（経由しても）使わない（MD-16）", () => {
  const list = assetsOf();
  const tmp = resolve(__dirname, ".reach-tmp");
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it("src から届く shared のファイル（共通のファイル経由も）に、段 2・3 の演算・公開していないパターンと組み合わせ・台帳が無い", () => {
    expect(forbiddenReach(sourceFiles("src"), list)).toEqual([]);
  }, 120_000);

  it("わざと壊す（MD-T03）：画面 → 共通のファイル → パターン（段 2 の演算を使う）を見つける。型だけの import は数えない", () => {
    mkdirSync(join(tmp, "shared"), { recursive: true });
    mkdirSync(join(tmp, "src"), { recursive: true });
    const toRepo = (f: string) => relative(join(tmp, "shared"), resolve(__dirname, "../..", f)).replace(/\.ts$/, "");
    writeFileSync(join(tmp, "shared/wrap.ts"), `import { patternsOf } from "${toRepo("shared/wpe/patterns.ts")}";\nexport const w = patternsOf;\n`);
    writeFileSync(join(tmp, "shared/onlyType.ts"), `import type { PatternDef } from "${toRepo("shared/wpe/patterns.ts")}";\nexport type T = PatternDef;\n`);
    writeFileSync(join(tmp, "src/screen.tsx"), `import { w } from "../shared/wrap";\nexport const S = () => <div>{String(w)}</div>;\n`);
    writeFileSync(join(tmp, "src/typed.ts"), `import type { T } from "../shared/onlyType";\nimport { x } from "../shared/onlyType";\nexport const y: T | null = x ?? null;\n`);
    // パターンのファイルと、その先の段 2 の演算（series.features・temp.change）と、未公開の基準の表（tempNormals）に届く
    const hit = forbiddenReach([join(tmp, "src/screen.tsx")], list).map((x) => x.split(" → ")[1].split("（")[0]).sort();
    expect(hit).toEqual(["shared/wpe/ops/features.ts", "shared/wpe/ops/tempChange.ts", "shared/wpe/patterns.ts", "shared/wpe/tempNormals.ts"]);
    // 値の import はあっても、patterns.ts へは型だけでつながる → 届かない
    expect(forbiddenReach([join(tmp, "src/typed.ts")], list)).toEqual([]);
  });

  it("わざと壊す（MC-03）：画面 → 共通のファイル → 段 1 の演算の補助関数（未公開の演算の計算）を、名前で見つける", () => {
    mkdirSync(join(tmp, "shared"), { recursive: true });
    mkdirSync(join(tmp, "src"), { recursive: true });
    const toRepo = (f: string) => relative(join(tmp, "shared"), resolve(__dirname, "../..", f)).replace(/\.ts$/, "");
    writeFileSync(join(tmp, "shared/wrapRank.ts"), `import { ranksOf } from "${toRepo("shared/wpe/ops/standing.ts")}";\nexport const rk = ranksOf;\n`);
    writeFileSync(join(tmp, "shared/wrapStats.ts"), `export { statsOf } from "${toRepo("shared/wpe/ops/standing.ts")}";\n`);
    writeFileSync(join(tmp, "src/rank.ts"), `import { rk } from "../shared/wrapRank";\nexport const x = rk;\n`);
    writeFileSync(join(tmp, "src/stats.ts"), `import { statsOf } from "../shared/wrapStats";\nexport const y = statsOf;\n`);
    expect(Object.keys(opsReached([join(tmp, "src/rank.ts")]))).toEqual(["standing.rank@3"]);
    // re-export の経由も、使う演算の名前で見つける（statsOf は standing.stats@2 の計算）
    expect(Object.keys(opsReached([join(tmp, "src/stats.ts")]))).toEqual(["standing.stats@2"]);
  });

  it("わざと壊す（MR-04）：演算のファイルを import * as・export * で取り込むと見つける。名前付きと型だけは数えない", () => {
    mkdirSync(join(tmp, "shared"), { recursive: true });
    mkdirSync(join(tmp, "src"), { recursive: true });
    const toRepo = (f: string) => relative(join(tmp, "shared"), resolve(__dirname, "../..", f)).replace(/\.ts$/, "");
    const ops = toRepo("shared/wpe/ops/standing.ts");
    writeFileSync(join(tmp, "shared/nsAll.ts"), `import * as st from "${ops}";\nexport const all = st;\n`);
    writeFileSync(join(tmp, "shared/reAll.ts"), `export * from "${ops}";\n`);
    writeFileSync(join(tmp, "shared/named.ts"), `import { ranksOf } from "${ops}";\nimport type * as T from "${ops}";\nexport const r = ranksOf;\nexport type X = typeof T;\n`);
    writeFileSync(join(tmp, "src/ns.ts"), `import { all } from "../shared/nsAll";\nexport const a = all;\n`);
    writeFileSync(join(tmp, "src/re.ts"), `import { statsOf } from "../shared/reAll";\nexport const b = statsOf;\n`);
    writeFileSync(join(tmp, "src/named.ts"), `import { r } from "../shared/named";\nexport const c = r;\n`);
    expect(unnamedOpRefs([join(tmp, "src/ns.ts")])).toEqual([expect.stringMatching(/nsAll\.ts：import \* as st from/)]);
    expect(unnamedOpRefs([join(tmp, "src/re.ts")])).toEqual([expect.stringMatching(/reAll\.ts：export \* from/)]);
    expect(unnamedOpRefs([join(tmp, "src/named.ts")])).toEqual([]);
  });
});

// ── 公開の入口（WPE M3a、12/7）─────────────────────────────────────────────
describe("公開の入口（shared/wpe/public.ts）：画面は、ここを通るときだけ未公開の材料に届く", () => {
  const list = assetsOf();
  const src = readFileSync(PUBLIC_ENTRY, "utf8");
  const tmp = resolve(__dirname, ".public-tmp");
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it("入口の関数は、どれも checkUse を通し、断ったら結果を返さない", () => {
    const fns = [...src.matchAll(/^export function (\w+)\([\s\S]*?\n}\n/gm)];
    expect(fns.length).toBeGreaterThan(0);
    const names = fns.map((f) => f[1]);
    for (const [body, name] of fns) {
      // 入口を自分で通すか、入口を通すほかの関数だけを呼ぶ（系列を作ってから渡すもの）
      const via = names.filter((n) => n !== name && body.includes(`${n}(`));
      if (via.length) {
        expect(body, name).not.toMatch(/run\w*Traced\(|runRainCool\(/);
        continue;
      }
      expect(body, name).toMatch(/checkUse\(/);
      expect(body, name).toMatch(/channel: "public"/);
      expect(body, name).toMatch(/if \(!answer\.ok\) return \{ answer \};/);
      expect(body.indexOf("checkUse("), name).toBeLessThan(body.indexOf("if (!answer.ok)"));
    }
  });

  it("入口が出す資産は公開で、材料は公開した段 1 か、その資産の中でだけ使うもの（componentOf）", () => {
    const exposed = list.filter((a) => a.kind === "recipe" && a.meta?.published);
    expect(exposed.map((a) => a.name)).toEqual(["recipe.rainCool@1"]);
    for (const a of exposed) {
      const inRun = new Set([a.name, ...depsClosure(list, a.name)]);
      for (const d of depsClosure(list, a.name)) {
        const m = list.find((x) => x.name === d)!;
        const ok = (m.meta?.published && (m.kind !== "op" || (m.stage ?? 1) === 1)) || m.meta?.componentOf?.some((c) => inRun.has(c));
        expect(ok, `${a.name} の材料 ${d}`).toBe(true);
      }
    }
  });

  it("わざと壊す：画面 → 共通のファイル → 組み合わせのファイルを直に使うと見つける。入口を通せば見つけない", () => {
    mkdirSync(join(tmp, "shared"), { recursive: true });
    mkdirSync(join(tmp, "src"), { recursive: true });
    const toRepo = (f: string) => relative(join(tmp, "shared"), resolve(__dirname, "../..", f)).replace(/\.ts$/, "");
    writeFileSync(join(tmp, "shared/direct.ts"), `import { runRainCool } from "${toRepo("shared/wpe/rainCool.ts")}";\nexport const d = runRainCool;\n`);
    writeFileSync(join(tmp, "shared/viaEntry.ts"), `import { rainCoolPublic } from "${toRepo("shared/wpe/public.ts")}";\nexport const p = rainCoolPublic;\n`);
    writeFileSync(join(tmp, "src/direct.ts"), `import { d } from "../shared/direct";\nexport const x = d;\n`);
    writeFileSync(join(tmp, "src/viaEntry.ts"), `import { p } from "../shared/viaEntry";\nexport const y = p;\n`);
    const direct = wpeReach([join(tmp, "src/direct.ts")]);
    expect(direct["shared/wpe/ops/tempChange.ts"]).toBeDefined();
    expect(Object.keys(opsReached([join(tmp, "src/direct.ts")]))).toEqual(expect.arrayContaining(["series.features@4", "temp.change@2"]));
    const via = wpeReach([join(tmp, "src/viaEntry.ts")]);
    expect(Object.keys(via)).toEqual(["shared/wpe/public.ts"]);
    expect(opsReached([join(tmp, "src/viaEntry.ts")])).toEqual({});
  });
});

// ── 宣言した依存と、実際の import（MD-16・M1A-13、反証 MD-T04）─────────────────────
/** ファイルが実際に import している演算の名前（id@版）。演算のモジュールから値を1つでも import したら、そのモジュールの演算に依存する（補助関数も）。 */
const opsImportedBy = (src: string): string[] => {
  const byModule = new Map<string, string[]>();
  for (const p of opPrints()) {
    const m = /(?:^|\/)ops\/(\w+)\.ts$/.exec(p.file)?.[1];
    if (m) byModule.set(m, [...(byModule.get(m) ?? []), p.name]);
  }
  return [...new Set(importedOpModules(src).flatMap((m) => byModule.get(m) ?? []))].sort();
};
/** 宣言に無い、実際の依存（無ければ []）。 */
const undeclared = (src: string, declared: readonly string[]) => opsImportedBy(src).filter((n) => !declared.includes(n));
const fileOf = (r: (typeof RECIPES)[number]) => r.file ?? "shared/wpe/recipes.ts";
const srcOf = (f: string) => readFileSync(resolve(__dirname, "../..", f), "utf8");

describe("宣言した依存（uses・patterns）と、実際に import している演算が同じ（MD-T04・MI-14：組み合わせごと）", () => {
  const patternsSrc = srcOf("shared/wpe/patterns.ts");

  it("パターン：import している演算 ＝ PATTERN_USES、どのパターンの演算も PATTERN_USES にある", () => {
    expect(opsImportedBy(patternsSrc)).toEqual([...PATTERN_USES].sort());
    for (const a of assetsOf().filter((x) => x.kind === "pattern")) for (const d of a.deps) expect(PATTERN_USES, a.name).toContain(d);
  });

  it("組み合わせごと：自分のファイルが import している演算 ＝ 自分の uses。借りるパターンは登録にある。ファイルは組み合わせごとに別", () => {
    const files = RECIPES.map(fileOf);
    for (const r of RECIPES) {
      const name = `${r.id}@${r.version}`;
      expect(opsImportedBy(srcOf(fileOf(r))), name).toEqual([...r.uses].sort());
      for (const p of r.patterns ?? []) expect(PATTERNS.map(patternName), `${name} → ${p}`).toContain(p);
    }
    // 1つのファイルに組み合わせを2つ置くと、ファイルの import では組み合わせごとの依存を分けられない（置くなら照らし方を変える）
    expect(new Set(files).size).toBe(files.length);
  });

  it("わざと壊す：宣言から実際の依存を消す・宣言に無い演算（補助関数でも）を import すると見つける", () => {
    const wet = srcOf("shared/wpe/recipes.ts");
    expect(undeclared(wet, [])).toEqual(["series.features@4"]);
    expect(undeclared(`import { tempChangePairs } from "./ops/tempChange";\n${wet}`, ["series.features@4"])).toEqual(["temp.change@2"]);
    const rc = srcOf("shared/wpe/rainCool.ts");
    expect(undeclared(rc, ["series.features@4"])).toEqual(["temp.change@2"]);
    // 型だけの import は依存に数えない
    expect(opsImportedBy(`import type { tempChange } from "./ops/tempChange";\n`)).toEqual([]);
  });
});

// ── 演算が使う基準（完了審査 MC-05、補修 2）──────────────────────────────────────────
/** 演算のファイルが値として import している基準の名前（reference.ts の REF_* と、tempNormals.ts の表）。 */
const refsImportedBy = (src: string): string[] => {
  const out = new Set<string>();
  const byExport = new Map<string, string>([
    ...REFERENCES.map((r): [string, string] => [Object.entries(REF_EXPORTS).find(([, v]) => v === r)?.[0] ?? "", `${r.id}@${r.version}`]),
    ["TEMP_RISE_NORMAL_W1", `${REF_TEMP_RISE_NORMAL.id}@${REF_TEMP_RISE_NORMAL.version}`],
    ["TEMP_RISE_NORMAL_STATION", `${REF_TEMP_RISE_NORMAL.id}@${REF_TEMP_RISE_NORMAL.version}`],
  ]);
  for (const m of src.matchAll(/import\s+\{([^}]*)\}\s+from\s+"\.\.\/(reference|tempNormals)"/g))
    for (const name of m[1].split(",").map((x) => x.trim()).filter((x) => x && !x.startsWith("type "))) {
      const ref = byExport.get(name);
      if (ref) out.add(ref);
    }
  return [...out].sort();
};
import * as REF_EXPORTS from "../../shared/wpe/reference";

describe("演算が使う基準（MC-05）：宣言（opRefs.ts）と実際の import が同じ。台帳の依存に入る", () => {
  it("演算のファイルが import している基準 ＝ そのファイルの演算の OP_REFS", () => {
    for (const p of opPrints()) {
      const src = readFileSync(p.file, "utf8");
      expect([...(OP_REFS[p.name] ?? [])].sort(), p.name).toEqual(refsImportedBy(src));
    }
  });

  it("基準の版は、表の版と同じ。演算の依存（deps）に基準が入り、基準は登録にある", () => {
    expect(REF_TEMP_RISE_NORMAL.version).toBe(TEMP_RISE_NORMAL_META.version);
    const list = assetsOf();
    for (const [op, refs] of Object.entries(OP_REFS)) for (const r of refs) expect(list.find((a) => a.name === op)?.deps, op).toContain(r);
    expect(assetDepProblems(list)).toEqual([]);
  });

  it("わざと壊す：基準を import しているのに宣言に無いと見つける", () => {
    expect(refsImportedBy(`import { REF_SAME_HOUR } from "../reference";\nimport { TEMP_RISE_NORMAL_W1 } from "../tempNormals";`)).toEqual(["ref.sameHourBefore@1", "ref.tempRiseNormal@2"]);
    expect(refsImportedBy(`import type { ReferenceDef } from "../reference";`)).toEqual([]);
  });
});
