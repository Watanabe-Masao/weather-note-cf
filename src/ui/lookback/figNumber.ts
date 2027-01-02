// 記事の図の中の数の字：測った値は小数 1 桁、数えた物（回・日 など）は整数（2027-01-02、2026年1月6日の図で「24.0回」と出た）。
// 数えた物でも平均のように端数のある値は、1 桁のまま出す（丸めて別の数にしない）。
import { formatNumber } from "../../../shared/numbers";

const COUNT_UNITS: readonly string[] = ["回", "日", "日間", "か月", "年", "夜", "晩", "週", "本", "件", "個", "人", "か所", "箇所", "地点"];

export const figNumber = (v: number, unit: string): string => formatNumber(v, COUNT_UNITS.includes(unit) && Number.isInteger(v) ? 0 : 1);
