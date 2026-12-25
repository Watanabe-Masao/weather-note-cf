// 起動の時間（#569 の保留「最初の読み込みの重さ」の測り方、2026-11-30）：この端末で開くたびに、開いてから
// 最初の画面に数字が出るまでの時間と、読んだ JS の量を、端末に5回分だけ覚える（送らない）。管理者のデータの保守の
// 「全部コピー」の最後に付くので、渡辺さんの iPhone で、後から読む形にする前と後を比べられる。
// ブラウザの記録（Navigation Timing・Paint Timing・Resource Timing）を読むだけ。取れない値は「—」。
// 1日・比較のどちらで開いても測る（11/30 の性能の分析：比較で開いた回が残らず、あとで1日に移った回は移るまでの時間が入っていた）。
// 開いたときの画面を覚え、数字が出る前に別の画面へ移った回は記録しない（起動の時間ではないため）。

const KEY = "weather-note:startup";
const KEEP = 5;

export type StartupView = "day" | "compare" | "today";

export interface StartupRecord {
  /** 開いた時刻（ISO）。 */
  at: string;
  /** 開いたときの画面（1日・比較）。古い記録には無い。 */
  mode?: StartupView;
  /** 最初に何かが描かれるまで（ms、first-contentful-paint）。 */
  fcp: number | null;
  /** 最初の画面（1日の見出し・比較の表の両方の日）に数字が出るまで（ms）。 */
  view: number | null;
  /** 最初に読んだ JS（kB、通信した量。0 なら Service Worker・端末から）。 */
  jsKb: number | null;
  /** 最初に読んだ JS の数。 */
  jsCount: number;
  /** 開いた時に Service Worker が受け持っていたか。 */
  sw: boolean;
  /** ストアの準備（WeatherStore.start）にかかった時間（ms）。11/30 から。 */
  storeMs?: number;
  /** 最初の画面のあとに回した、保存した古い予報の片付けの時間（ms）。11/30 から。 */
  pruneMs?: number;
  /** 比較で開いたとき：見ている日（今日など）の数字・比べる日（前年など）の数字が出るまで（ms）。12/1 から（③ 比較の先読みの見直し、rv-9）。 */
  targetMs?: number;
  compareMs?: number;
  /** 比較のほかの比べ方の日を先に取りに行き始めた時刻（ms）と、その日の数。12/1 から。 */
  prefetchMs?: number;
  prefetchDays?: number;
}

type Extra = Pick<StartupRecord, "storeMs" | "pruneMs" | "targetMs" | "compareMs" | "prefetchMs" | "prefetchDays">;

let done = false;
let started: StartupView | null = null;
/** この起動の記録の時刻（書いたあとに片付けの時間を足すため）と、書く前に届いた分。 */
let writtenAt: string | null = null;
const extra: Extra = {};

/** ストアの準備・後の片付けの時間を、この起動の記録に足す（記録を書く前なら書くときに、書いたあとなら書き足す）。 */
export function noteStartup(part: "store" | "prune", ms: number): void {
  addExtra({ [part === "store" ? "storeMs" : "pruneMs"]: ms });
}

/**
 * 比較で開いたときの中身（rv-9）：見ている日・比べる日の数字が出た時刻と、ほかの比べ方の先読みを始めた時刻。
 * 起動の最初の1回だけ（同じ項目の2回目からは何もしない）。比較で開いた回でなければ何もしない。
 */
export function noteCompareStartup(part: "target" | "compare" | "prefetch", days?: number): void {
  if (typeof performance === "undefined" || (started != null && started !== "compare")) return;
  const key = `${part}Ms` as const;
  if (extra[key] != null) return;
  const ms = Math.round(performance.now());
  addExtra(part === "prefetch" ? { prefetchMs: ms, prefetchDays: days ?? 0 } : { [key]: ms });
}

function addExtra(more: Extra): void {
  Object.assign(extra, more);
  if (!writtenAt) return;
  try {
    const list = readStartup();
    if (list[0]?.at !== writtenAt) return;
    list[0] = { ...list[0], ...more };
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 覚えられないときは足さない
  }
}

/** 開いたときの画面を覚える（最初の1回だけ効く）。 */
export function startupView(mode: StartupView): void {
  if (started == null) started = mode;
}

/** 最初の画面に数字が出たときに1回だけ呼ぶ（2回目からは何もしない）。開いた画面と違う画面からなら、記録しないで終える。 */
export function markFirstView(mode: StartupView): void {
  if (done || typeof performance === "undefined") return;
  done = true;
  if (started != null && started !== mode) return;
  const view = Math.round(performance.now());
  // 描かれたあとに測る（fcp が記録されるのを待つ）。
  setTimeout(() => {
    try {
      const paint = performance.getEntriesByName("first-contentful-paint")[0];
      const js = (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter((r) => r.name.endsWith(".js") && r.startTime < view);
      const rec: StartupRecord = {
        at: new Date().toISOString(),
        mode,
        fcp: paint ? Math.round(paint.startTime) : null,
        view,
        jsKb: js.length ? Math.round(js.reduce((t, r) => t + (r.transferSize || 0), 0) / 100) / 10 : null,
        jsCount: js.length,
        sw: !!navigator.serviceWorker?.controller,
        ...extra,
      };
      const list = [rec, ...readStartup()].slice(0, KEEP);
      localStorage.setItem(KEY, JSON.stringify(list));
      writtenAt = rec.at;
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
