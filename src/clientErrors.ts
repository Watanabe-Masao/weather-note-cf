// 端末で起きたエラーをサーバーに数えてもらう（11/29 レビュー。worker/src/clientErrors.ts）。
// 同じ文言は 1 回だけ、1 回の起動で 10 件まで。送れなくても何もしない（数えるのが失敗を重くしないように）。
import { APP_BUILD } from "./appVersion";

/**
 * どの画面で・どの版で・アプリが前に出ていたか（2026-12-25。前は place がいつも promise で、どこで起きたか分からなかった）。
 * 例：today/koyomi-sheet front BM-vAWnN。画面の部品の名前だけで、地点・日付・書いた文は入れない。
 * エラーの報告が失敗を重くしないように、読めなければ「-」。
 */
export function whereNow(doc: Document | undefined = globalThis.document, build = APP_BUILD): string {
  try {
    const page = doc?.querySelector<HTMLElement>(".app[data-page]")?.dataset.page ?? "-";
    // いちばん手前のシート（あとから開いた物）。大きさの名前などでなく、-sheet で終わる名前を取る
    const top = [...(doc?.querySelectorAll(".msheet, .moon-story") ?? [])].at(-1);
    const names = [...(top?.classList ?? [])];
    const sheet = top ? `/${names.find((n) => n.endsWith("-sheet")) ?? names.find((n) => n === "moon-story") ?? "sheet"}` : "";
    return `${page}${sheet} ${doc?.visibilityState === "hidden" ? "back" : "front"} ${build === "開発版" ? "dev" : build}`;
  } catch {
    return "-";
  }
}

const sent = new Set<string>();
let count = 0;
const MAX = 10;

export function reportClientError(kind: "render" | "error" | "rejection", place: string, message: string): void {
  const key = `${kind}|${message.slice(0, 120)}`;
  if (sent.has(key) || count >= MAX) return;
  sent.add(key);
  count++;
  try {
    const body = JSON.stringify({ kind, place: `${place.slice(0, 20)} ${whereNow()}`.slice(0, 80), message: message.slice(0, 300) });
    if (typeof navigator !== "undefined" && navigator.sendBeacon) navigator.sendBeacon("/api/client-error", new Blob([body], { type: "application/json" }));
    else void fetch("/api/client-error", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    // 送れなくても何もしない
  }
}

/** 拾われなかったエラーと Promise の失敗も数える（画面は止めない）。 */
export function watchClientErrors(): void {
  addEventListener("error", (e) => {
    if (e.error instanceof Error) reportClientError("error", "window", `${e.error.name}: ${e.error.message}`);
  });
  addEventListener("unhandledrejection", (e) => {
    const r = e.reason;
    reportClientError("rejection", "promise", r instanceof Error ? `${r.name}: ${r.message}` : String(r).slice(0, 200));
  });
}
