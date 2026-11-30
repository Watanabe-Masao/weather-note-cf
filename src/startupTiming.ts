// 起動の時間（#569 の保留「最初の読み込みの重さ」の測り方、2026-11-30）：この端末で開くたびに、開いてから
// 最初の画面に数字が出るまでの時間と、読んだ JS の量を、端末に5回分だけ覚える（送らない）。管理者のデータの保守の
// 「全部コピー」の最後に付くので、渡辺さんの iPhone で、後から読む形にする前と後を比べられる。
// ブラウザの記録（Navigation Timing・Paint Timing・Resource Timing）を読むだけ。取れない値は「—」。

const KEY = "weather-note:startup";
const KEEP = 5;

export interface StartupRecord {
  /** 開いた時刻（ISO）。 */
  at: string;
  /** 最初に何かが描かれるまで（ms、first-contentful-paint）。 */
  fcp: number | null;
  /** 最初の画面（1日の見出し・比較の表）に数字が出るまで（ms）。 */
  view: number | null;
  /** 最初に読んだ JS（kB、通信した量。0 なら Service Worker・端末から）。 */
  jsKb: number | null;
  /** 最初に読んだ JS の数。 */
  jsCount: number;
  /** 開いた時に Service Worker が受け持っていたか。 */
  sw: boolean;
}

let done = false;

/** 最初の画面に数字が出たときに1回だけ呼ぶ（2回目からは何もしない）。 */
export function markFirstView(): void {
  if (done || typeof performance === "undefined") return;
  done = true;
  const view = Math.round(performance.now());
  // 描かれたあとに測る（fcp が記録されるのを待つ）。
  setTimeout(() => {
    try {
      const paint = performance.getEntriesByName("first-contentful-paint")[0];
      const js = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((r) => r.name.endsWith(".js") && r.startTime < view);
      const rec: StartupRecord = {
        at: new Date().toISOString(),
        fcp: paint ? Math.round(paint.startTime) : null,
        view,
        jsKb: js.length ? Math.round(js.reduce((t, r) => t + (r.transferSize || 0), 0) / 100) / 10 : null,
        jsCount: js.length,
        sw: !!navigator.serviceWorker?.controller,
      };
      const list = [rec, ...readStartup()].slice(0, KEEP);
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // 端末に保存できないとき（プライベートなど）は覚えない。
    }
  }, 500);
}

export function readStartup(): StartupRecord[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** 「全部コピー」に付ける行。 */
export function startupText(list: StartupRecord[] = readStartup()): string {
  if (!list.length) return "この端末の起動の時間：まだ記録がありません（開き直すと記録されます）";
  const ms = (v: number | null) => (v == null ? "—" : `${(v / 1000).toFixed(2)}秒`);
  return [
    "この端末の起動の時間（新しい順、端末にだけ5回分）",
    ...list.map(
      (r) =>
        `- ${r.at.slice(5, 16).replace("T", " ")}（UTC）：最初の描画 ${ms(r.fcp)}・数字が出るまで ${ms(r.view)}・JS ${r.jsCount}本 ${r.jsKb == null ? "—" : r.jsKb === 0 ? "通信なし（端末から）" : `${r.jsKb}kB 通信`}${r.sw ? "" : "・Service Worker なし（初めて／更新直後）"}`,
    ),
  ].join("\n");
}
