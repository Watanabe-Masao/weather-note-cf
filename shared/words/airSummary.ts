// 言葉：空気質（PM2.5・黄砂）のまとめの 1 行・読み方・実測の名前。状態（shared/claims/airSummary.ts）の名前から選ぶだけで、数えない・比べない。
// 決まり（design-system 4.0a）：どれが誰の値かを必ず添える。基準（環境省）は、そろった日平均とだけ並べる。黄砂は多い・少ないを言わず、
// 目安を超えた時だけを言う。1 日の時間がそろっていなければ「取得できた範囲」と添える（thread-rules）。
// まとめの行（airGistText・airSummaryText）と誰の値かの名前だけは文字で返す：受け取る src/daySummaryLines.ts が文字をつなぐため。
import type { AirKind, AirStep, AirSummary, DustDay, HourSpan, MeasuredMissing, MeasuredSpan, OutHour, PmDay } from "../claims/airSummary";
import { formatNumber } from "../numbers";
import { type Said, say } from "../said";

const CAMS: Readonly<Record<AirKind, string>> = { forecast: "CAMS の予測", past: "CAMS のモデルの値" };
/** 「予測」（今日と先の日）か「モデルの値」（過ぎた日）。 */
export const camsWord = (kind: AirKind): string => CAMS[kind];

/** 続いた時を「13〜16時」のように（1 時間だけなら「13時」）。 */
const spansText = (spans: readonly HourSpan[]): string => spans.map(({ from, to }) => (to == null ? `${from}時` : `${from}〜${to}時`)).join("・");
const whoText = (s: AirSummary): string => `${CAMS[s.kind]}${s.whole ? "" : "、取得できた範囲"}`;

/**
 * 数字を並べる 1 文（11/25 渡辺さん「ふだんより多いだけではなく基準値が欲しい」：基準と目安も添える）。
 * 例：「PM2.5 日平均 13 µg/m³（環境基準は 35 以下）・黄砂 最大 15 µg/m³。CAMS の予測」
 */
export function airSummaryText(s: AirSummary): string {
  const { pm, dust } = s;
  const pmText = pm && (pm.level === null ? `PM2.5 平均 ${formatNumber(pm.mean, 0)} µg/m³` : `PM2.5 日平均 ${formatNumber(pm.mean, 0)} µg/m³（環境基準は ${pm.standard} 以下）`);
  const usual = dust?.usual;
  const high = usual?.high.length ? `、超えたのは ${spansText(usual.high)}` : "";
  const dustText = dust && `黄砂 最大 ${formatNumber(dust.v, 0)} µg/m³${usual ? `（ふだんの目安 ${formatNumber(usual.line, 0)}${high}）` : ""}`;
  return `${[pmText, dustText].filter((x) => x != null).join("・")}。${whoText(s)}`;
}

const OVER: Readonly<Record<AirKind, string>> = { forecast: "超える見込み", past: "超えた" };
/** まとめの空気の欄の 1 行（11/30 渡辺さん）：要点だけ。確かめられないときは、数字を並べる文。 */
export function airGistText(s: AirSummary): string {
  const { pm, dust, kind } = s;
  if (s.gist === "figures") return airSummaryText(s);
  if (s.gist === "inside") return `PM2.5 は環境基準の内側、黄砂はふだんの目安の内側${kind === "forecast" ? "の見込み" : ""}（${whoText(s)}）`;
  const high = dust?.usual?.high;
  const said = [
    high?.length ? `黄砂は${spansText(high)}ごろ、ふだんの目安を${OVER[kind]}` : null,
    pm?.level === "over" || pm?.level === "alert" ? `PM2.5 の日平均は環境基準（${pm.standard}）を${OVER[kind]}` : null,
  ].filter((x) => x != null);
  return `${said.join("。")}（${whoText(s)}）`;
}

/** PM2.5 の日平均の読み方（環境省の基準と並べる）。1 日そろっていなければ、取得できた時間の平均として基準は参考にとどめる。 */
export function pmReadingText(pm: PmDay, kind: AirKind): string {
  const v = `${formatNumber(pm.mean, 0)} µg/m³${kind === "forecast" ? " くらい" : ""}`;
  switch (pm.level) {
    case null:
      return `${CAMS[kind]}で、取得できた ${pm.hours}時間の平均 ${v}。1日分そろっていないので日平均ではなく、環境省の基準（日平均 ${pm.standard} 以下）は参考です。`;
    case "alert":
      return `${CAMS[kind]}で日平均 ${v}。環境省の注意喚起の目安（日平均 ${pm.alert} を超える）に当たる値です。`;
    case "over":
      return `${CAMS[kind]}で日平均 ${v}。環境省の環境基準（日平均 ${pm.standard} 以下）を超える値です。`;
    case "inside":
      return `${CAMS[kind]}で日平均 ${v}。環境省の環境基準（日平均 ${pm.standard} 以下）の内側です。`;
  }
}
/** 黄砂の読み方：いちばん多い時刻と値だけ（多い・少ないは言わない）。 */
export const dustReadingText = (d: DustDay, kind: AirKind): string => `${CAMS[kind]}で、いちばん多いのは ${d.h}時ごろ ${formatNumber(d.v, 0)} µg/m³${d.whole ? "" : "（取得できた範囲）"}`;

/** 実測の PM2.5 の平均の名前。 */
export function measuredLabelSaid(m: MeasuredSpan): Said {
  switch (m.kind) {
    case "day":
      return say`実測 PM2.5 日平均`;
    case "short":
      return say`実測 PM2.5 日平均（${m.n}時間）`;
    case "part":
      return say`実測 PM2.5 ${m.n}時間の平均`;
  }
}
const outSaid = ({ month, day, hour }: OutHour): Said => say`${month}/${day} ${hour}時台`;
/** 止まっているとき（わけは注意書きで言う）：どこまで出ているかだけ。 */
export const measuredUntilSaid = (out: OutHour): Said => say`${outSaid(out)}まで`;
/** 実測の無い日の言い方。 */
export function measuredMissingSaid(m: MeasuredMissing): Said {
  switch (m.kind) {
    case "notYet":
      return say`まだ出ていません（介良局の速報値は ${outSaid(m.out)}まで）`;
    case "partway":
      return say`この日はまだ途中です（${outSaid(m.out)}まで）`;
    case "none":
      return say`この日の実測はありません`;
  }
}

const STEP: Readonly<Record<AirStep, Said>> = { few: say`少ない`, usual: say`ふだん`, bitMany: say`やや多い`, many: say`多い`, veryMany: say`とても多い`, noValue: say`値なし`, noBasis: say`比べられない` };
/** 内訳のマスの段の言葉（ふだんと比べた多さ）。 */
export const airStepSaid = (step: AirStep): Said => STEP[step];
