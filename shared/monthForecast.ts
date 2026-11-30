// 1か月予報を読む（2026-11-30）：気象庁の「地方１か月予報」（防災情報XML、VPCK50。longRangeArchive.ts が発表のまま残している）。
//
// 読む物：発表の時刻・対象の期間・予報官の文（出現の可能性が最も大きい天候、特に注意を要する事項）と、
// 地域ごとの確率（気温・降水量・日照時間・降雪量が、平年より 低い（少ない）／平年並／高い（多い） となる確率 %）。
// 気温は週ごと（1週目・2週目・3〜4週目）の確率もある。
// 書式は気象庁の解説資料（全般季節予報・地方季節予報の解説）による。資料の例は全般（全国）の物で、地方の実物では確かめていない
// （この作業環境から気象庁に届かない）。なので、読めた物だけを返し、読めなかったことは problems に書く：推測で埋めない。
// 確率の3つを足して 100 にならない組は、読み違いとみなして入れない。
// VPCK50 には3か月予報・暖候期／寒候期予報も入る：対象の長さ（TargetDuration）が P1M の電文だけを1か月予報として読む。
// 出典：気象庁（防災情報XML）。

export const MONTH_FORECAST_PARSER = 1;

export type ClimateKind = "気温" | "降水量" | "日照時間" | "降雪量";
export interface ClimateProb {
  area: string;
  code: string;
  kind: ClimateKind;
  below: number;
  normal: number;
  above: number;
  /** 気象庁が「特徴のある確率」と印を付けた階級（無ければ null）。 */
  significant: "below" | "normal" | "above" | null;
}
export interface WeekProb extends ClimateProb {
  /** 「１週目」「２週目」「３～４週目」 */
  week: string;
  from: string | null;
  duration: string | null;
}
export interface MonthForecast {
  title: string | null;
  /** 発表の時刻（ReportDateTime）。 */
  reportAt: string | null;
  /** 対象の期間の初日（TargetDateTime）と長さ（P1M）。 */
  from: string | null;
  duration: string | null;
  /** 電文が対象にする地方（Body の TargetArea）。 */
  area: { name: string; code: string } | null;
  /** 特に注意を要する事項（Headline の文。無ければ null）。 */
  headline: string | null;
  /** 出現の可能性が最も大きい天候（予報官の文。無ければ null）。 */
  general: string | null;
  whole: ClimateProb[];
  weeks: WeekProb[];
  problems: string[];
}

