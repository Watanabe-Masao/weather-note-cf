// 第2層：パターン（外部レビュー第2回 R2-08、マージ判断の注意 2026-12-02）。
//
// パターンは「特徴量（第1層 series.features）に対する条件の組」を、版を持つ定義として書く（条件2：閾値を演算の中に固定しない）。
//   - 特徴量の計算（ops/features.ts）と、型の判定の条件（ここ）を分ける（条件1）。
//   - 型は排他にしない：定義ごとに独立して判定し、持続と強まりが同時に成り立ってよい（R2-08）。
//   - 判定は3つ：成り立つ（match）・成り立たない（no）・判定できない（unknown＝データ不足）（条件5）。
//     第3回 R3-08：条件ごとにも3つ（成立・不成立・不明）。AND は3値の論理（不成立が1つでもあれば不成立、なければ不明が1つでもあれば不明）。
//     特徴量が無いわけを分ける：定義されない（雨が無い → 集中度が無い）は不成立、データ不足は不明。
//     欠測で下限になっている特徴量（確かめた分の回数・時間）は、「以上」の条件を満たせば成立、満たさなければ不明（上限は逆）。
//     欠測で推定にとどまる特徴量（平均・傾き・前後の差 …）は、厳密な判定に使わず不明（第4回 R3-07 継続）。
//   - 版（第4回）：パターンの id と版だけで意味を識別できるようにする。条件の数・向きを変えたときだけでなく、使う特徴量の意味
//     （計算・欠測の扱い）が変わったときも上げる（docs/engineering-principles.md の版の基準）。
//   - 成り立った理由と、成り立たなかった理由を、条件ごとに残す（条件4）。
//   - 同じ特徴量の演算を、降水・湿度・風に使う（承認の注意②：降水の持続時間の演算を、高湿度・強風の持続時間に）。
// 閾値の数は仮（高知の観測で確かめる、段階5）。合成データで分けられることは、実際の気象での妥当性の証明ではない（条件6）。
import { type Op, opName, run } from "./op";
import { seriesFeatures } from "./ops/features";
import { tempChange } from "./ops/tempChange";
import type { Finding, Series, Shortage } from "./types";

export type Cmp = ">=" | ">" | "<=" | "<" | "==";

export interface Condition {
  /** 特徴量の名前（series.features の主張のキー：events・longest・concentration・build …）。 */
  feature: string;
  cmp: Cmp;
  value: number;
  /** その数の出どころ。 */
  basis: string;
}

export interface PatternDef {
  id: string;
  version: number;
  label: string;
  /** 使う変数（系列の var）。 */
  var: string;
  /** 特徴量の演算に渡す閾値など（演算のパラメータの上書き）。 */
  features: Record<string, number>;
  /** 特徴量の演算（省くと series.features）。気温の変化は temp.change（wpe-30）。 */
  op?: Op<string>;
  /**
   * 日の型にするとき、その日の 0時より前に借りる時間（WPE Phase 3 レビュー R3-04）。変化の組の始まりが前日にあってよい型（気温の変化）は
   * win と同じ。省くと 0（その日の中だけ：雨の4型・持続）。patternsOfDay が、型ごとにこの期間で系列を切る。
   */
  dayLookbackH?: number;
  /** すべて満たせば成り立つ。 */
  all: readonly Condition[];
}

export const patternName = (d: Pick<PatternDef, "id" | "version">) => `${d.id}@${d.version}`;

export interface Reason {
  feature: string;
  cmp: Cmp;
  value: number;
  /** 特徴量の値（無ければ null）。 */
  actual: number | null;
  /** 条件の答え：true 成立・false 不成立・null 不明。 */
  ok: boolean | null;
  /** 値が無い・不明のわけ：undefined（定義されない）・insufficient（データ不足）・lower／upper（欠測があり、確かめた分の下限／上限）・estimated（欠測があり、確かめた値からの推定）。 */
  why?: "undefined" | "insufficient" | "lower" | "upper" | "estimated";
}

export type PatternState = "match" | "no" | "unknown";

