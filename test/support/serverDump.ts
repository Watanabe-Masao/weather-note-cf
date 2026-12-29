// react-dom/server の代わり（e2e/card-height.config.ts だけが使う）：同じ物を返し、札があれば書き出す。
import type { ReactNode } from "react";
import * as server from "react-dom/server.node";
import { dumpCards } from "./cardDump";

const kept = (html: string): string => {
  dumpCards(() => html);
  return html;
};
export const renderToStaticMarkup = (n: ReactNode): string => kept(server.renderToStaticMarkup(n));
export const renderToString = (n: ReactNode): string => kept(server.renderToString(n));
