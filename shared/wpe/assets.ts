// 解析資産の登録（WPE M1a PR 1、設計 第3版 4章、2026-12-06）。
// 計画第4版 3-4：今ある登録（演算 OPS・パターン PATTERNS・組み合わせ RECIPES・比べる基準 REFERENCES）を正本にし、
//   検証状態・用途・公開の承認・確かめた条件・根拠を、ここに名前（id@版）ごとに足す。台帳（docs/wpe-map.md）はここから作る。
// 演算の定義（defineOp）の中に書かない理由：公開の承認や用途を変えても、演算の意味の版や指紋を動かさないため（設計審査 M1A-09）。
//   意味や閾値が変わったら、定義の側で版を上げ、ここも新しい名前で書き直す（試験が、登録とここが1対1かを見張る）。
// 守ること（設計審査 MD-07〜11、12/6 渡辺さんの承認）：
//   - 保証を、実際に確かめた範囲より広げない。すでに得た保証を、要らないのに狭めない（研究済みを暫定に戻さない）。
//   - 検証状態は1つの印にしない。どの条件（scope）・どの値（researchParams）で確かめたかと組にする。
//   - 「研究が要らない（no-research）」は「試験なしで公開してよい」ではない（品質は golden・parity・反証試験で確かめる）。
//   - 演算の品質の保証と、型・組み合わせの妥当さの検証状態は別（材料が研究済みでも、組み合わせは自分の状態を持つ）。
import { type Op, opName } from "./op";
import { PATTERNS, type PatternDef, patternName, PATTERN_USES } from "./patterns";
import { type Recipe, RECIPES, recipeName } from "./recipes";
import { type ReferenceDef, REFERENCES, referenceName } from "./reference";
import { OP_REFS } from "./opRefs";
import { OP_CARDS } from "./opCards";
import { REF_TEMP_RISE_NORMAL } from "./tempNormals";

/** 研究の検証状態（計画 3-4）。 */
export type Verification =
  | "no-research" // 研究が要らない（観測した数を正しく計算する。品質は試験で確かめる）
  | "provisional" // 暫定（閾値が仮。条件を明示した限定の利用）
  | "validated" // 研究・検証済み（scope の範囲で）
  | "failed" // 評価不合格（検証済みの型として使わない）
  | "on-hold" // 保留（証拠がそろうまで使うのを制限）
  | "superseded"; // 旧版（過去の結果の再現にだけ）

/** データの条件（どのデータに当ててよいか）。設計審査 MD-14：主張の条件と分け、呼ぶときは両方を確かめる。 */
export type DataUse = "past-observed" | "today-partial" | "forecast";
/** 主張の条件（利用者に何を言ってよいか）。 */
export type ClaimUse = "fact" | "rarity" | "cause";

export type AssetKind = "op" | "pattern" | "recipe" | "reference";

export interface AssetMeta {
  verification: Verification;
  /**
   * 研究済み（validated）のとき、確かめた条件：地点（ブロック番号）と取得の仕様（vars.ts の SOURCES の id）とその版。
   * 取得の仕様の版が変われば、確かめた範囲の外になる（公開の入口が断る。中間審査 MI-13）。
   * 時間の意味・品質・時間の幅は、定義（演算の time・quality、パターンの features）が持つので、ここに二重に書かない。
   */
  scope?: { where: readonly string[]; source: string; spec: number };
  /**
   * 研究で選んだ閾値だけ（定義の features・条件の名前 → 値）。単位や集計の幅のような一般のパラメータは入れない（MD-10）。
   * 呼ぶときに、これと違う値に上書きした結果は、研究済みとして扱わない（PR 5 で入口が確かめる）。試験は、定義の値と同じかを見張る。
   */
  researchParams?: Readonly<Record<string, number>>;
  dataUses: readonly DataUse[];
  claimUses: readonly ClaimUse[];
  /**
   * 公開の承認（共通の決まり v4 の S6）：それ自身を、公開の経路で直接使ってよい。研究済みでも false なら、画面・API に出さない。
   * 今の画面の利用は true のまま保つ（MD-11）。段 2・3 の演算と、研究の状態が failed・on-hold・superseded の資産は true にしない（試験が見張る。補修 1、MF-03・07）。
   */
  published: boolean;
  /**
   * 承認した資産の中でだけ使ってよい（補修 1、MF-03）：直接は公開しないが、ここに書いた資産（id@版）が公開の経路で使うときの材料にはなる。
   * 公開の入口は、依存がすべて「公開」か「その資産の componentOf に入っている」かを確かめる。
   */
  componentOf?: readonly string[];
  /** 限界・まだ確かめていないこと。 */
  limits?: string;
  /** 認めていない言い方・主張（例：断続を「時々雨」と言い換える）。 */
  claimsNot?: readonly string[];
  /** 根拠の文書（リポジトリの相対パス）。試験がファイルの有無を見張る。 */
  evidence?: readonly string[];
}