export interface PatternResult {
  pattern: string;
  state: PatternState;
  /** 条件ごとの理由（判定できないときは空）。 */
  reasons: Reason[];
  /** 判定できないときの、足りないわけ。 */
  short?: Shortage;
  /** 根拠の特徴量（判定できないときは無い）。 */
  features?: Finding;
}

const RAIN = { at: 0.5, above: 1, gap: 3, win: 3 };
const B = "仮（ER-08 の実証。高知の観測で確かめる）";

/** 登録したパターン。降水の4つと、同じ特徴量の演算を使う湿度・風の持続（承認の注意②）。 */
export const PATTERNS: readonly PatternDef[] = [
  {
    // 版 3（12/2 渡辺さん、段階5 #713）：雨の時間（0.5mm 以上の時間）が4時間以上を足した。集中度は3時間の幅で測るので、雨の時間が
    //   3時間以下だと、続けて降れば集中度は必ず 1 になり「まとまり」を見分けられない（高知 2016〜2022：1時間の日は全部、2〜3時間の日も 84% が入っていた）。
    // 版 2（第4回）：#697 で「雨がある」を確かめた合計に、集中度を欠測で不明に変えた（意味が変わったので上げる）。
    id: "rain.burst",
    version: 3,
    label: "一時集中（短い時間にまとまって降る）",
    var: "hour.rain",
    features: RAIN,
    all: [
      { feature: "totalObserved", cmp: ">=", value: 0.5, basis: "雨がある（気象庁のいちばん小さい単位）" },
      { feature: "hitH", cmp: ">=", value: 4, basis: "雨の時間（0.5mm 以上の時間）が4時間以上：集中度の幅 3時間 ＋1。これより短いと集中度が見分けられない（段階5、12/2）" },
      { feature: "concentration", cmp: ">=", value: 0.7, basis: `3時間に期間の合計の7割以上（欠測があれば不明。${B}）` },
    ],
  },
  {
    // 版 2（第4回）：#697 で出来事の幅から、続けて降ったと確かめられる時間に変えた（意味が変わったので上げる）。
    id: "rain.steady",
    version: 2,
    label: "持続（長く続けて降る）",
    var: "hour.rain",
    features: RAIN,
    all: [{ feature: "longest", cmp: ">=", value: 6, basis: `続けて降ったと確かめられる時間が6時間以上（欠測・切れ目をはさまない：R3-05。${B}）` }],
  },
  {
    // 版 3（12/2 渡辺さん）：欠測があると、欠測の値しだいでまとまりがつながり数が減ることもある。欠測をいちばんつながるように見た数を下限にした。
    // 版 2（第4回）：#697 で欠測をまとまりの切れ目に数えず、欠測があれば数を下限にした（意味が変わったので上げる）。
    id: "rain.intermittent",
    version: 3,
    label: "断続（降ったりやんだり）",
    var: "hour.rain",
    features: RAIN,
    all: [{ feature: "events", cmp: ">=", value: 2, basis: `3時間以上やんで分かれたまとまりが2つ以上（${B}）` }],
  },
  {
    // 版 4（12/2 渡辺さん）：欠測の値しだいで出来事の始まり・終わりが広がり得るなら、後半優勢度は求められない。
    // 版 3（第4回）：欠測があれば傾きは推定で、条件は不明になる（意味が変わったので上げる）。
    // 版 2（第3回 R3-14）：後半優勢度（lateShare）は「後半に多い」で、強まりそのものではない。傾き（増えていく向き）も条件に足した。
    // 強まりの定義（増加区間の割合・ピーク位置 …）は段階5の研究課題。
    id: "rain.intensifying",
    version: 4,
    label: "強まり（後半に多く、増えていく向き。強まりの定義は段階5で確かめる）",
    var: "hour.rain",
    features: RAIN,
    all: [
      { feature: "totalObserved", cmp: ">=", value: 0.5, basis: "雨がある" },
      { feature: "lateShare", cmp: ">=", value: 0.4, basis: `後半優勢度 (後半 − 前半)/合計（${B}）` },
      { feature: "slope", cmp: ">", value: 0, basis: "期間の中で増えていく向き（傾きが正）" },
    ],
  },
  {
    // 版 2（第3回 R3-04）：毎時の湿度は瞬間の値。「6時間ずっと」は言えないので、続けて観測された回数で言う。
    id: "humidity.highPersist",
    version: 2,
    label: "高湿が続けて観測された（毎時の湿度 90% 以上が6回続く。その間ずっとかは分からない）",
    var: "hour.humidity",
    features: { at: 90, above: 1, gap: 1, win: 3 },
    all: [{ feature: "longestRuns", cmp: ">=", value: 6, basis: `毎時の観測で続けて6回（${B}）` }],
  },
  {
    // 版 2（第3回 R3-04）：毎時に取る「前10分の平均風速」。1時間全体の強風は言えないので、続けて観測された回数で言う。
    id: "wind.strongPersist",
    version: 2,
    label: "強い風が続けて観測された（毎時の前10分平均 10 m/s 以上が3回続く）",
    var: "hour.wind",
    features: { at: 10, above: 1, gap: 1, win: 3 },
    all: [{ feature: "longestRuns", cmp: ">=", value: 3, basis: `毎時の観測で続けて3回（${B}。気象庁の「やや強い風」の下の端）` }],
  },
  {
    // WPE Phase 3（wpe-30）：研究で確かめた（評価の決まり v3、調整 2016〜2022 で 7.9%・評価 2023〜2025 で 7.6%、K1 −4.2%）。
    // 版 2（12/5 外部レビュー）：0.1℃ に丸めて比べる・疑問値を使わない（temp.change@2）。日の型は patternsOfDay で（その日に終わる組だけ）。
    // 日の入りのあとの冷え込み（18〜19時）が山。画面での言い方は別に決める（R3-12）。
    id: "temp.fallSharp",
    version: 2,
    label: "気温の急な下がり（2時間で 3.5℃ 以上下がった組がある）",
    var: "hour.temp",
    op: tempChange as Op<string>,
    features: { win: 2, x: 0 },
    dayLookbackH: 2,
    all: [{ feature: "maxFall", cmp: ">=", value: 3.5, basis: "研究 wpe-29：A/w2/X3.5（research/wpe-phase3/固定するもの.md）" }],
  },
  {
    // WPE Phase 3（wpe-30）：研究で確かめた（調整 9.0%・評価 7.7%、K1 −14.7%）。いつもの上がりは高知の表だけ（ほかの地点は判定できない）。
    // 版 2（12/5 外部レビュー）：temp.change@2。日の型は patternsOfDay で。
    id: "temp.riseUnusual",
    version: 2,
    label: "気温の急な上がり（1時間で 2℃ 以上上がり、しかもその月・時刻のいつもの上がりより 2℃ 以上大きい組がある）",
    var: "hour.temp",
    op: tempChange as Op<string>,
    features: { win: 1, x: 2 },
    dayLookbackH: 1,
    all: [{ feature: "riseDev", cmp: ">=", value: 2, basis: "研究 wpe-29：D/w1/X2/Y2（いつもの上がりは 2016〜2022 の月・時刻の中央値。research/wpe-phase3/固定するもの.md）" }],
  },
];

