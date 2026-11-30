// 警報・注意報の電文を読む（#412、2026-11-30。調査 R13：research/wpe-prep/R13_警報の読み取り.md）。保存した電文
// （warningArchive.ts）から、高知市（市町村等 3920100）の種類ごとの状態（発表・継続・解除・なし）を取り出す。
// 12/28 に高知地方気象台の「警報・注意報発表状況」（11月分の PDF）と照らす（#303）。画面には出さず、管理者だけ。
//
// - 状態は Body の `Warning type="気象警報・注意報（市町村等）"` の、Area/Code が 3920100 の Item の Kind ごと。
//   見出し（Head/Headline）は状態を持たないので使わない。県・地域の行の「解除」を高知市に当てない。
// - VPWW53 は発表のたびに、その時点の全部の種類がそろう。Ｒ０６（VPWW55〜61）は変わった要素の分だけ。
// - 訂正・取消（InfoType）は、そのまま書く（11月の見本には実例が無い、推測で扱いを決めない）。

export const KOCHI_CITY = "3920100";

export interface CityKind {
  name: string;
  code: string;
  status: string;
  /** 前の種類（Ｒ０６ と VPWW54。切り替えのときに違う）。 */
  last?: string;
}

export interface WarningRead {
  title: string | null;
  issuedAt: string | null;
  infoType: string | null;
  /** 高知市の種類ごとの状態。高知市の Item が無ければ null（その電文は高知市を含まない）。 */
  city: CityKind[] | null;
  change: string | null;
}

const one = (s: string, tag: string) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(s)?.[1] ?? null;

export function readWarning(xml: string, area = KOCHI_CITY): WarningRead {
  const head = xml.slice(0, Math.max(0, xml.indexOf("<Body")) || xml.length);
  const title = one(head.replace(/<Control>[\s\S]*?<\/Control>/, ""), "Title");
  const issuedAt = one(head, "ReportDateTime");
  const infoType = one(head, "InfoType");
  const body = xml.slice(Math.max(0, xml.indexOf("<Body")));
  const block = /<Warning type="気象警報・注意報（市町村等）">([\s\S]*?)<\/Warning>/.exec(body)?.[1] ?? "";
  const item = [...block.matchAll(/<Item>([\s\S]*?)<\/Item>/g)].map((m) => m[1]).find((it) => new RegExp(`<Area>\\s*<Name>[^<]*</Name>\\s*<Code>${area}</Code>`).test(it));
  if (!item) return { title, issuedAt, infoType, city: null, change: null };
  const city = [...item.matchAll(/<Kind>([\s\S]*?)<\/Kind>/g)]
    .map((m) => m[1])
    // LastKind の中の Name・Code を、その種類のものと取り違えない。
    .map((k) => ({ k, own: k.replace(/<LastKind>[\s\S]*?<\/LastKind>/, ""), last: /<LastKind>[\s\S]*?<Name>([^<]*)<\/Name>/.exec(k)?.[1] }))
    .filter(({ own }) => one(own, "Status") != null)
    .map(({ own, last }) => {
      const name = one(own, "Name") ?? "";
      const out: CityKind = { name, code: one(own, "Code") ?? "", status: one(own, "Status") ?? "" };
      if (last && last !== name) out.last = last;
      return out;
    });
  return { title, issuedAt, infoType, city, change: one(item, "ChangeStatus") };
}

/** 1通を1行に：「11/17 13:49 VPWW53 発表｜雷注意報 継続・強風注意報 継続」。 */
export function warningLine(kind: string, r: WarningRead): string {
  const t = r.issuedAt ? `${+r.issuedAt.slice(5, 7)}/${+r.issuedAt.slice(8, 10)} ${r.issuedAt.slice(11, 16)}` : "時刻なし";
  const city = r.city == null ? "（高知市なし）" : r.city.length ? r.city.map((c) => (c.name ? `${c.name} ${c.status}${c.last ? `（前：${c.last}）` : ""}` : c.status)).join("・") : "（種類なし）";
  return `${t} ${kind} ${r.infoType ?? ""}｜${city}`;
}

/** 管理者の一覧（読むだけ）：期間の警報・注意報の電文（VPWW）を発表の順に、高知市の状態つきで。 */
export async function warningList(
  db: { prepare(q: string): { bind(...a: unknown[]): { all<T>(): Promise<{ results: T[] }>; first<T>(): Promise<T | null> } } },
  from: string | null,
  to: string | null,
): Promise<{ v: 1; from: string; to: string; first: string | null; count: number; lines: { id: string; kind: string; issuedAt: string | null; line: string; city: CityKind[] | null; infoType: string | null }[] } | { error: string }> {
  const ok = (d: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (!ok(from) || !ok(to) || from! > to!) return { error: "from・to は YYYY-MM-DD で、from が先" };
  const first = (await db.prepare("SELECT MIN(issued_at) AS m FROM warning_telegrams WHERE office = ?").bind("390000").first<{ m: string | null }>())?.m ?? null;
  const rows = (
    await db
      .prepare("SELECT id, kind, issued_at, xml FROM warning_telegrams WHERE office = ? AND kind LIKE 'VPWW%' AND issued_at >= ? AND issued_at < ? ORDER BY issued_at, kind LIMIT 1000")
      .bind("390000", `${from}T00:00`, `${to}T24:00`)
      .all<{ id: string; kind: string; issued_at: string | null; xml: string }>()
  ).results;
  const lines = rows.map((r) => {
    const w = readWarning(r.xml);
    return { id: r.id, kind: r.kind, issuedAt: r.issued_at, line: warningLine(r.kind, w), city: w.city, infoType: w.infoType };
  });
  return { v: 1, from: from!, to: to!, first, count: lines.length, lines };
}
