// 画面側から取りに行く場所の見張り（外部レビュー第2回 6 章「後の工程に残す」・段階4、2026-12-02）：
// 画面（src）と service worker（public/sw.js）が外へ直接取りに行く経路を作らせない。気象の値は Worker を通る（Worker 側は outbound.ts で見張る）。
//
// 画面の構文木から、次の「取りに行く場所」を「ファイル#関数:種類:行き先」の識別子で集める（画面と Worker で使う共通のコード shared も）：
//   fetch       … fetch(…)・window.fetch(…)・globalThis.fetch(…)・self.fetch(…)（service worker の self も）
//   beacon      … navigator.sendBeacon(…)
//   xhr・sse・ws … new XMLHttpRequest()・new EventSource(…)・new WebSocket(…)（window. などを付けても）
//   api         … api(…)（アカウントの取得のまとめ、src/account/account.ts）
// 行き先：1つ目の引数の頭（文字・テンプレートの頭・同じファイルの定数の文字）から ? より前。分からなければ "(dynamic)"。
// 一覧（outbound-front.json）に無い識別子・数が増えた識別子は試験が落とす。行き先が同じ場所（"/" で始まる）でない物も落とす（"(dynamic)" は理由つきで一覧に）。
// "/api/…" の行き先は、Worker にその道（worker/src の "/api/…" の文字）があること。文字があることと道として振り分けていることは同じではない（簡易の照合）。
// API の道の共通の登録簿を作ったら、そちらを正本にする（外部レビュー #700 の審査、12/2）。
// ブラウザの側の CSP（public/_headers）は、報告だけのモードと止めるモードのどちらも、ディレクティブごとの決まった許可値だけにする（cspViolations）。
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { type Node, sourceFiles, walkWithFns } from "./calcSites";
import { fetchAliasesIn, isFetchRef } from "./fetchRefs";

export const FRONT_ROOTS = ["src", "shared", "public/sw.js"];
/** 取りに行く関数を持つ全体の物（window.fetch など）。 */
const GLOBALS = new Set(["window", "globalThis", "self"]);
/** 名前か、window. などを付けた名前。 */
const globalName = (n: Node | undefined): string | null => {
  if (n?.type === "Identifier") return n.name as string;
  if (n?.type === "MemberExpression" && !n.computed && GLOBALS.has((n.object as Node)?.name as string)) return (n.property as Node)?.name as string;
  return null;
};
const SKIP = [/\.test\.tsx?$/, /\/test\//];

export interface FrontSite {
  file: string;
  fn: string;
  kind: "fetch" | "beacon" | "xhr" | "sse" | "ws" | "api" | "fetchJson" | "alias";
  to: string;
  line: number;
}

export const frontKey = (s: Pick<FrontSite, "file" | "fn" | "kind" | "to">) => `${s.file}#${s.fn}:${s.kind}:${s.to}`;

const cut = (s: string) => s.split("?")[0];

/** 1つのファイルの取りに行く場所。 */
export function frontSitesIn(path: string, src = readFileSync(path, "utf8")): FrontSite[] {
  const file = relative(".", path);
  // 同じファイルの定数（const X = "/data/…"）は、行き先に直す。
  const consts = new Map<string, string>();
  walkWithFns(path, src, (node: Node) => {
    if (node.type !== "VariableDeclarator") return;
    const id = (node.id as Node)?.name as string | undefined;
    const init = node.init as Node | undefined;
    if (id && init?.type === "Literal" && typeof init.value === "string") consts.set(id, init.value);
  });
  const target = (a: Node | undefined): string => {
    if (!a) return "(dynamic)";
    if (a.type === "Literal" && typeof a.value === "string") return cut(a.value);
    if (a.type === "TemplateLiteral") {
      const q = (a.quasis as Node[] | undefined)?.[0];
      const head = ((q?.value as { cooked?: string } | undefined)?.cooked ?? "") as string;
      return head ? cut(head) : "(dynamic)";
    }
    if (a.type === "Identifier" && consts.has(a.name as string)) return cut(consts.get(a.name as string)!);
    return "(dynamic)";
  };
  const out: FrontSite[] = [];
  walkWithFns(path, src, (node: Node, fn, line) => {
    const args = node.arguments as Node[] | undefined;
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      if (isFetchRef(callee)) out.push({ file, fn, kind: "fetch", to: target(args?.[0]), line });
      if (callee?.type === "Identifier" && callee.name === "api") out.push({ file, fn, kind: "api", to: target(args?.[0]), line });
      // 画面のデータの取得のまとめ（src/data/fetchJson.ts）：fetchJson(…)・this.fetchJson(…)（第5回 R5-02 で見つけた：これまで行き先が見えていなかった）
      const wrap = callee?.type === "Identifier" ? callee.name : callee?.type === "MemberExpression" && !callee.computed ? (callee.property as Node)?.name : null;
      if (wrap === "fetchJson") out.push({ file, fn, kind: "fetchJson", to: target(args?.[0]), line });
      if (callee?.type === "MemberExpression" && (callee.property as Node)?.name === "sendBeacon") out.push({ file, fn, kind: "beacon", to: target(args?.[0]), line });
    }
    if (node.type === "NewExpression") {
      const c = globalName(node.callee as Node);
      const kind = c === "XMLHttpRequest" ? "xhr" : c === "EventSource" ? "sse" : c === "WebSocket" ? "ws" : null;
      if (kind) out.push({ file, fn, kind, to: kind === "xhr" ? "(dynamic)" : target(args?.[0]), line });
    }
  });
  // fetch を呼ばずに参照する（別名にする・渡す）：行き先が追えないので、一覧に理由が無ければ落とす（R5-02）。
  for (const a of fetchAliasesIn(path, src)) out.push({ file, fn: a.fn, kind: "alias", to: "(alias)", line: a.line });
  return out;
}

