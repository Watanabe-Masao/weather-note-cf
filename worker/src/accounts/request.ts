// 要求を受ける・返すときの決まり：断る（Refused）・JSON で返す・本文を読む（このサイトからだけ）・ログイン ID の形。
// ---- requests --------------------------------------------------------------------------------

export class Refused extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export const json = (v: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });

const LOGIN_RE = /^[a-zA-Z0-9._-]{3,32}$/;
export const loginIdOf = (v: unknown) => {
  if (typeof v !== "string" || !LOGIN_RE.test(v.trim())) throw new Refused("ログインIDは3〜32文字の英数字（. _ - も可）です。");
  return v.trim();
};

/** POST only from this site, as JSON (with SameSite=Strict, this closes cross-site requests). */
export async function body(req: Request): Promise<Record<string, unknown>> {
  const origin = req.headers.get("Origin");
  if (origin && origin !== new URL(req.url).origin) throw new Refused("このサイトからの操作ではありません。", 403);
  if (!(req.headers.get("Content-Type") ?? "").includes("application/json")) throw new Refused("送り方が正しくありません。", 415);
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") throw new Refused("送り方が正しくありません。");
  return b;
}
