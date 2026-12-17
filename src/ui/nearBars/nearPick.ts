// ひと目の差の棒のスライダーで選んだ T（何時までの最高で比べるか）を、同じ画面の見出しの文にも渡す（表示の矛盾の審査 V12、12/18 渡辺さん OK）。
// 前は T を差の棒（NearBars）の中だけで持ち、見出しの文（1 日の画面・要約のカードの dayInputOf）は時計の T のままだった。
// スライダーを動かすと、棒は「12時まで」、見出しは「15時までの最高気温は…」と、同じ比べに 2 つの答えが並んだ。
// 決まり：選んだ T は、見ている地点・日を開いている間だけ、差の棒が出ている間だけ（棒が消えたら時計に戻す）。今の時より先は選べない。
import { useSyncExternalStore } from "react";
import { tOf } from "../../../shared/x1/types";

type Pick = { station: string; date: string; T: number };
let pick: Pick | null = null;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => listeners.delete(f);
};
const read = () => pick;

/** T を選ぶ（null で時計に戻す）。 */
export function setNearPick(p: Pick | null): void {
  pick = p;
  for (const f of listeners) f();
}

/** 時（日本時間）の 30 分。T をこの時にする時計。 */
const atHour = (date: string, h: number) => Date.parse(`${date}T${String(h).padStart(2, "0")}:30:00+09:00`);

/**
 * 見ている地点・日の比べに使う T と、その T にする時計（X1 の材料を作る now）。選んでいなければ今の時と Date.now()。
 * 差の棒と見出しの文が同じ値を読む（V12）。
 */
export function nearTimeOf(p: Pick | null, station: string, date: string, today: string, clock = Date.now()): { T: number; nowT: number; now: number } {
  const nowT = tOf(clock);
  const T = p && p.station === station && p.date === date ? Math.min(p.T, nowT) : nowT;
  return { T, nowT, now: T === nowT ? clock : atHour(today, T) };
}

export function useNearTime(station: string, date: string, today: string): { T: number; nowT: number; now: number } {
  const p = useSyncExternalStore(subscribe, read, read);
  return nearTimeOf(p, station, date, today);
}