export function allFrontSites(): FrontSite[] {
  return FRONT_ROOTS.flatMap((r) => (r.endsWith(".js") ? [r] : sourceFiles(r)))
    .filter((f) => !SKIP.some((x) => x.test(f.replace(/\\/g, "/"))))
    .flatMap((f) => frontSitesIn(f));
}

export function frontCounts(sites: FrontSite[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sites) out[frontKey(s)] = (out[frontKey(s)] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

export interface FrontListed {
  n: number;
  /** 行き先が "(dynamic)" のとき：実際にどこへ行くか（同じ場所であること）の理由。 */
  why?: string;
}

/** 識別子の行き先（ファイル#関数:種類: より後。行き先に ":" があってもよい）。 */
export const toOf = (key: string) => /^[^#]+#[^:]+:[A-Za-z]+:(.*)$/.exec(key)?.[1] ?? key;

/** 自分（同じ場所）への行き先か："/" で始まり、"//" でない。 */
export const sameOrigin = (to: string) => {
  // 第5回 R5-02：文字の頭でなく、URL として解いた origin で比べる（"/\\evil.test" は URL では外の先になる）。
  if (!to.startsWith("/")) return false;
  try {
    return new URL(to, `${SELF}/`).origin === SELF;
  } catch {
    return false;
  }
};
const SELF = "https://app.invalid";

/** Worker にある道："/api/…" の文字（"/" で終わる物は頭が合えばよい）。 */
export function workerRoutes(): string[] {
  const out = new Set<string>();
  for (const f of sourceFiles("worker/src").filter((x) => !SKIP.some((r) => r.test(x)))) {
    walkWithFns(f, readFileSync(f, "utf8"), (node: Node) => {
      if (node.type === "Literal" && typeof node.value === "string" && /^\/api\/[a-z0-9/_-]+$/i.test(node.value)) out.add(node.value);
    });
  }
  return [...out].sort();
}

export const routeKnown = (to: string, routes: readonly string[]) => routes.some((r) => to === r || (r.endsWith("/") && to.startsWith(r)));

/**
 * CSP のディレクティブごとの許可値（外部レビュー #700 の審査、12/2：通信先と絵・スクリプトで許す物を分ける）。
 * どれも必ず書く（無ければ default-src に頼ることになり、意図が変わっても気づけない）。ここに無い値を足すと落ちる。
 */
export const CSP_POLICY: Record<string, readonly string[]> = {
  "default-src": ["'self'"],
  "connect-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:"],
  "media-src": ["'self'", "blob:"],
  "worker-src": ["'self'", "blob:"],
  "font-src": ["'self'", "data:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
};

/** _headers の CSP の行（報告だけのモードと止めるモード）。 */
export const cspLines = (headers: string) =>
  headers
    .split("\n")
    // ヘッダーの名前は大文字・小文字を区別しない（第5回 R5-01）。モードの名前はそろえて返す。
    .map((l) => /^\s*(content-security-policy(-report-only)?)\s*:\s*(.*)$/i.exec(l))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ mode: m[2] ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy", csp: m[3] }));

/** CSP の、決まりと違う所。どの行も（両方のモードを）見る。空ならよい。 */
export function cspViolations(headers: string): string[] {
  const lines = cspLines(headers);
  if (!lines.length) return ["CSP が無い"];
  const bad: string[] = [];
  for (const { mode, csp } of lines) {
    const dirs = new Map<string, string[]>();
    for (const part of csp.split(";").map((x) => x.trim()).filter(Boolean)) {
      const [raw, ...vals] = part.split(/\s+/);
      const name = raw.toLowerCase();
      // 同じディレクティブが2回あると、ブラウザは最初のものを使う。検査とずれるので、重なり自体を落とす（第5回 R5-01）。
      if (dirs.has(name)) bad.push(`${mode}：${name} が重なっている`);
      else dirs.set(name, vals);
    }
    for (const [name, allowed] of Object.entries(CSP_POLICY)) {
      const vals = dirs.get(name);
      if (!vals) {
        bad.push(`${mode}：${name} が無い`);
        continue;
      }
      if (!vals.length) {
        bad.push(`${mode}：${name} の値が無い`);
        continue;
      }
      for (const v of vals) if (!allowed.includes(v)) bad.push(`${mode}：${name} ${v}`);
    }
  }
  return bad;
}
