// 主張から画面の言葉を作る（段2 工程2 で作り、工程3〜5 でひと目・1 日の画面・まとめの札・月と年のタイル・日のカードが使うようになった）。
// 正しさは手で決めた答え（test/data/claims-vs-record.test.ts の独立の答え、test/data/claims-consistency.test.ts の食い違い 0、claims-child-side.test.ts）で確かめる。
// 言い方の決まり：下限は見せる桁で切り捨て（formatLower、SA-01）、下限 0 は「—」（R3-03）、差は見せる桁の差（signedDiff、N9）、
// 組が欠けたら「（N日で）」、相手の無い日を足していれば「（N日と」＋LEAP_DAY_TEXT＋「で）」、「雨なし」は実績の「--」だけ（DS-10）。
import { formatLower, formatNumber, formatUpper, NO_VALUE } from "../shared/numbers";
import type { Claim } from "../shared/claims/types";
import { meets, TH } from "../shared/weatherThresholds";
// 照合の口（src/claimTap.ts）：主張の言葉を作る所から一緒に読めるように（ひと目は行の上限ちょうどなので、読む行を増やさない）。
export { tap } from "./claimTap";

/**
 * 単独の値の部品：見せない（不明・下限 0）なら null。下限は切り捨てた数と「少なくとも」の印（部品が印を別の要素で描くため）。
 * 結果の種類は全部ここで分ける（段3 の最初の条件 5、段2 完了審査 B 探り 4「区間つきの値」）：上限は「以下」（12/16）、推定は、言い方が決まるまで見せない
 * （確定の値の形で言わない。前は fixed と同じ数の形になっていた）。種類を足すと、下の never で型の検査が落ちる。
 */
export function claimValueParts(c: Claim, digits: number): { lower: boolean; upper?: boolean; num: string } | null {
  const { kind, v } = c.value;
  switch (kind) {
    case "unknown":
      return null;
    case "fixed":
      return v == null ? null : { lower: false, num: formatNumber(v, digits) };
    case "lower":
    case "upper":
      // 今日ここまでの観測の最高・最低（判断 4）：数はそのまま見せ、「ここまで」は見出しの側で言う（src/ui の 3 つの画面。下の soFarLabel）。
      if (c.marks.soFar) return v == null ? null : { lower: false, num: formatNumber(v, digits) };
      // 上限（締めの前の速報の最低、12/16）：切り上げた数と「以下」の印（言い方は外部の点検の回答 B ⑤「8.1℃以下（速報）」）。
      if (kind === "upper") return v == null ? null : { lower: false, upper: true, num: formatUpper(v, digits) };
      return v == null || v === 0 ? null : { lower: true, num: formatLower(v, digits) };
    case "estimate":
      return null;
    default: {
      const left: never = kind;
      return left;
    }
  }
}

/** 今日ここまでの観測の最高・最低の見出し（判断 4）：「最高」→「今日ここまでの最高」。観測に替えていなければそのまま。 */
export const soFarLabel = (c: Claim | null, name: string): string => (c?.marks.soFar ? `今日ここまでの${name}` : name);
/** 1 日の画面の最高気温の見出し：「高知の最高気温」か「今日ここまでの最高気温」（「今日の今日ここまでの…」と重ねない。12/15 K2-06）。 */
export const dayMaxHead = (here: string, c: Claim): string => (c.marks.soFar ? soFarLabel(c, "最高気温") : `${here}の最高気温`);

/** 事実として言える値か（確定か、0 より大きい下限）。上限・推定・不明は「雨あり」などの言葉の材料にしない（段3 条件 5）。 */
export const isFactValue = (c: Claim): boolean => c.value.v != null && (c.value.kind === "fixed" || (c.value.kind === "lower" && c.value.v > 0));

/**
 * 単独の値の文字：不明・下限 0 は NO_VALUE（「—」）、下限は「少なくとも 」＋切り捨て、ほかは見せる桁。
 * 資料不足の値には気象庁の表と同じ「]」を添える（DS-10。12/14 段2 の完了審査 A の SA-C-04：前は日のカードの欄だけが添え、
 * ひと目・まとめの札・1 日の画面の見出しは印なしだった）。値を言葉にする入口をここ 1 つにして、印を必ず受ける。
 */
export function claimValueText(c: Claim, digits: number, unit = ""): string {
  const p = claimValueParts(c, digits);
  if (p == null) return NO_VALUE;
  // 上限は「8.1℃以下」：単位のあとに「以下」。単位を別の要素で描く所は、上限のときだけ unit を渡して単位ごとここで書く（claimUnitInText）。
  const base = `${p.lower ? `少なくとも ${p.num}` : p.num}${c.marks.insufficient ? "]" : ""}`;
  return p.upper ? base + unit + "以下" : base + unit;
}

/** 値の文字の中に単位を書くか（上限の「8.1℃以下」）。書くなら、部品は単位を別に描かない。 */
export const claimUnitInText = (c: Claim): boolean => claimValueParts(c, 1)?.upper === true;

/** ひと目の降水の札の言葉：0 より多ければ「雨あり」、実績の「--」なら「雨なし」、ほかは言わない。 */
export function dayRainWord(c: Claim): string {
  const v = c.value.v;
  if (v == null || !isFactValue(c)) return "";
  return meets(TH.dayRainAny, v) ? "雨あり" : c.marks.noPhenomenon ? "雨なし" : "";
}

