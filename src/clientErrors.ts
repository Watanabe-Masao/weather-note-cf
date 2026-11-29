// 端末で起きたエラーをサーバーに数えてもらう（11/29 レビュー。worker/src/clientErrors.ts）。
// 同じ文言は 1 回だけ、1 回の起動で 10 件まで。送れなくても何もしない（数えるのが失敗を重くしないように）。
const sent = new Set<string>();
let count = 0;
const MAX = 10;

export function reportClientError(kind: "render" | "error" | "rejection", place: string, message: string): void {
  const key = `${kind}|${message.slice(0, 120)}`;
  if (sent.has(key) || count >= MAX) return;
  sent.add(key);
  count++;
  try {
    const body = JSON.stringify({ kind, place: place.slice(0, 80), message: message.slice(0, 300) });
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
