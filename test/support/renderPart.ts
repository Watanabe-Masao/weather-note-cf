// 部品を描く試験の土台（12/13 段2：受け口の 17 件を、部品の側だけを壊して落とすため。渡辺さん 20:01 案 1）。
// 試験のファイルの先頭に「// @vitest-environment jsdom」を書いて使う。描いた文字を返し、描いたものは片づける。
// 文字はページ全体から取る（シートは body の直下に描かれるため）。要素の境目には空白を 1 つ入れる（「最高」「19.7」がつながらないように）。
// 店（store）の代わり：決めた日だけ確定の行があり（取った時刻はその日の 3 日後＝確定のあと）、時間の値は空。ほかの呼び出しは何もしない（取りに行かない）。
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import type { WeatherRow } from "../../shared/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom に無いもの（グラフの幅を測る・画面の広さを見る）。測らない・広さは決まった値で返す。
const g = globalThis as Record<string, unknown>;
if (typeof window !== "undefined") {
  g.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as never;
}

/** read：文字の代わりに読む物（例：無いわけの印の data-why）。then：描いたあとに押す操作など（例：シートを開く）。rerender で同じ部品に別の props を渡し直せる（開いたまま店の状態が変わる、など）。押したあとの文字を返す。 */
export function renderPart<P extends object>(C: ComponentType<P>, props: P, then?: ((body: HTMLElement, rerender: (p: P) => void) => void) | null, read?: (body: HTMLElement) => string): string {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  const draw = (p: P) => root.render(createElement(QueryClientProvider, { client }, createElement(C, p)));
  act(() => draw(props));
  if (then) act(() => then(document.body, (p) => draw(p)));
  const text = read ? read(document.body) : textOf(document.body);
  act(() => root.unmount());
  el.remove();
  return text;
}

const textOf = (n: Node): string => {
  const parts: string[] = [];
  const walk = (x: Node) => {
    if (x.nodeType === 3) parts.push(x.textContent ?? "");
    else if (x.nodeType === 1 && !["SCRIPT", "STYLE"].includes((x as Element).tagName)) {
      x.childNodes.forEach(walk);
      parts.push(" ");
    }
  };
  walk(n);
  return parts.join("").replace(/\s+/g, " ").trim();
};

export function fakeStore(
  rows: Record<string, WeatherRow>,
  hours: Record<string, WeatherRow[]> = {},
  /** 状態を替える日：days は日の値の状態（"error"・"empty"）、hourStates は時間の値の状態（"error"・"empty"）。 */
  opt: { days?: Record<string, "error" | "empty">; hourStates?: Record<string, "error" | "empty">; hoursComing?: boolean } = {},
) {
  const noop = () => undefined;
  const t: Record<string, unknown> = {
    getDay: (_s: string, d: string) => (opt.days?.[d] ? { state: opt.days[d], row: null } : { state: "ready", kind: "fixed", fetchedAt: Date.parse(`${d}T15:00:00Z`) + 3 * 86_400_000, row: rows[d] ?? null }),
    getHours: (_s: string, d: string) => (opt.hourStates?.[d] ? { state: opt.hourStates[d], rows: [] } : { state: "ready", rows: hours[d] ?? [] }),
    hoursComing: () => opt.hoursComing ?? false,
    subscribe: () => noop,
  };
  return new Proxy(t, { get: (o, k: string) => (k in o ? o[k] : noop) }) as never;
}