const test = (a: number, c: Cmp, b: number) => (c === ">=" ? a >= b : c === ">" ? a > b : c === "<=" ? a <= b : c === "<" ? a < b : a === b);

/** 1つの条件の3値（第3回 R3-08）。 */
export function judgeOne(c: Condition, f: Finding): Reason {
  const x = f.claim[c.feature];
  const actual = typeof x === "number" ? x : null;
  const base = { feature: c.feature, cmp: c.cmp, value: c.value, actual };
  if (actual === null) {
    const why = f.unknown?.[c.feature] ?? "insufficient";
    return { ...base, ok: why === "undefined" ? false : null, why };
  }
  const ok = test(actual, c.cmp, c.value);
  const up = c.cmp === ">=" || c.cmp === ">";
  const down = c.cmp === "<=" || c.cmp === "<";
  if (f.lower?.includes(c.feature)) {
    // 本当の値は actual 以上：「以上・より大きい」は満たせば成立、満たさなければ分からない。「以下・未満」は満たさなければ不成立。
    if (up) return { ...base, ok: ok ? true : null, ...(ok ? {} : { why: "lower" as const }) };
    if (down) return { ...base, ok: ok ? null : false, ...(ok ? { why: "lower" as const } : {}) };
    return { ...base, ok: null, why: "lower" };
  }
  if (f.upper?.includes(c.feature)) {
    // 本当の値は actual 以下：「以下・未満」は満たせば成立、満たさなければ分からない。「以上・より大きい」は満たさなければ不成立。
    if (down) return { ...base, ok: ok ? true : null, ...(ok ? {} : { why: "upper" as const }) };
    if (up) return { ...base, ok: ok ? null : false, ...(ok ? { why: "upper" as const } : {}) };
    return { ...base, ok: null, why: "upper" };
  }
  // 推定（欠測で向きまで変わり得る）：厳密な判定には使わない（第4回 R3-07 継続）。
  if (f.estimated?.includes(c.feature)) return { ...base, ok: null, why: "estimated" };
  return { ...base, ok };
}

