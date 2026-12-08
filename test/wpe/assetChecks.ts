// 解析資産の情報の検査（test/wpe/assets.test.ts から移した：試験 C（研究成果の更新、test/wpe/m6-version.test.ts）も同じ検査を使う）。
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import stations from "../../shared/stations.json";
import type { Asset, AssetMeta } from "../../shared/wpe/assets";
import { PATTERNS, patternName } from "../../shared/wpe/patterns";
import { SOURCES } from "../../shared/wpe/vars";

/**
 * 研究記録で確かめた検証状態（12/6 の設計審査 MD-07・08 と渡辺さんの承認）。登録がこれと違えば落ちる（MD-T01）。
 * 研究の結果が変わったら、研究の文書とここと登録を、同じ PR で直す。
 */
export const RESEARCHED: Record<string, AssetMeta["verification"]> = {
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
export const RESEARCH_SCOPE: Record<string, { where: string[]; source: string; spec: number; params: string[] }> = {
  "temp.fallSharp@2": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["win", "maxFall"] },
  "temp.riseUnusual@2": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["win", "x", "riseDev"] },
  "rain.burst@3": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["hitH", "concentration"] },
  "rain.steady@2": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["longest"] },
  "rain.intermittent@3": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["gap", "events"] },
  "rain.intensifying@4": { where: ["47893"], source: "jma.hourly", spec: 1, params: ["lateShare"] },
};

/** 登録の値（パターンの features と条件の値）。研究で選んだ閾値は、ここと同じでなければならない。 */
export const definitionValues = (name: string): Record<string, number> => {
  const d = PATTERNS.find((p) => patternName(p) === name);
  return d ? { ...d.features, ...Object.fromEntries(d.all.map((c) => [c.feature, c.value])) } : {};
};

/** 資産の情報の誤り（試験と「わざと壊す」で同じ検査を使う）。 */
export function metaProblems(list: readonly Asset[], researched = RESEARCHED): string[] {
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
