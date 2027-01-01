// 元の画像の一覧（scripts/art-src-list.json）を書き直す：weather-note-art-src の中の絵の、場所・大きさ・SHA-256。
// 元の画像は非公開なので、CI からは見えない。「使っている絵には元がある」は、この一覧で確かめる（test/data/art-src.test.ts）。
// 元の画像を足す・差し替える・消すときに走らせる：node scripts/art-src-list.ts
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { artSrc } from "./art-src.ts";

const walk = (dir: string): string[] =>
  readdirSync(artSrc(dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
const list = Object.fromEntries(
  ["event", "story"]
    .flatMap(walk)
    .filter((f) => f.endsWith(".png"))
    .sort()
    .map((f) => {
      const b = readFileSync(artSrc(f));
      return [f, { bytes: b.length, sha256: createHash("sha256").update(b).digest("hex") }];
    }),
);
writeFileSync(
  join(import.meta.dirname, "art-src-list.json"),
  `{\n${Object.entries(list).map(([f, v]) => `  ${JSON.stringify(f)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`,
);
console.log(`元の画像 ${Object.keys(list).length} 枚を一覧に書いた`);
