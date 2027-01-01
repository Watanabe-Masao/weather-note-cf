// ヒートマップの色（src/ui/figures/heat.tsx が使う）。最初に読む JS に入らないよう、figure.ts と分ける。
import { FIGURE } from "./figure";

/** ヒートマップの 1 ますの色：level 1..steps（0 は「無い」で、ますの地の色）。 */
export function heatFill(color: string, level: number, steps: 3 | 5 = 5): string {
  const ramp = FIGURE.heat[steps];
  // level は整数（段に分けるのは呼ぶ側）。段の外は端に寄せる。
  const pct = level <= 1 ? ramp[0] : (ramp[level - 1] ?? ramp[ramp.length - 1]);
  return `color-mix(in srgb, ${color} ${pct}%, var(--surface-inset))`;
}
