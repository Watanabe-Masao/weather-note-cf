// 元の画像（生成したままの大きな絵・作業用の絵）の置き場所。非公開のリポジトリ weather-note-art-src に置く（2026-12-25 の決定）。
// このリポジトリに置くのは、アプリが使う書き出し済みの絵だけ。並びは前の design-src と同じ（event/・story/<満月>/）。
// 隣に取っておけばそのまま使える。別の所に置いたときは ART_SRC で教える：ART_SRC=/path/to/weather-note-art-src node scripts/…
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.env.ART_SRC ?? join(import.meta.dirname, "..", "..", "weather-note-art-src");

/** 元の画像の場所。リポジトリが無いときは、どうすればよいかを言って止まる。 */
export function artSrc(path = ""): string {
  if (!existsSync(join(ROOT, "event")) || !existsSync(join(ROOT, "story")))
    throw new Error(`元の画像がありません（${ROOT}）。weather-note-art-src を隣に clone するか、ART_SRC で場所を教えてください`);
  return join(ROOT, path);
}
