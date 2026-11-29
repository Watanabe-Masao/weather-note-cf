// ③④：端末の側の実装（webgl/tablec.ts）で、ref_c.json の各点を補間し、画面の RGB まで出す（#565）。
// node で動かす：npx esbuild research/sky-beta3/tools/run_c.ts --bundle --platform=node --outfile=… && node … <table_c.json> <ref_c.json> <out.json>
import { readFileSync, writeFileSync } from "fs";
import { decode, sample, toScreen, type TableC } from "../webgl/tablec";

const [tablePath, refPath, outPath] = process.argv.slice(2);
const t = JSON.parse(readFileSync(tablePath, "utf8")) as TableC;
const ref = JSON.parse(readFileSync(refPath, "utf8")) as { version: string; points: { id: string; sunAlt: number; sunAz: number; az: number; alt: number }[] };
if (ref.version !== t.version) throw new Error(`表の版が違う：表 ${t.version}・参照 ${ref.version}`);
const d = decode(t);
// 固定の露出：比較ページの「固定」と同じ 1e-4（3 時刻で同じ）と、薄明も見える 1e-2 の 2 つ
const out = ref.points.map((p) => {
  const s = sample(d, p.sunAlt, p.sunAz, p.az, p.alt, "linear");
  const lg = sample(d, p.sunAlt, p.sunAz, p.az, p.alt, "log");
  return { id: p.id, lum: s.lum, rad550: s.rad550, lumLog: lg.lum, rad550Log: lg.rad550, screen1e4: toScreen(s.lum, 1e-4), screen1e2: toScreen(s.lum, 1e-2) };
});
writeFileSync(outPath, JSON.stringify({ version: t.version, points: out }, null, 1));
console.log(`${out.length} 点`);