const PHASE3 = ["research/wpe-phase3/評価の結果.md", "research/wpe-phase3/固定するもの.md"] as const;
const STAGE5 = ["research/wpe-stage5/評価の結果.md", "research/wpe-stage5/評価の決まり.md"] as const;
const KOCHI_HOURLY = { where: ["47893"], source: "jma.hourly", spec: 1 } as const;
const QUALITY = "品質は golden・指紋・parity（Node・workerd・ブラウザ）で確かめる";
const RAIN_LIMITS = "高知（47893）の気象庁の時別観測で、2016〜2022 の調整・2023〜2025 の評価（段階5、12/2）。出る割合の安定（C1）・閾値のまわりの感度（C2）・欠測で決まらない日の少なさ（C4）を確かめた。予報・ほかの地点では確かめていない";

/** 名前（id@版）ごとの資産の情報。登録（OPS・PATTERNS・RECIPES・REFERENCES）と1対1（試験が見張る）。 */
export const ASSET_META: Readonly<Record<string, AssetMeta>> = {
  // 演算（研究は要らない。観測した数の計算）
  "standing.stats@2": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: QUALITY },
  "standing.rank@3": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: `${QUALITY}。画面（src/ui/tempStanding.ts）は、この演算の計算（ranksOf）を直に使っている（12/6 完了審査の補修 1 で、名前ごとの見張りが見つけた。今の画面の利用を止めないため公開のまま：MD-11。12/7 限定の確認で方針を承認。@3 で最後の日が使えなければ足りないに）` },
  "hour.mean@4": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: QUALITY },
  "hour.median@4": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: QUALITY },
  // 期間の集計（M6 Phase 7 P0c）。画面・文は公開の入口（public.ts の aggregateOf）だけから使う（見張り：test/wpe/agg.test.ts）
  "agg.mean@1": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: `${QUALITY}。月・年・曜日・選んだ日々の、日の値の平均。欠けがあれば推定（estimated）、欠けが予定の日数の 10% を超えたら札（over）を付け、差・言葉・順位には使わない（集計の契約 Q7 B2）` },
  "agg.sum@1": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: `${QUALITY}。日の値の合計。欠けがあれば下限（lower）で、「合計」とは言わない（集計の契約 Q2）。負にならない量だけ` },
  "agg.count@2": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: `${QUALITY}。線（以上か未満か）を満たす日の数。欠けた日は不明として数え、成立の日数は下限（集計の契約 2-5 の 3 値）` },
  // 終わりから続いた日の数（2026-12-18 ウィジェットに要る型の 1 つ目）。画面にはまだつながない。契約は shared/wpe/ops/streak.ts の頭。
  // 文字は最初に読む JS に入るので短く（上限 scripts/bundle-budget.json）
  "agg.streak@1": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: `${QUALITY}。欠けは下限・上限。下限 0 は否定にしない` },
  "agg.extreme@2": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: `${QUALITY}。欠けと締めの前の速報は、最低が上限・最高が下限` },
  // 前の日との差（12/20 渡辺さん「今つくる」）。契約は shared/wpe/ops/dayDelta.ts の頭
  "day.delta@1": { verification: "no-research", dataUses: ["past-observed", "today-partial"], claimUses: ["fact"], published: true, limits: `${QUALITY}。暦で隣り合う2日だけ。欠け・締めの前・予報の日は理由つきで分からない` },
  // 前の日より下がった（上がった）日の続き（12/20 続き型）。契約は shared/wpe/ops/dayRun.ts の頭
  "day.run@1": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: `${QUALITY}。差0は続きを切る。欠けは下限・上限。下限 0 は否定にしない` },
  "radiation.midday@1": { verification: "no-research", dataUses: ["past-observed", "today-partial", "forecast"], claimUses: ["fact"], published: true, limits: `${QUALITY}。日本時間 10〜14時の水平面の全天日射の平均（W/㎡）。朝夕・1日全体・瞬間最大・直射光だけの強さは表さない。予報は Open-Meteo の日射（前1時間の平均）を取得の契約の換算で受け、観測と混ぜない（外部審査 12/6）` },
  "series.features@4": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: false, componentOf: ["recipe.rainCool@1"], limits: `${QUALITY}。段 2（予定の型）` },
  "temp.change@2": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: false, componentOf: ["recipe.rainCool@1", "temp.fallSharp@2"], limits: `${QUALITY}。段 2（予定の型）。直接は公開しない（12/8 M3b 設計審査：temp.fallSharp@2 の構成資産としてだけ使う）` },

  // パターン：雨の4型（段階5。12/6 渡辺さん：validated、断続と「時々雨」の対応の不合格は限界として残す）
  "rain.burst@3": { verification: "validated", scope: KOCHI_HOURLY, researchParams: { hitH: 4, concentration: 0.7 }, dataUses: ["past-observed"], claimUses: ["fact"], published: false, limits: RAIN_LIMITS, evidence: STAGE5 },
  "rain.steady@2": { verification: "validated", scope: KOCHI_HOURLY, researchParams: { longest: 6 }, dataUses: ["past-observed"], claimUses: ["fact"], published: false, limits: RAIN_LIMITS, evidence: STAGE5 },
  "rain.intermittent@3": {
    verification: "validated",
    scope: KOCHI_HOURLY,
    researchParams: { gap: 3, events: 2 },
    dataUses: ["past-observed"],
    claimUses: ["fact"],
    published: false,
    limits: `${RAIN_LIMITS}。天気概況の「時々雨」との対応は不合格（C3：55 事例中 13、23.6%）。3時間以上やんで降り直したことは言えるが、「時々」とは言えない`,
    claimsNot: ["時々雨（天気概況の「時々」と同じものとは言えない）"],
    evidence: STAGE5,
  },
  "rain.intensifying@4": {
    verification: "validated",
    scope: KOCHI_HOURLY,
    researchParams: { lateShare: 0.4 },
    dataUses: ["past-observed"],
    claimUses: ["fact"],
    published: false,
    limits: `${RAIN_LIMITS}。天気概況との対応（C3）は当てていない。量の重心 ≥0.6 は、定義を見直すときの改善の候補（今の定義の検証状態を下げる理由にしない）`,
    evidence: STAGE5,
  },
  // パターン：持続の2つ（閾値の研究の記録が無い → 暫定。演算 series.features の品質の保証とは別）
  "humidity.highPersist@2": { verification: "provisional", dataUses: ["past-observed"], claimUses: ["fact"], published: false, limits: "閾値（90%・6回）は仮。研究の記録が無い。湿度の急変の研究（2026-12-30 に終えた）とは別の型" },
  "wind.strongPersist@2": { verification: "provisional", dataUses: ["past-observed"], claimUses: ["fact"], published: false, limits: "閾値（10 m/s・3回）は仮。研究の記録が無い。2023-03-02 に風速計の場所と高さが変わった" },
  // パターン：気温の2型（Phase 3。固定・時期別の確かめ・本体と研究の 3,653 日の一致）
  "temp.fallSharp@2": {
    verification: "validated",
    scope: KOCHI_HOURLY,
    researchParams: { win: 2, maxFall: 3.5 },
    dataUses: ["past-observed"],
    claimUses: ["fact"],
    // 12/8 M3b 設計審査で公開（1日の画面の気温グラフ。入口は shared/wpe/public.ts の tempFallOfDay）
    published: true,
    limits: "高知（47893）の気象庁の時別観測。時期別の確かめ（K1 の内：−3.5%）は版 2 での数え直しで、新しい独立の評価ではない。前向きの評価はまだ。予報・ほかの地点では確かめていない。日の入りのあとの冷え込みが山（画面での言い方は別に決める）",
    claimsNot: ["寒冷前線の通過", "雨による冷え込み（原因）"],
    componentOf: ["recipe.rainCool@1"],
    evidence: PHASE3,
  },
  "temp.riseUnusual@2": {
    verification: "validated",
    scope: KOCHI_HOURLY,
    researchParams: { win: 1, x: 2, riseDev: 2 },
    dataUses: ["past-observed"],
    claimUses: ["fact"],
    published: false,
    limits: "高知（47893）の気象庁の時別観測。いつもの上がりは高知の表だけ（ほかの地点は判定できない）。時期別の確かめ（K1 の内：−17.7%）は版 2 での数え直し。前向きの評価はまだ。予報では確かめていない",
    evidence: PHASE3,
  },

  // 組み合わせ
  "recipe.wetCool@4": { verification: "provisional", dataUses: ["past-observed"], claimUses: ["fact"], published: false, limits: "数（rainRise・tempDrop・humRise・lag・win）は仮。材料の演算 series.features の品質の保証とは別に、組み合わせとしての妥当さは確かめていない", claimsNot: ["前線の通過", "雨が冷やした（原因）"] },

  "recipe.rainCool@1": {
    verification: "provisional",
    dataUses: ["past-observed"],
    claimUses: ["fact"],
    // 公開（12/7 渡辺さん、M3a）：画面に「仮の決まり」と出したうえで。入口は shared/wpe/public.ts の rainCoolPublic だけ。材料はこの中でだけ使う（componentOf）
    published: true,
    limits:
      "言うのは「雨の積算区間と、気温が下がった観測の間の区間が、時間の上で重なった」だけ（区間の関係）。下がりの定義は研究済みの temp.fallSharp@2（高知の時別観測）、その検証状態は材料のまま。組み合わせとしての意味（雨の時間の気温の下がりとして何を拾うか）は確かめていない。rainAt・lag は仮（画面には「仮の決まり」と出す）。M1a の見本（M1a PR 4）。12/7 公開（M3a、入口は shared/wpe/public.ts）",
    claimsNot: ["雨と冷え込みが同時に起きた", "雨が冷やした（原因）", "前線の通過"],
  },

  // 比べる基準（今の画面で使っている：β の報告・時刻ごとの比べ・気温の立ち位置）
  "ref.recent5@4": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: "Weather Note の計算（加重平均）。重みは ER-14 の毎年の確かめで見る" },
  "ref.normals@1": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: "気象庁の平年値（1991〜2020）" },
  "ref.tempRiseNormal@2": {
    verification: "no-research",
    dataUses: ["past-observed"],
    claimUses: ["fact"],
    published: false,
    componentOf: ["temp.change@2"],
    limits: "Phase 3 の研究で作った表（高知 47893 の 2016〜2022）。temp.change@2 の riseDev の材料だけ。ほかの地点には当てない（表が無い地点は判定できない）",
    evidence: PHASE3,
  },
  "ref.sameHourBefore@1": { verification: "no-research", dataUses: ["past-observed"], claimUses: ["fact"], published: true, limits: "その日の前の 7・14・30 日の同じ時刻" },
};

