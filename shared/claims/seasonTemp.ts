// 季節の中の暖かさ（12/19 渡辺さん T4、外部設計レビュー 第 2 版 STP-01〜09）：今日の最高気温を、平年の最高気温の 1 年の線の上で逆に引く。
// 「今日の値と同じ平年値になるのは、1 年のうちどこか」を、候補（交点と一致区間）を全部出してから、今日にいちばん近いものを選ぶ（STP-02）。
// 数の主張はここまで。境目（段の大きさ・代表日の離れ）で主張を断らない（STP-08）。旬・観測と予報の言い方は言葉の層（shared/words/seasonTemp.ts）。
// 境目の置き場所：重さを決める線は言葉の層に置かない（12/23 渡辺さん。STP-08 の「言葉の側に置く」を変えた）。2 つの境目は重さの層（shared/weight/seasonTemp.ts、線の表 shared/weight/lines.ts）にある。
//
// 決まり：
// - 比べる値は今日のページの最高の札と同じ：今日の最高の主張（dayValueClaim）を表示の桁 r1 に丸めた値と、今日の平年値の r1（STP-07）。
//   段は normalStep、境目は spreadAt（normalSpread は「平年との差の大きさ」の分位点）。どれも既にある正本を読むだけ。
// - 探す日は実際の日付で今日の前 SEARCH_DAYS 日〜後 SEARCH_DAYS 日（367 日で 1 年をかならず覆う。年末年始は続いた日付、STP-04）。
//   平年値は実際の日付の月日で引く（2/29 はうるう年の日付にだけ出てくる）。窓の中に平年値の無い日があれば none（normalGap）。
// - 交点は隣り合う 2 日の間で平年の線が値をまたぐ所。位置は 2 日の間の補間（平年の線の上の位置を求める演算で、気象の推定ではない、STP-05）。
//   代表日は位置にいちばん近い日（ちょうど真ん中なら今日に近い日）。平年値が値と等しい日が続くところは 1 つの一致区間（STP-02）。
// - 選び：位置の今日からの暦日の距離が最小、等しければ過ぎた側。
// - 1 年の最低・最高の平年値と、それを取る日を全部返す（STP-06）。値が最低より低い・最高より高いときは交点が無い（beyond）。ちょうどは一致。
// - 今日の最高が「ここまで」（lower）のときも数の主張は作る（値はここまでの最高）。どう言えるかは言葉の層が値の種類で決める（STP-01）。
import { addDays } from "../dates";
import { NORMAL_SPREAD } from "../normalSpread";
import { type SeasonName, seasonOf } from "../seasonCalendar";
import { normalStep, r1, spreadAt, type Spread } from "../wpe/ops/standing";
import type { Claim } from "./types";

/** 今日から前後に探す日数（前 183・後 183 の 367 日で、うるう年でも 1 年を覆う）。 */
export const SEARCH_DAYS = 183;

/** 地点の日ごとの平年の最高気温（月日 "MM-DD" → ℃）。 */
export interface SeasonNormals {
  station: string;
  /** 平年の版（"1991〜2020"）。 */
  period: string | null;
  max: ReadonlyMap<string, number | null>;
}

/** 平年値の並び（/api/normals の days）から作る。月日が重なる・形が違う並びは断る（T-ST20）。 */
export function seasonNormalsOf(station: string, period: string | null, days: readonly { md: string; max: number | null }[]): SeasonNormals | null {
  const max = new Map<string, number | null>();
  for (const d of days) {
    if (!/^\d\d-\d\d$/.test(d.md) || max.has(d.md)) return null;
    max.set(d.md, typeof d.max === "number" && Number.isFinite(d.max) ? d.max : null);
  }
  return { station, period, max };
}