const KINDS: readonly ClimateKind[] = ["気温", "降水量", "日照時間", "降雪量"];
const unescape = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const clean = (s: string | undefined | null) => (s == null ? null : unescape(s.replace(/<[^>]*>/g, "")).replace(/[ \t\r]+/g, " ").replace(/\s*\n\s*/g, "\n").trim() || null);
/** 名前空間の前置き（jmx_eb: など）があっても無くても読む。 */
const el = (name: string) => new RegExp(`<(?:[\\w-]+:)?${name}\\b([^>]*)>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, "g");
const first = (xml: string, name: string) => el(name).exec(xml);
const attr = (attrs: string, name: string) => new RegExp(`\\b${name}=["']([^"']*)["']`).exec(attrs)?.[1] ?? null;

function probs(item: string, areas: { name: string; code: string }[], problems: string[]): (ClimateProb & { refID: string | null })[] {
  const out: (ClimateProb & { refID: string | null })[] = [];
  for (const m of item.matchAll(el("ClimateProbabilityValues"))) {
    const kind = attr(m[1], "kind") as ClimateKind | null;
    if (!kind || !KINDS.includes(kind)) continue;
    const one = (name: string) => {
      const x = first(m[2], name);
      const v = x ? Number(clean(x[2])) : NaN;
      return { v, sig: x ? attr(x[1], "significant") === "true" : false };
    };
    const b = one("ProbabilityOfBelowNormal");
    const n = one("ProbabilityOfNormal");
    const a = one("ProbabilityOfAboveNormal");
    for (const area of areas) {
      if (![b.v, n.v, a.v].every(Number.isFinite) || Math.abs(b.v + n.v + a.v - 100) > 1) {
        problems.push(`確率が読めない・足して100にならない：${area.name} ${kind}`);
        continue;
      }
      out.push({ area: area.name, code: area.code, kind, below: b.v, normal: n.v, above: a.v, significant: a.sig ? "above" : b.sig ? "below" : n.sig ? "normal" : null, refID: attr(m[1], "refID") });
    }
  }
  return out;
}

const areasOf = (item: string) => [...item.matchAll(el("Area"))].map((a) => ({ name: clean(first(a[2], "Name")?.[2]) ?? "", code: clean(first(a[2], "Code")?.[2]) ?? "" })).filter((a) => a.name);

export function parseMonthForecast(xml: string): MonthForecast {
  const problems: string[] = [];
  const head = first(xml, "Head")?.[2] ?? "";
  const body = first(xml, "Body")?.[2] ?? "";
  if (!head || !body) problems.push("電文の Head・Body が見つからない");
  const target = first(body, "TargetArea");
  const area = target ? { name: clean(first(target[2], "Name")?.[2]) ?? "", code: clean(first(target[2], "Code")?.[2]) ?? "" } : null;
  // 週ごとの部分（TimeSeriesInfo）を先に切り出し、残りを「向こう1か月」として読む。
  const series = first(body, "TimeSeriesInfo")?.[2] ?? "";
  const rest = series ? body.replace(series, "") : body;
  const whole = [...rest.matchAll(el("Item"))].flatMap((i) => probs(i[2], areasOf(i[2]), problems)).map(({ refID: _r, ...p }) => p);
  const defs = new Map([...series.matchAll(el("TimeDefine"))].map((d) => [attr(d[1], "timeId") ?? "", { week: clean(first(d[2], "Name")?.[2]) ?? "", from: clean(first(d[2], "DateTime")?.[2]), duration: clean(first(d[2], "Duration")?.[2]) }]));
  const weeks: WeekProb[] = [];
  for (const i of series.matchAll(el("Item")))
    for (const { refID, ...p } of probs(i[2], areasOf(i[2]), problems)) {
      const d = refID ? defs.get(refID) : undefined;
      if (!d || !d.week) problems.push(`週の期間が分からない：${p.area} ${p.kind}`);
      else weeks.push({ ...p, ...d });
    }
  if (!whole.length) problems.push("向こう1か月の確率が1つも読めない");
  return {
    title: clean(first(head, "Title")?.[2]),
    reportAt: clean(first(head, "ReportDateTime")?.[2]),
    from: clean(first(head, "TargetDateTime")?.[2]),
    duration: clean(first(head, "TargetDuration")?.[2]),
    area: area && area.name ? area : null,
    headline: clean(first(first(head, "Headline")?.[2] ?? "", "Text")?.[2]),
    general: clean(first(rest, "GeneralSituationText")?.[2]),
    whole,
    weeks,
    problems: [...new Set(problems)],
  };
}

/** 1か月予報か（VPCK50 には3か月予報・暖候期／寒候期予報も入る）。 */
export const isOneMonth = (f: Pick<MonthForecast, "duration">) => f.duration === "P1M";

/** 階級の言葉：気温は 低い／平年並／高い、ほかは 少ない／平年並／多い。 */
export const classWords = (kind: ClimateKind): [string, string, string] => (kind === "気温" ? ["低い", "平年並", "高い"] : ["少ない", "平年並", "多い"]);

/**
 * その確率の読み方（1行）：いちばん大きい階級を言う。並んでいれば両方（「平年並か高い」）。3つとも同じくらい（40%未満）なら
 * 「はっきりしない」と言う（気象庁の見せ方と同じく、どれも 30〜40% のときは傾向を言わない）。
 */
export function leanOf(p: Pick<ClimateProb, "kind" | "below" | "normal" | "above">): string {
  const w = classWords(p.kind);
  const v = [p.below, p.normal, p.above];
  const top = Math.max(...v);
  if (top < 40) return "はっきりしない";
  const at = v.map((x, i) => (x === top ? i : -1)).filter((i) => i >= 0);
  return at.map((i) => w[i]).join("か");
}

export interface MonthForecastResponse {
  v: 1;
  station: string;
  supported: boolean;
  /** 読めた1か月予報（いちばん新しい発表）。まだ無い・読めないときは無い。 */
  forecast?: Omit<MonthForecast, "problems">;
  /** 画面に出す地域（電文の対象の地方）。 */
  area?: string;
}