export interface Asset {
  kind: AssetKind;
  /** id@版 */
  name: string;
  label: string;
  /** 使う資産の名前（演算の uses と基準（opRefs.ts）、パターンの演算、組み合わせの uses）。 */
  deps: readonly string[];
  /** 演算の段（A06）。演算だけ。 */
  stage?: 1 | 2 | 3;
  meta: AssetMeta | undefined;
}

const patternOp = (d: PatternDef): string => (d.op ? opName(d.op) : PATTERN_USES[0]);

/** 登録したすべての資産（台帳の行）。meta が無い資産は試験で落とす。 */
export function assetsOf(
  ops: readonly Pick<Op<string>, "id" | "version" | "label" | "uses" | "stage">[] = OP_CARDS,
  patterns: readonly PatternDef[] = PATTERNS,
  recipes: readonly Recipe[] = RECIPES,
  refs: readonly ReferenceDef[] = [...REFERENCES, REF_TEMP_RISE_NORMAL],
  meta: Readonly<Record<string, AssetMeta>> = ASSET_META,
): Asset[] {
  return [
    ...ops.map((o) => ({ kind: "op" as const, name: opName(o), label: o.label, deps: [...(o.uses ?? []), ...(OP_REFS[opName(o)] ?? [])], stage: o.stage, meta: meta[opName(o)] })),
    ...patterns.map((d) => ({ kind: "pattern" as const, name: patternName(d), label: d.label, deps: [patternOp(d)], meta: meta[patternName(d)] })),
    ...recipes.map((r) => ({ kind: "recipe" as const, name: recipeName(r), label: r.label, deps: [...r.uses, ...(r.patterns ?? [])], meta: meta[recipeName(r)] })),
    ...refs.map((r) => ({ kind: "reference" as const, name: referenceName(r), label: r.label, deps: [], meta: meta[referenceName(r)] })),
  ];
}

