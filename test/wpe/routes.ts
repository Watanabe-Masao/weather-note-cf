// Worker の API の道と定時処理の段の一覧（WPE Phase 2・V15-2-01、2026-12-02）：コードの形（構文木）から作る。
// 外部レビュー第5回：「"/api/…" の文字があること」と「道として振り分けていること」は同じではない。
// ここでは、振り分けの場所の形だけを道として数える：
//   worker/src/index.ts    … switch (url.pathname) の case "/api/…"、url.pathname.startsWith("/api/…/")（頭が合う道）、
//                            p === "/api/…"（fetch の入口で先に振り分ける報告の道）、isAccountPath の先（accounts.ts へ）
//   worker/src/accounts.ts … ACCOUNT_PATHS（頭が合う道の入口）と、path.startsWith("/api/…")。先の道は accounts/ の signIn・mine・admin の path === "/api/…"
// 定時処理の段：index.ts の scheduled の stage("名前", …)。
// どちらも一覧（api-routes.json）と比べ、増えた・減ったら落とす（書き直しは WPE_WRITE=1）。画面側の取得経路の照合（front.test.ts）は、この道を正本に使う。
import { readFileSync } from "node:fs";
import { type Node, walkWithFns } from "./calcSites";

export interface ApiRoute {
  path: string;
  /**
   * exact：その道だけ。prefix：頭が合う道（"/api/rain-tile/" …、その下の名前を道として受ける）。
   * dispatch：振り分けの入口（accounts.ts の ACCOUNT_PATHS・その中の頭の検査）。その下のどれかの道があるとは限らないので、行き先の照合には使わない。
   */
  match: "exact" | "prefix" | "dispatch";
  file: string;
}

const lit = (n: Node | undefined): string | null => (n?.type === "Literal" && typeof n.value === "string" ? n.value : null);
const isApi = (s: string | null): s is string => !!s && s.startsWith("/api/");

/** ファイルの、振り分けの形の道。pathNames：道を入れた変数の名前（url.pathname・path・p）。 */
export function routesIn(file: string, src = readFileSync(file, "utf8")): ApiRoute[] {
  const out: ApiRoute[] = [];
  const add = (path: string, match: ApiRoute["match"]) => out.push({ path, match, file });
  const isPathRef = (n: Node | undefined): boolean => {
    if (!n) return false;
    if (n.type === "Identifier") return ["path", "p", "pathname"].includes(n.name as string);
    return n.type === "MemberExpression" && (n.property as Node)?.name === "pathname";
  };
  walkWithFns(file, src, (node: Node) => {
    if (node.type === "SwitchStatement" && isPathRef(node.discriminant as Node)) {
      for (const c of (node.cases as Node[]) ?? []) {
        const v = lit(c.test as Node);
        if (isApi(v)) add(v, "exact");
      }
    }
    if (node.type === "BinaryExpression" && (node.operator === "===" || node.operator === "==")) {
      const [a, b] = [node.left as Node, node.right as Node];
      const v = isPathRef(a) ? lit(b) : isPathRef(b) ? lit(a) : null;
      if (isApi(v)) add(v, "exact");
    }
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      if (callee?.type === "MemberExpression" && (callee.property as Node)?.name === "startsWith" && isPathRef(callee.object as Node)) {
        const v = lit((node.arguments as Node[])?.[0]);
        if (isApi(v)) add(v, file.endsWith("accounts.ts") ? "dispatch" : "prefix");
      }
    }
    // ACCOUNT_PATHS = ["/api/auth/", …]：isAccountPath が頭で振り分ける
    if (node.type === "VariableDeclarator" && (node.id as Node)?.name === "ACCOUNT_PATHS") {
      for (const e of ((node.init as Node)?.elements as Node[]) ?? []) {
        const v = lit(e);
        if (isApi(v)) add(v, "dispatch");
      }
    }
  });
  return out;
}

export const ROUTE_FILES = ["worker/src/index.ts", "worker/src/accounts.ts", "worker/src/accounts/signIn.ts", "worker/src/accounts/mine.ts", "worker/src/accounts/admin.ts"];

/** 道の一覧（重なりは1つに、並べて）。 */
export function apiRoutes(): ApiRoute[] {
  const seen = new Map<string, ApiRoute>();
  for (const r of ROUTE_FILES.flatMap((f) => routesIn(f))) {
    const k = `${r.match}:${r.path}`;
    if (!seen.has(k)) seen.set(k, r);
  }
  return [...seen.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.match < b.match ? -1 : 1));
}

/** 画面の行き先が、道のどれかに当たるか（その道か、頭が合う道）。 */
export const routeOf = (to: string, routes: readonly ApiRoute[]) => routes.find((r) => (r.match === "exact" ? to === r.path : r.match === "prefix" && to.startsWith(r.path)));

/** 定時処理の段の名前（scheduled の stage("名前", …)、並び順）。 */
export function cronStages(file = "worker/src/index.ts", src = readFileSync(file, "utf8")): string[] {
  const out: string[] = [];
  walkWithFns(file, src, (node: Node, fn) => {
    if (!fn.startsWith("scheduled")) return;
    if (node.type === "CallExpression" && (node.callee as Node)?.type === "Identifier" && (node.callee as Node).name === "stage") {
      const v = lit((node.arguments as Node[])?.[0]);
      if (v) out.push(v);
    }
  });
  return out;
}
