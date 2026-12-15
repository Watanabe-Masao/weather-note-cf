// 比べ方の計画（12/14 意味の鍵の独立審査 MK-01・MK-05）：見ている側（A）の日々と、比べる相手（B）の日々を、同じ並びの組として 1 つに持つ。
// 鍵（どの集まりとどの集まりを比べるか）と計算（組でそろえた差）の両方に、この 1 つを渡す。別々に作ると、鍵と数が別の B を指しうる。
// 今の比べ方は決まった対応だけ：前年同曜日（364 日前）と、前年の同じ日付（うるう日は相手が無い。暦の決まりは shared/calendar.ts）。決まりに合わない組は作らない（断る）。
// 組は日の順に並べて渡す（両側とも昇順）。計算の側は日の順に並べ直すので、順が食い違う組は別の組を数えてしまう（MK-05）。
//
// 12/15 意味の鍵の再審査（K2-02・K2-03）：計画は入口で一度だけ確かめて固定する。
// - 相手の無い日（onlyA・onlyB）も確かめる：前年同曜日には無い。前年の同じ日付では、A の側は相手の無い日（うるう日）だけ、B の側は 2/29 だけ。
//   相手のある日を相手の無い日に移した計画は断る（同じ選択・同じ入力・同じ鍵で、暦の差が別になるため）。
// - 時間帯は一度だけ読んで、並べた配列にする（一度しか読めない反復子を何度も読まない）。
// - 作った計画は書き換えられない（配列も凍らせる）。planOf を通っていない計画は、主張の入口（checkedPlan）で断る。
// - ふつうは planFor（選んだ日々から作る）を使う。選んだ日々から、組と相手の無い日を一度だけ作る。
import { validDay } from "../wpe/op";
import { sameDateBack, sameDatePairs, sameWeekdayBack } from "../prevYear";
import type { Partner } from "./types";

/** 計画の材料（planOf に渡す形）。 */
export interface PlanInput {
  partner: Partner;
  /** 組の A の日々（日の順）。b[i] が a[i] の相手。 */
  a: readonly string[];
  b: readonly string[];
  /** 相手の無い日（うるう日）：組には入れないが、選んだ集まりには入る（審査の判断 3）。 */
  onlyA?: readonly string[];
  onlyB?: readonly string[];
  /** 時間帯（null＝1 日まるごと）。両側で同じ。 */
  bands?: Iterable<string> | null;
}

/** 確かめて固定した計画。配列は凍っている（書き換えると投げる）。 */
export interface ComparePlan {
  readonly partner: Partner;
  readonly a: string[];
  readonly b: string[];
  readonly onlyA: string[];
  readonly onlyB: string[];
  /** 並べた時間帯の id。null＝1 日まるごと。 */
  readonly bands: string[] | null;
}

const partnerOf: Record<Partner, (d: string) => string | null> = {
  sameWeekday: sameWeekdayBack,
  sameDate: sameDateBack,
  common: sameDateBack,
  calendar: sameDateBack,
};

const made = new WeakSet<object>();
const ascending = (ds: readonly string[]) => ds.every((d, i) => i === 0 || d > ds[i - 1]!);
const frozen = <T>(xs: readonly T[]): T[] => Object.freeze([...xs]) as T[];

/** 計画を作る。組の数が違う・日の順でない・重なる・比べ方の決まりに合わない相手・決まりに合わない相手の無い日があれば、作らずに投げる。 */
export function planOf(p: PlanInput): ComparePlan {
  const { partner, a, b } = p;
  const onlyA = p.onlyA ?? [];
  const onlyB = p.onlyB ?? [];
  if (a.length !== b.length) throw new Error(`比べ方の計画：組の数が違う（${a.length} と ${b.length}）`);
  for (const ds of [a, b, onlyA, onlyB]) {
    const bad = ds.find((d) => !validDay(d));
    if (bad != null) throw new Error(`比べ方の計画：暦に無い日 ${bad}`);
    if (!ascending(ds)) throw new Error("比べ方の計画：日の順でない、または同じ日が 2 つある");
  }
  const bad = a.findIndex((d, i) => partnerOf[partner](d) !== b[i]);
  if (bad >= 0) throw new Error(`比べ方の計画：${a[bad]} の相手が ${partner} の決まりと違う（${b[bad]}）`);
  if (partner === "sameWeekday" && (onlyA.length || onlyB.length)) throw new Error("比べ方の計画：前年同曜日に相手の無い日は無い");
  const inA = new Set(a);
  const inB = new Set(b);
  const strayA = onlyA.find((d) => inA.has(d) || partnerOf[partner](d) != null);
  if (strayA != null) throw new Error(`比べ方の計画：${strayA} は相手のある日（相手の無い日に入れない）`);
  const strayB = onlyB.find((d) => inB.has(d) || d.slice(5) !== "02-29");
  if (strayB != null) throw new Error(`比べ方の計画：${strayB} は B の相手の無い日（2/29）ではない`);
  // 暦の前年（共通の差・暦の差）は、選んだ日（A の組の日と相手の無い日）から一度だけ導いた形だけを受ける（12/15 再審査 2 回目 K3-02、
  // 実装計画 PR 2・R06：前は 2/29 で終わる日なら、選んだ範囲の外の 2/29（2020/2/29 など）も、正しい 2/29 を落とした計画も受けた）。
  if (partner === "calendar" || partner === "common") {
    const sel = [...a, ...onlyA].sort();
    const want = sel.length ? sameDatePairs(sel) : { a: [], b: [], onlyA: [], onlyB: [] };
    const same = (x: readonly string[], y: readonly string[]) => x.length === y.length && x.every((d, i) => d === y[i]);
    if (!same(a, want.a) || !same(b, want.b) || !same(onlyA, want.onlyA) || !same(onlyB, want.onlyB)) throw new Error("比べ方の計画：暦の前年の組と相手の無い日が、選んだ日から導いた形と違う");
  }
  const bs = p.bands == null ? [] : [...new Set(p.bands)].sort();
  const plan: ComparePlan = Object.freeze({ partner, a: frozen(a), b: frozen(b), onlyA: frozen(onlyA), onlyB: frozen(onlyB), bands: bs.length ? frozen(bs) : null });
  made.add(plan);
  return plan;
}

/** 選んだ日々から計画を作る（ふつうはこれ）。前年同曜日は 364 日前、暦の前年は sameDatePairs で組と相手の無い日を一度だけ作る。 */
export function planFor(partner: "sameWeekday" | "calendar", days: readonly string[], bands: Iterable<string> | null = null): ComparePlan {
  const a = [...new Set(days)].sort();
  if (partner === "sameWeekday") return planOf({ partner, a, b: a.map(sameWeekdayBack), bands });
  const pd = sameDatePairs(a);
  return planOf({ partner, a: pd.a, b: pd.b, onlyA: pd.onlyA, onlyB: pd.onlyB, bands });
}

/** 主張の入口で：planOf を通った計画だけを受ける（形の同じ手作りの物は断る。審査 R18）。 */
export function checkedPlan(p: ComparePlan): ComparePlan {
  if (!made.has(p)) throw new Error("比べ方の計画：planOf で作っていない計画は受けない");
  return p;
}
