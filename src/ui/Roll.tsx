// 並べるの、上のドラムと下の並びの連動（1/1 渡辺さん「ドラムの連動を」）。
// 上の表を 1 日ぶん滑らせると、下の表はどの列（年・週）も、その列の中で同じだけ 1 日ぶん滑る。列の年・週は変わらない。
// 止まっている間は、ふだんの列をそのまま描く（前後の日は、滑っている間だけ描く）。
import { type CSSProperties, memo, type ReactNode, type RefObject, useLayoutEffect, useState, useSyncExternalStore } from "react";

/** これより小さいずれは止まっているとみなす（列の幅に対する割合）。 */
const STILL = 0.01;

/**
 * いま何日ぶん滑っているか（止まっているときは null）。画面全体の状態にせず、見えている列だけが読む：
 * 日をまたぐたびに表を丸ごと描き直すと、速く滑らせたときに遅れる。
 */
class RollDay {
  private day: number | null = null;
  private readonly heard = new Set<() => void>();
  readonly get = () => this.day;
  readonly listen = (fn: () => void) => {
    this.heard.add(fn);
    return () => void this.heard.delete(fn);
  };
  set(day: number | null) {
    if (day === this.day) return;
    this.day = day;
    for (const fn of this.heard) fn();
  }
}

/** 上の表が、選んでいる日から何列ぶんずれているか。細かい値は下の表の CSS 変数 --roll に直に書く（描き直さない）。 */
export function useRoll(top: RefObject<HTMLElement | null>, low: RefObject<HTMLElement | null>, dates: string[], center: string, columns: number, on: boolean): RollDay {
  const [roll] = useState(() => new RollDay());
  useLayoutEffect(() => {
    const strip = on ? top.current?.querySelector<HTMLElement>(".strip") : null;
    const at = dates.indexOf(center);
    if (!strip || at < 0) return roll.set(null);
    const read = () => {
      const col = strip.clientWidth / columns;
      if (!col) return;
      const off = strip.scrollLeft / col - at;
      low.current?.style.setProperty("--roll", String(off));
      roll.set(Math.abs(off) < STILL ? null : Math.round(off));
    };
    read();
    strip.addEventListener("scroll", read, { passive: true });
    return () => strip.removeEventListener("scroll", read);
  }, [roll, top, low, dates, center, columns, on]);
  return roll;
}

/** 列の中の 1 日。日をまたいでも、残る 2 日は描き直さない（render が替わるのは、表そのものが描き直されたとき）。 */
const Day = memo(function Day({ n, render }: { n: number; render: (n: number) => ReactNode }) {
  return (
    <div className="roll-day" style={{ "--o": n } as CSSProperties} aria-hidden={n !== 0 || undefined}>
      {render(n)}
    </div>
  );
});

const never = () => () => {};
const still = () => null;

/** 1 列ぶんの窓。滑っている間だけ、前後の日を左右に置いて一緒に滑らせる。render(n) は n 日あとの中身。roll が null の列は滑らない。 */
export function RollCell({ roll, render }: { roll: RollDay | null; render: (n: number) => ReactNode }) {
  const day = useSyncExternalStore(roll?.listen ?? never, roll?.get ?? still);
  const days = day === null ? [0] : [day - 1, day, day + 1];
  return (
    <div className={day === null ? "roll" : "roll rolling"}>
      {days.map((n) => <Day key={n} n={n} render={render} />)}
    </div>
  );
}
