// 部品を描く試験の土台（12/13 段2：受け口の 17 件を、部品の側だけを壊して落とすため。渡辺さん 20:01 案 1）。
// 試験のファイルの先頭に「// @vitest-environment jsdom」を書いて使う。描いた文字を返し、描いたものは片づける。
// 文字はページ全体から取る（シートは body の直下に描かれるため）。要素の境目には空白を 1 つ入れる（「最高」「19.7」がつながらないように）。
// 店（store）の代わり：決めた日だけ確定の行があり、時間の値は空。ほかの呼び出しは何もしない（取りに行かない）。
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import type { WeatherRow } from "../../shared/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** then：描いたあとに押す操作など（例：シートを開く）。押したあとの文字を返す。 */
export function renderPart<P extends object>(C: ComponentType<P>, props: P, then?: (body: HTMLElement) => void): string {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  act(() => root.render(createElement(QueryClientProvider, { client }, createElement(C, props))));
  if (then) act(() => then(document.body));
  const text = textOf(document.body);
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

export function fakeStore(rows: Record<string, WeatherRow>, hours: Record<string, WeatherRow[]> = {}) {
  const noop = () => undefined;
  const t: Record<string, unknown> = {
    getDay: (_s: string, d: string) => ({ state: "ready", kind: "fixed", fetchedAt: 0, row: rows[d] ?? null }),
    getHours: (_s: string, d: string) => ({ state: "ready", rows: hours[d] ?? [] }),
    subscribe: () => noop,
  };
  return new Proxy(t, { get: (o, k: string) => (k in o ? o[k] : noop) }) as never;
}
