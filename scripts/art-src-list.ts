// 元の画像の一覧（scripts/art-src-list.json）を書き直す：weather-note-art-src の main に入った絵の、場所・大きさ・SHA-256。
// 元の画像は非公開なので、CI からは見えない。「使っている絵には元がある」は、この一覧で確かめる（test/data/art-src.test.ts）。
//   node scripts/art-src-list.ts           元の画像を足す・差し替える・消すときに（weather-note-art-src のマージのあとで）
//   node scripts/art-src-list.ts --check   一覧が本物と合っているかだけを見る（違えば止まる）
// 手元に置いただけで main に入れていない絵があると、止まる（載せると、元が無いのに試験が通るため）。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { artSrc } from "./art-src.ts";

const FILE = join(import.meta.dirname, "art-src-list.json");
const git = (...a: string[]) => execFileSync("git", ["-C", artSrc(), "-c", "core.quotePath=false", ...a], { encoding: "utf8" });
const lines = (s: string) => s.split("\n").filter(Boolean);

git("fetch", "--quiet", "origin", "main");
const off = [...lines(git("diff", "--name-only", "FETCH_HEAD", "--", "event", "story")), ...lines(git("ls-files", "--others", "event", "story"))];
if (off.length)
  throw new Error(`weather-note-art-src の main と違う物がある（先にそちらへ入れてマージするか、手元を新しくする）：\n  ${off.slice(0, 10).join("\n  ")}`);

const files = lines(git("ls-files", "event", "story")).filter((f) => f.endsWith(".png")).sort();
const text = `{\n${files
  .map((f) => {
    const b = readFileSync(artSrc(f));
    return `  ${JSON.stringify(f)}: ${JSON.stringify({ bytes: b.length, sha256: createHash("sha256").update(b).digest("hex") })}`;
  })
  .join(",\n")}\n}\n`;
if (process.argv.includes("--check")) {
  if (readFileSync(FILE, "utf8") !== text) throw new Error("一覧が本物と違う。node scripts/art-src-list.ts で書き直す");
  console.log(`一覧は本物と同じ（${files.length} 枚）`);
} else {
  writeFileSync(FILE, text);
  console.log(`元の画像 ${files.length} 枚を一覧に書いた`);
}
