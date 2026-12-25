// アプリ全体の見た目：src/styles.css が @import で並べる styles/ のファイルを、当たる順につないで返す。
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const INDEX = "src/styles.css";
export const APP_CSS_FILES = [...readFileSync(INDEX, "utf8").matchAll(/^@import "([^"]+)";/gm)].map((m) => join(dirname(INDEX), m[1]!));
export const appCss = () => APP_CSS_FILES.map((f) => readFileSync(f, "utf8")).join("\n");
