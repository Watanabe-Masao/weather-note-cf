// 1日の気温グラフに添える「2時間で 3.5℃ 以上の低下」（WPE M3b 3 段目、12/8 設計審査）。
// 計算は WPE の公開の入口（shared/wpe/public.ts の tempFallOfDay）だけ。ここは、その結果を帯と言葉にするだけ（新しい値は作らない）。
// 表示の決まり（設計審査 2 章）：
//   - 12/8 渡辺さん（案 B）：面は塗らない（design-system 4.1「背景は予報だけ」）。グラフの上の端に細い区間の印：該当＝青の塗り、判定できない＝点線の枠（2 段で、重なっても両方見える）。該当しない・対象外は出さない。
//   - 帯は、時間で重なる区間をまとめて 1 本にしても、個々の 2 時間の判定は詳しい結果に全部残す。
//   - 代表の値を言うときは、必ずその観測間隔（18〜20時）を添える（帯の長さと、下がった量の期間を混同させない）。
//   - 日付をまたぐ区間（前日23時〜1時）は、その日のグラフの範囲だけに帯。詳しい結果では本来の観測間隔と両端の値（M3b-D03）。
// 言わないこと（temp.fallSharp@2 の claimsNot・limits）：原因・寒冷前線・雨による冷え込み・「急変」「異常」「警戒」。
import type { UseAnswer } from "../../shared/wpe/gate";
import { tempFallOfDay } from "../../shared/wpe/public";
import type { TempFallDrop, TempFallResult } from "../../shared/wpe/tempFall";
import { formatValue } from "../design/format";
import { biggestDropFirst, dayHoursOf, type HourInput, hourLabel, reasonText, spanLabel } from "./rainCool";

/** 見出し・説明・条件の文は、WPE の結果の定義（幅・閾値）から作る（数をここに書かない）。 */
const hours = (p: TempFallResult["params"]) => `${p.win}時間`;
const fallBy = (p: TempFallResult["params"]) => formatValue(p.maxFall, "℃", true);
export const fallTitle = (p: TempFallResult["params"]) => `${hours(p)}で ${fallBy(p)}℃ 以上の低下`;
/** ⓘ の中の説明（設計審査 3 章の推奨の文。数だけ定義から）。 */
export const fallAbout = (p: TempFallResult["params"]) =>
  `${hours(p)}離れた観測時刻の気温を比較し、${fallBy(p)}℃以上下がった区間を示しています。日没後など、自然な日々の気温変化も含まれます。気温が下がった原因や、平年より異常な変化であるかは判定していません。`;
/** 詳しい結果の条件の文。検証状態は入口の答え（研究済みのときだけ出すので「研究済み」）。 */
export const fallRule = (p: TempFallResult["params"]) =>
  `条件（研究済み）：${hours(p)}離れた観測時刻の気温が ${fallBy(p)}℃ 以上低下。高知の気象庁の時別観測で、この条件の抽出を検証しました（原因は確かめていません）。`;

/** グラフの帯 1 本（その日の 0〜24 時の中の時刻。範囲の外は切る）。 */
export interface FallBand {
  from: number;
  to: number;
  kind: "fall" | "unknown";
}

export type TempFallView =
  | { kind: "hidden" }
  | {
      kind: "result";
      result: TempFallResult;
      answer: Extract<UseAnswer, { ok: true }>;
      fetchedAt?: string;
      bands: FallBand[];
      title: string;
      about: string;
      rule: string;
      /** グラフの下の短い一文。 */
      line: string;
      /** 詳しい結果：該当した区間すべて（両端の値つき）。 */
      falls: { span: string; d: string; ends: string }[];
      /** 詳しい結果：判定できない区間と、そのわけ。 */
      unknown: { span: string; why: string[] }[];
    };

const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** 区間の時刻（ISO）を、その日のグラフの横軸（0〜24 時）に。前の日は 0、次の日の 0時は 24。 */
export function hourOnDay(t: string, date: string): number {
  const d = t.slice(0, 10);
  if (d < date) return 0;
  if (d > date) return 24;
  return +t.slice(11, 13);
}
const deg = (v: number) => `${formatValue(v, "℃", true)}℃`;

