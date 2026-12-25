// React の jsx の入口の前に、折ってよい所の印を入れる段を 1 つ挟む（vite.config.ts の jsxImportSource がここを指す）。
import * as React from "react/jsx-runtime";
import { withBreaks } from "./children";

type Jsx = typeof React.jsx;
export const Fragment = React.Fragment;
export const jsx: Jsx = (type, props, key) => React.jsx(type, withBreaks(type, props as object), key);
export const jsxs: Jsx = (type, props, key) => React.jsxs(type, withBreaks(type, props as object), key);
