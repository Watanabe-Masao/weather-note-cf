// 事例の照らし合わせ（#494、12/9 の判断用）の文字：画面と「全部コピー」で同じ言葉を使う（MaintenanceSheet と同じ分け方、JSX を持たない）。
import type { LeadCandidate, LeadForecast, TypeCase, TypeCasesResponse } from "../../shared/forecastTypes";

const KIND: Record<string, string> = { VPFD51: "府県", VPFW50: "週間" };
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const hm = (iso: string) => iso.slice(11, 16);
const n = (v: number | null | undefined, unit = "") => (v == null ? "—" : `${v}${unit}`);

/** 選んだ値（最高・最低・天気・降水）。 */
export function forecastText(f: LeadForecast | null | undefined): string {
  if (!f) return "値なし";
  return `最高 ${n(f.max)}・最低 ${n(f.min)}・${f.wx ?? "天気—"}・降水 ${n(f.pop, "%")}`;
}

/** 値ごとに、どの発表から選んだか（同じ発表はまとめる）。 */
export function chosenText(c: TypeCase): string {
  const byIssue = new Map<string, string[]>();
  const names = { max: "最高", min: "最低", wx: "天気", pop: "降水" } as const;
  for (const k of ["max", "min", "wx", "pop"] as const) {
    const id = c.explain.chosen[k];
    if (id) byIssue.set(id, [...(byIssue.get(id) ?? []), names[k]]);
  }
  if (!byIssue.size) return "選んだ発表なし";
  return [...byIssue]
    .map(([id, ks]) => {
      const cand = c.explain.candidates.find((x) => x.issueId === id);
      return `${ks.join("・")}：${cand ? `${hm(cand.issuedAt)} ${KIND[cand.kind] ?? cand.kind}` : id}`;
    })
    .join("／");
}

/** その日に出た発表の一覧（選ぶ順の番号、使わない理由、訂正）。 */
export function candidateText(x: LeadCandidate): string {
  const tag = x.unusable ? `使わない：${x.unusable}` : `${(x.order ?? 0) + 1}`;
  const info = x.infoType && x.infoType !== "発表" ? `・${x.infoType}` : "";
  const vals = x.max == null && x.min == null && x.weather == null && x.popDay == null && !x.pop6 ? "この日の値なし" : `最高 ${n(x.max)}・最低 ${n(x.min)}・天気 ${x.weather ?? "—"}・降水 ${x.pop6 ? x.pop6.map((p) => n(p)).join("/") : n(x.popDay, "%")}`;
  return `${hm(x.issuedAt)} ${KIND[x.kind] ?? x.kind}${info}（${tag}）${vals}`;
}

/** 記録した値と、今の電文から選び直した値が同じか。 */
export function loggedText(c: TypeCase): string {
  if (!c.logged) return "影の運用の記録なし（判定の前、または発表が無かった）";
  const same = JSON.stringify(c.logged) === JSON.stringify(c.explain.forecast ?? null) || forecastText(c.logged) === forecastText(c.explain.forecast);
  return same ? "記録と同じ" : `記録と違う（記録：${forecastText(c.logged)}）`;
}

/** 当てはまった型（大外れつき）と、当てはまらなかった型の数。 */
export function typesText(c: TypeCase): string {
  if (!c.types.length) return "判定なし";
  const hit = c.types.filter((t) => t.matched).map((t) => `${t.id}${t.bigMiss == null ? "" : t.bigMiss ? "（大外れ）" : "（外れず）"}`);
  const rest = c.types.length - hit.length;
  return `${hit.length ? `当てはまり ${hit.join("、")}` : "当てはまりなし"}${rest ? `・当てはまらない ${rest}` : ""}`;
}

export function observedText(o: TypeCase["observed"]): string {
  return o ? `実際 最高 ${n(o.max)}・最低 ${n(o.min)}・雨 ${n(o.rainMm, "mm")}` : "実際 まだ（答え合わせ前）";
}

/** 対象日ごとにまとめる（日付の新しい順）。 */
export function byTarget(r: TypeCasesResponse): { target: string; observed: TypeCase["observed"]; cases: TypeCase[] }[] {
  const days = [...new Set(r.cases.map((c) => c.target))].sort().reverse();
  return days.map((t) => {
    const cases = r.cases.filter((c) => c.target === t).sort((a, b) => a.lead - b.lead);
    return { target: t, observed: cases.find((c) => c.observed)?.observed ?? null, cases };
  });
}

/** 「全部コピー」：発表の一覧まで含めて文字に。 */
export function casesFullText(r: TypeCasesResponse): string {
  const out = [`事例の照らし合わせ（${md(r.from)}〜${md(r.to)}、高知、判定と同じ選び方）`];
  for (const d of byTarget(r)) {
    out.push("", `■ ${md(d.target)}　${observedText(d.observed)}`);
    for (const c of d.cases) {
      out.push(`${c.lead}日前（${md(c.explain.day)}発表）${forecastText(c.explain.forecast)}`);
      out.push(`  選んだ発表：${chosenText(c)}`);
      out.push(`  ${loggedText(c)}・${typesText(c)}`);
      if (!c.explain.candidates.length) out.push("  その日の発表：なし（欠け）");
      for (const x of c.explain.candidates) out.push(`  - ${candidateText(x)}`);
    }
  }
  return out.join("\n");
}