/** 交点の候補。cross＝2 日の間でまたぐ、equal＝平年値が値と等しい日（の続き）。 */
export interface SeasonCandidate {
  kind: "cross" | "equal";
  /** cross：またぐ 2 日の前の日、equal：続きの最初の日。 */
  from: string;
  /** cross：またぐ 2 日の後の日、equal：続きの最後の日。 */
  to: string;
  /** 平年の線の上の位置（今日からの日数、小数。equal は区間の中で今日にいちばん近い日）。 */
  pos: number;
  /** 代表日（軸に書く日）と、その日の今日からの日数。 */
  rep: string;
  repDays: number;
  /** 代表日の平年値と、今日の値 − その平年値。 */
  repNormal: number;
  repGap: number;
}

export interface SeasonExtreme {
  v: number;
  /** その値を取る日（窓の中の実際の日付、古い順）。 */
  dates: readonly string[];
  /** 今日にいちばん近い日（等しければ過ぎた側）と今日からの日数。 */
  rep: string;
  repDays: number;
}

/** 感じの名前：暑い・暖かい・寒い・涼しい（字は言葉の層）。 */
export type SeasonFeel = "hot" | "warm" | "cold" | "cool";
/** 言葉と図が読む状態（主張の答えから決める）。 */
export interface SeasonTempNow {
  /** 段の向き：平年より高い側か、低い側か（段 0 は低い側に入れる。言うのは重さの段が線以上の日だけ）。 */
  side: "warm" | "cold";
  /** 窓の日付が今日とそろっている（最初の日 − その日数 ＝ 今日）。 */
  aligned: boolean;
  /** 指す代表日（picked）と、その日の旬（1〜10 日・11〜20 日・21 日〜）。 */
  pick: { date: string; third: "early" | "mid" | "late" } | null;
  /** 言う季節名と感じの名前。交点の日の気象の季節が今日と違い、組が起きるときだけ。 */
  like: { season: SeasonName; feel: SeasonFeel } | null;
}

export type SeasonTempClaim =
  | {
      kind: "ok";
      today: string;
      station: string;
      period: string | null;
      /** 比べる値（r1）と、その種類・保証（今日の最高の主張から）。 */
      v: number;
      valueKind: "fixed" | "lower";
      guarantee: "observed" | "forecast";
      /** 今日の平年値（r1）、差（r1）、段、境目。 */
      normal: number;
      gap: number;
      step: -3 | -2 | -1 | 0 | 1 | 2 | 3;
      spread: Spread;
      candidates: readonly SeasonCandidate[];
      /** 選んだ候補（候補が無ければ null）。選び方は nearest・同じなら過ぎた側。 */
      chosen: SeasonCandidate | null;
      /**
       * 言葉と図が指す候補（12/20 渡辺さん「春のような暖かさ」）。今日が気象の冬（12〜2 月）で平年より高いときは、
       * 今日より後の候補のうち今日にいちばん近いもの（春の側、pickRule は ahead）。後の候補が無いときと、ほかの季節は chosen（nearest）。
       */
      picked: SeasonCandidate | null;
      /**
       * nearest＝いちばん近い候補、ahead＝冬の暖かい日の先の側、noAhead＝冬の暖かい日なのに先の側（探した窓の中）に候補が無く、
       * いちばん近い候補に戻ったもの（外部実装レビュー SW-02：探す窓の都合で季節の意味が変わるので、言葉の層は季節名を言わない）。
       */
      pickRule: "nearest" | "ahead" | "noAhead";
      min: SeasonExtreme;
      max: SeasonExtreme;
      /** 交点が無いわけ：1 年の最低より低い・最高より高い。 */
      beyond: "belowMin" | "aboveMax" | null;
      /** 図に使う窓（実際の日付と平年値、今日の前後 SEARCH_DAYS 日）。b はその日のふつうの幅の半分（平年との差の 50% 点、図の帯）。 */
      series: readonly { date: string; k: number; n: number; b: number | null }[];
      now: SeasonTempNow;
    }
  | { kind: "loading" }
  | { kind: "none"; why: "noValue" | "valueKind" | "station" | "noSpread" | "normalGap" | "target" | "quality" | "guarantee" };

