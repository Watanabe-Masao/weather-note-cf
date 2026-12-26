// きのうの振り返り：記事の置き場の根と日付から、画面に出す形を作る（ファイルを読むところ）。
// アプリへ送る道具（lookback-publish.mjs）と、画面を写す道具（shot.mjs）が、同じ読み方をする。変え方は lookback-wire-lib.mjs。
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { wireOf } from "./lookback-wire-lib.mjs";

const readText = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
};

/** 記事（articles）・材料（materials の .json と .txt）・役の返し（runs、あれば）を読んで、wireOf に渡す。 */
export function wireFromRoot(root, date) {
  const [y, m] = date.split("-");
  const at = (dir, ext) => join(root, dir, y, m, `${date}.${ext}`);
  // 役の返し（runs/<年>/<月>/<日付>.json）があれば、作った AI のモデルの名前を移す。
  return wireOf(readJson(at("articles", "json")), readJson(at("materials", "json")), readText(at("materials", "txt")), readJson(at("runs", "json")));
}

/** 変えた物の大きさの一行（送らずに確かめるとき）。 */
export const sizeOf = (wire) => `流れの節 ${wire.flow.length}・予報との関係 ${wire.forecast ? "あり" : "なし"}・仮説 ${wire.thinking ? "あり" : "なし"}・${JSON.stringify(wire).length} 字`;