/** 資産の依存の誤り：登録に無い名前を使う・循環（自分自身を含む）。無ければ []。 */
export function assetDepProblems(list: readonly Asset[]): string[] {
  const names = new Set(list.map((a) => a.name));
  const out = list.flatMap((a) => a.deps.filter((d) => !names.has(d)).map((d) => `${a.name} → ${d}（登録に無い）`));
  const next = new Map(list.map((a) => [a.name, a.deps]));
  const state = new Map<string, "open" | "done">();
  const path: string[] = [];
  const visit = (n: string): string[] | null => {
    if (state.get(n) === "open") return [...path.slice(path.indexOf(n)), n];
    if (state.get(n) === "done") return null;
    state.set(n, "open");
    path.push(n);
    for (const m of next.get(n) ?? []) {
      const c = visit(m);
      if (c) return c;
    }
    path.pop();
    state.set(n, "done");
    return null;
  };
  for (const a of list) {
    const c = visit(a.name);
    if (c) return [...out, `循環：${c.join(" → ")}`];
  }
  return out;
}

/** 資産が（たどって）使うすべての資産の名前。 */
export function depsClosure(list: readonly Asset[], name: string, seen = new Set<string>()): string[] {
  for (const d of list.find((a) => a.name === name)?.deps ?? []) if (!seen.has(d)) (seen.add(d), depsClosure(list, d, seen));
  return [...seen];
}
