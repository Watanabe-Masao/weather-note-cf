// 開発のとき（vite dev）の入口。することは jsx-runtime.ts と同じ。
import * as React from "react/jsx-dev-runtime";
import { withBreaks } from "./children";

export const Fragment = React.Fragment;
export const jsxDEV: typeof React.jsxDEV = (type, props, ...rest) => React.jsxDEV(type, withBreaks(type, props as object), ...rest);
