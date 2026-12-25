import { WORD_BOUNDS } from "../wpe/ledger";
import { formatNumber, roundJma } from "../numbers";

export const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
export const f1 = (v: number) => formatNumber(v, 1);
export const cap = (v: number) => Math.min(3, v);
/**
 * 見せる桁（小数 1 桁）の値。言葉の境目は、表に見えている数で決める（12/13 段2 に足した 7 つの 5、D7。探り P9・P10：
 * 日照 0.96 時間を表は「1.0」、文は「日差しはほとんどなし」と言い、雨 0.96 と 1.04 を違いとして言っていた）。
 * 境目の判定だけに使う。点数（score）は丸める前のまま。
 */
export const s1 = (v: number) => roundJma(v, 1);
/** 画面用の差（数と単位の正本 N9）：表の差（src/design/format.ts signedDiff）と同じ、小数1桁に丸めた値どうしの差。解析の差には使わない。 */
export const diff = (a: number, b: number) => roundJma(roundJma(a, 1) - roundJma(b, 1), 1);
/** 差の大きさが線未満か（「ほぼ同じ」を添える）。差 0 は「同じ」で、ここには入れない。線は前後の日との比べ（word）が既定、7 日平均は week を渡す。 */
export const nearSame = (d: number, line: number = WORD_BOUNDS.nearSame.word) => d !== 0 && Math.abs(d) < line;
export const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