/** 時間で重なる・接する区間を 1 本の帯に（表示のまとめ。区間の判定は変えない）。種類ごとに。 */
export function bandsOf(drops: readonly TempFallDrop[], date: string): FallBand[] {
  const out: FallBand[] = [];
  for (const kind of ["fall", "unknown"] as const) {
    const xs = drops
      .filter((x) => (kind === "fall" ? x.ok === true : x.ok === null))
      .map((x) => ({ from: hourOnDay(x.start, date), to: hourOnDay(x.end, date) }))
      .filter((x) => x.to > x.from)
      .sort((a, b) => a.from - b.from);
    for (const x of xs) {
      const last = out.at(-1);
      if (last && last.kind === kind && x.from <= last.to) last.to = Math.max(last.to, x.to);
      else out.push({ ...x, kind });
    }
  }
  return out;
}

/** 結果を言葉に。代表は、いちばん大きな下がり（同じなら早い方）。代表の値には、その観測間隔を添える。 */
export function wordsOf(r: TempFallResult, date: string): Pick<Extract<TempFallView, { kind: "result" }>, "line" | "falls" | "unknown"> {
  const falls = r.drops.filter((x) => x.ok === true);
  const val = (t: string) => r.evidence.find((e) => e.t === t)?.v;
  const unknown = r.drops
    .filter((x) => x.ok === null)
    .map((x) => ({ span: spanLabel(x.start, x.end, date), why: (x.missing ?? []).map((m) => reasonText({ what: "temp", ...m }, date)) }));
  let line: string;
  if (falls.length) {
    // 代表の選び方は M3a と同じ（選ぶだけ。値は作らない）
    const [rep] = [...falls].sort(biggestDropFirst);
    line = `${spanLabel(rep!.start, rep!.end, date)}に ${deg(-(rep!.d ?? 0))} 低下${falls.length > 1 ? `（ほか ${falls.length - 1} 区間）` : ""}${unknown.length ? "・判定できない区間あり" : ""}`;
  } else if (!unknown.length) line = "該当なし";
  // 3 値（M3b 完了審査 F01）：判定できた区間に該当が無いだけなら、その日全体を「該当なし」とは言わない
  else line = unknown.length === r.drops.length ? "判定できません" : "確認できた範囲では該当なし";
  return {
    line,
    falls: falls.map((x) => {
      const a = val(x.start);
      const b = val(x.end);
      return {
        span: spanLabel(x.start, x.end, date),
        d: `−${deg(-(x.d ?? 0))}`,
        ends: a !== undefined && b !== undefined ? `${hourLabel(x.start, date)} ${deg(a)} → ${hourLabel(x.end, date)} ${deg(b)}` : "",
      };
    }),
    unknown,
  };
}

/**
 * その日の気温の下がりを、公開の入口（tempFallOfDay）で求めて、グラフと言葉にする。
 * 出すのは確定した過去の日だけ（今日・先の日・確定前の日・入口が断った日は何も出さない：対象外・未確定）。
 * hours(d)：その日の時別の値（store の getHours）。前の日は、2時間の変化を求めるために借りる。
 */
export function tempFallView(station: string, date: string, today: string, hours: (d: string) => HourInput, now?: string): TempFallView {
  if (date >= today) return { kind: "hidden" };
  const day = hours(date);
  const prev = hours(addDay(date, -1));
  // その日の値が確定していなければ出さない。前の日は、来ていない・取得に失敗しても止めない（その値に頼る組だけ「判定できない」：12/8 指摘）
  if (day.state !== "ready" || day.kind !== "fixed") return { kind: "hidden" };
  const { answer, result, fetchedAt } = tempFallOfDay(station, date, { prev: dayHoursOf(prev), day: dayHoursOf(day) }, now ? { now } : {});
  // 研究済み（validated）のまま通ったときだけ出す（許す条件を書く：範囲の外・値の違いで暫定に下がったら、研究済みの表示にしない）
  if (!answer.ok || !result || answer.effective !== "validated") return { kind: "hidden" };
  const p = result.params;
  return { kind: "result", result, answer, ...(fetchedAt ? { fetchedAt } : {}), bands: bandsOf(result.drops, date), title: fallTitle(p), about: fallAbout(p), rule: fallRule(p), ...wordsOf(result, date) };
}
