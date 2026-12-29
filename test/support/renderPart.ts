// 部品を描く試験の土台（12/13 段2：受け口の 17 件を、部品の側だけを壊して落とすため。渡辺さん 20:01 案 1）。
// 試験のファイルの先頭に「// @vitest-environment jsdom」を書いて使う。描いた文字を返し、描いたものは片づける。
// 文字はページ全体から取る（シートは body の直下に描かれるため）。要素の境目には空白を 1 つ入れる（「最高」「19.7」がつながらないように）。
// 店（store）の代わりは test/support/store.ts の storeWith（確定か・取った時刻を呼ぶ所で FIXED・VARIABLE から選ぶ。12/14 試験の見直し A で 1 つにした）。
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import type { WeatherRow } from "../../shared/types";
import { dumpCards } from "./cardDump";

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
  dumpCards(() => document.body.innerHTML);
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