const absOf = (x: number) => (x < 0 ? -x : x);
/** 今日により近い方（等しければ過ぎた側＝負の側）を先にする並べ方の比べ。 */
const nearer = (a: number, b: number) => absOf(a) - absOf(b) || a - b;

/** 日の旬（1〜10 日＝early、11〜20 日＝mid、21 日〜＝late）。 */
export const thirdOf = (date: string): "early" | "mid" | "late" => {
  const d = +date.slice(8, 10);
  return d <= 10 ? "early" : d <= 20 ? "mid" : "late";
};
/** 感じの名前（交点の季節と向きで 1 つ）。起きない組（暖かい側で冬・寒い側で夏）は null。 */
export function feelOf(side: "warm" | "cold", target: SeasonName): SeasonFeel | null {
  if (side === "warm") return target === "冬" ? null : target === "夏" ? "hot" : "warm";
  return target === "夏" ? null : target === "冬" ? "cold" : "cool";
}
type SeasonTempRaw = Omit<Extract<SeasonTempClaim, { kind: "ok" }>, "now">;
/** 言う季節名と感じの名前：交点の日の気象の季節が今日と違い、組が起きるものなら。 */
function likeOf(i: SeasonTempRaw, side: "warm" | "cold"): SeasonTempNow["like"] {
  if (!i.picked || i.pickRule === "noAhead") return null; // 探した窓の都合で指す季節が変わる日は、季節名を言わず旬で言う（SW-02）
  const season = seasonOf(i.picked.rep).name;
  if (season === seasonOf(i.today).name) return null;
  const feel = feelOf(side, season);
  return feel ? { season, feel } : null;
}
/** 主張の答えに、言葉と図が読む状態を添える。 */
export function withSeasonNow(i: SeasonTempRaw): Extract<SeasonTempClaim, { kind: "ok" }> {
  const side = i.step > 0 ? "warm" : "cold";
  const first = i.series[0];
  return {
    ...i,
    now: {
      side,
      aligned: first != null && addDays(first.date, -first.k) === i.today,
      pick: i.picked && { date: i.picked.rep, third: thirdOf(i.picked.rep) },
      like: likeOf(i, side),
    },
  };
}
/** 図の名前の置き場：その日（今日からの日数 k）の値が、平年の線の上か（同じなら上。窓に無い日も上）。 */
export const aboveNormal = (i: SeasonTempRaw, p: { k: number; v: number }): boolean => p.v >= (i.series.find((s) => s.k === p.k)?.n ?? p.v);