/** 3値の AND。 */
export const and3 = (xs: readonly (boolean | null)[]): boolean | null => (xs.some((x) => x === false) ? false : xs.some((x) => x === null) ? null : true);

/** 特徴量の結果に、1つの定義の条件を当てる。 */
export function judge(def: PatternDef, f: Finding): PatternResult {
  const reasons = def.all.map((c) => judgeOne(c, f));
  const r = and3(reasons.map((x) => x.ok));
  return { pattern: patternName(def), state: r === true ? "match" : r === false ? "no" : "unknown", reasons, features: f };
}

/** 系列に、その変数のパターンをすべて当てる（独立に。同時に成り立ってよい）。特徴量はパラメータの組ごとに1回だけ出す。 */
export function patternsOf(s: Series, defs: readonly PatternDef[] = PATTERNS): PatternResult[] {
  const mine = defs.filter((d) => d.var === s.var);
  const cache = new Map<string, ReturnType<typeof run>>();
  return mine.map((d) => {
    const op = d.op ?? seriesFeatures;
    const key = `${opName(op)} ${JSON.stringify(d.features)}`;
    if (!cache.has(key)) cache.set(key, run(op, s, d.features));
    const o = cache.get(key)!;
    if ("short" in o) return { pattern: patternName(d), state: "unknown", reasons: [], short: o.short };
    return judge(d, o.finding);
  });
}

/**
 * 日の型（WPE Phase 3 レビュー R3-04）：その日（YYYY-MM-DD）に終わる区間・組だけで判定する。型ごとに、系列を
 * 「その日の 0時の dayLookbackH 時間前〜翌日 0時」に切ってから当てる（時間の幅の違う型を同じ系列に当てて、前日の変化を当日に入れない）。
 * 渡す系列は、その日と、借りる時間を含んでいればよい（足りない時間は欠測として数える）。時別（1h）の系列だけ。
 */
export function patternsOfDay(s: Series, date: string, defs: readonly PatternDef[] = PATTERNS): PatternResult[] {
  if (s.grain !== "1h") throw new Error(`日の型は時別の系列だけ（${s.var} は ${s.grain}）`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`日付の形が違う：${date}`);
  const d0 = Date.parse(`${date}T00:00:00Z`);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
  return defs
    .filter((d) => d.var === s.var)
    .flatMap((d) => {
      const from = d0 - (d.dayLookbackH ?? 0) * 3_600_000;
      const to = d0 + 24 * 3_600_000;
      const cut: Series = {
        ...s,
        frame: { from: iso(from), to: iso(to) },
        points: s.points.filter((p) => {
          const t = Date.parse(`${p.t.slice(0, 16)}:00Z`);
          return t > from && t <= to;
        }),
      };
      return patternsOf(cut, [d]);
    });
}

/** パターンが使う演算（依存の図に出す）。 */
export const PATTERN_USES = [opName(seriesFeatures), opName(tempChange)];
