// 比べ方の計画（12/14 意味の鍵の独立審査 MK-01・MK-05）：見ている側（A）の日々と、比べる相手（B）の日々を、同じ並びの組として 1 つに持つ。
// 鍵（どの集まりとどの集まりを比べるか）と計算（組でそろえた差）の両方に、この 1 つを渡す。別々に作ると、鍵と数が別の B を指しうる。
// 今の比べ方は決まった対応だけ：前年同曜日（364 日前）と、前年の同じ日付（うるう日は相手が無い。暦の決まりは shared/calendar.ts）。決まりに合わない組は作らない（断る）。
// 組は日の順に並べて渡す（両側とも昇順）。計算の側は日の順に並べ直すので、順が食い違う組は別の組を数えてしまう（MK-05）。
import { sameDateBack, sameWeekdayBack } from "../prevYear";
import type { Partner } from "./types";

export interface ComparePlan {
  partner: Partner;
  /** 組の A の日々（日の順）。b[i] が a[i] の相手。 */
  a: string[];
  b: string[];
  /** 相手の無い日（うるう日）：組には入れないが、選んだ集まりには入る（審査の判断 3）。 */
  onlyA?: string[];
  onlyB?: string[];
  /** 時間帯（null＝1 日まるごと）。両側で同じ。 */
  bands?: Iterable<string> | null;
}

const partnerOf: Record<Partner, (d: string) => string | null> = {
  sameWeekday: sameWeekdayBack,
  sameDate: sameDateBack,
  common: sameDateBack,
  calendar: sameDateBack,
};

const ascending = (ds: readonly string[]) => ds.every((d, i) => i === 0 || d > ds[i - 1]!);

/** 計画を作る。組の数が違う・日の順でない・重なる・比べ方の決まりに合わない相手があれば、作らずに投げる。 */
export function planOf(p: ComparePlan): ComparePlan {
  const { partner, a, b } = p;
  if (a.length !== b.length) throw new Error(`比べ方の計画：組の数が違う（${a.length} と ${b.length}）`);
  if (!ascending(a) || !ascending(b)) throw new Error("比べ方の計画：日の順でない、または同じ日が 2 つある");
  const bad = a.findIndex((d, i) => partnerOf[partner](d) !== b[i]);
  if (bad >= 0) throw new Error(`比べ方の計画：${a[bad]} の相手が ${partner} の決まりと違う（${b[bad]}）`);
  return p;
}