/** table は散らばりの表（既定は shared/normalSpread.ts。試験で替える口）。 */
export function seasonTempClaimOf(today: string, claim: Claim, normals: SeasonNormals | null, table: Parameters<typeof spreadAt>[0] = NORMAL_SPREAD): SeasonTempClaim {
  if (!normals) return { kind: "loading" };
  const place = claim.key.place;
  if (normals.station !== place) return { kind: "none", why: "station" }; // T-ST15：別の地点の平年値を混ぜない
  if (claim.key.item !== "max" || claim.value.v == null) return { kind: "none", why: "noValue" };
  // 入口の契約（外部実装レビュー SW-05）：今日 1 日まるごとの日の最高の値だけを受ける。別の日・選んだ日々や時間帯・1〜T 時の最高・差は断る。
  const key = claim.key;
  if (key.grain !== "day" || key.side !== "value" || key.span.from !== today || key.span.to !== today || key.span.days != null || key.span.bands != null || key.upTo != null) return { kind: "none", why: "target" };
  // 資料不足の印のある値は、数があっても使わない（統計に使わない値で季節を言わない）。
  if (claim.marks.insufficient) return { kind: "none", why: "quality" };
  // 保証は観測か予報だけ（推定・取り決め・計算を観測に読み替えない）。
  if (claim.guarantee !== "observed" && claim.guarantee !== "forecast") return { kind: "none", why: "guarantee" };
  const guarantee = claim.guarantee;
  const vk = claim.value.kind;
  if (vk !== "fixed" && vk !== "lower") return { kind: "none", why: "valueKind" };
  const spread = spreadAt(table, place, "max", today);
  if (!spread) return { kind: "none", why: "noSpread" };

  const series: { date: string; k: number; n: number; b: number | null }[] = [];
  for (let k = -SEARCH_DAYS; k <= SEARCH_DAYS; k++) {
    const date = addDays(today, k);
    const n = normals.max.get(date.slice(5));
    if (n == null) return { kind: "none", why: "normalGap" }; // T-ST13：欠けたまま交点・極値を出さない
    series.push({ date, k, n: r1(n), b: spreadAt(table, place, "max", date)?.[0] ?? null });
  }
  const v = r1(claim.value.v);
  const normal = r1(series[SEARCH_DAYS]!.n);
  const gap = r1(v - normal);
  const step = normalStep(gap, spread);

  // 候補（STP-02）：等しい日の続き → 一致区間、2 日の間で値をまたぐ → 交点。
  const candidates: SeasonCandidate[] = [];
  const at = (i: number) => series[i]!;
  const cand = (kind: SeasonCandidate["kind"], from: number, to: number, pos: number, rep: number): SeasonCandidate => ({
    kind,
    from: at(from).date,
    to: at(to).date,
    pos,
    rep: at(rep).date,
    repDays: at(rep).k,
    repNormal: at(rep).n,
    repGap: r1(v - r1(at(rep).n)),
  });
  for (let i = 0; i < series.length; i++) {
    if (at(i).n === v) {
      let j = i;
      while (j + 1 < series.length && at(j + 1).n === v) j++;
      const near = at(i).k > 0 ? i : at(j).k < 0 ? j : SEARCH_DAYS; // 区間の中で今日にいちばん近い日
      candidates.push(cand("equal", i, j, at(near).k, near));
      i = j;
      continue;
    }
    const nx = series[i + 1];
    if (!nx || nx.n === v) continue;
    if ((at(i).n - v) * (nx.n - v) < 0) {
      const pos = at(i).k + (v - at(i).n) / (nx.n - at(i).n);
      const frac = pos - at(i).k;
      // 代表日：位置にいちばん近い日。ちょうど真ん中なら今日に近い日。
      const rep = frac < 0.5 ? i : frac > 0.5 ? i + 1 : nearer(at(i).k, nx.k) <= 0 ? i : i + 1;
      candidates.push(cand("cross", i, i + 1, pos, rep));
    }
  }
  const chosen = [...candidates].sort((a, b) => nearer(a.pos, b.pos))[0] ?? null;
  // 冬の暖かい日は、これから来る春の側を指す（秋の側は「初冬」になり、冬の暖かさの言い方に合わない。研究 research/season-words）。
  const winterWarm = seasonOf(today).name === "冬" && gap > 0;
  const ahead = winterWarm ? ([...candidates].filter((x) => x.pos > 0).sort((a, b) => a.pos - b.pos)[0] ?? null) : null;
  const picked = ahead ?? chosen;
  const pickRule = ahead ? "ahead" : winterWarm && chosen ? "noAhead" : "nearest";

  const extreme = (pick: (a: number, b: number) => boolean): SeasonExtreme => {
    let best = at(0).n;
    for (const s of series) if (pick(s.n, best)) best = s.n;
    const hits = series.filter((s) => s.n === best);
    const rep = [...hits].sort((a, b) => nearer(a.k, b.k))[0]!;
    return { v: best, dates: hits.map((s) => s.date), rep: rep.date, repDays: rep.k };
  };
  const min = extreme((a, b) => a < b);
  const max = extreme((a, b) => a > b);
  const beyond = v < min.v ? "belowMin" : v > max.v ? "aboveMax" : null;
  return withSeasonNow({
    kind: "ok",
    today,
    station: place,
    period: normals.period,
    v,
    valueKind: vk,
    guarantee,
    normal,
    gap,
    step,
    spread,
    candidates,
    chosen,
    picked,
    pickRule,
    min,
    max,
    beyond,
    series,
  });
}

