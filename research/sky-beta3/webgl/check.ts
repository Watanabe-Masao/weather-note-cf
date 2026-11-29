// β3 案 C の端末での確かめ（#565）。表（table_c.json）を読み、Linux の補間値（linux_c.json）と同じ点を、この端末で補間して比べる（③）。
import { decode, sample, toScreen, type TableC } from "./tablec";

type Pt = { id: string; kind: string; sunAlt: number; sunAz: number; az: number; alt: number; lum: number[]; rad550: number; ref550: number };
const $ = (s: string) => document.querySelector(s) as HTMLElement;
async function main() {
  const t0 = performance.now();
  const t = (await (await fetch("data/table_c.json")).json()) as TableC;
  const lin = (await (await fetch("data/linux_c.json")).json()) as { version: string; points: Pt[] };
  const t1 = performance.now();
  if (lin.version !== t.version) throw new Error(`表の版が違う：表 ${t.version}・Linux ${lin.version}`);
  const d = decode(t);
  const t2 = performance.now();
  const rows = lin.points.map((p) => {
    const s = sample(d, p.sunAlt, p.sunAz, p.az, p.alt);
    const y = (l: number[]) => 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
    return { p, s, d550: s.rad550 / p.rad550 - 1, dY: y(s.lum) / y(p.lum) - 1, scr: toScreen(s.lum, 1e-2) };
  });
  const t3 = performance.now();
  const worst = Math.max(...rows.map((r) => Math.max(Math.abs(r.d550), Math.abs(r.dY))));
  $("#status").textContent = `${worst < 1e-6 ? "合格" : "差あり"}：${rows.length} 点で、この端末の補間と Linux の補間の差は最大 ${worst.toExponential(1)}（相対）`;
  $("#info").textContent = `表の版 ${t.version}・読み込み ${(t1 - t0).toFixed(0)} ms・16 ビットを戻す ${(t2 - t1).toFixed(0)} ms・${rows.length} 点の補間 ${(t3 - t2).toFixed(1)} ms・${navigator.userAgent}`;
  $("#rows").innerHTML = rows
    .map((r) => `<tr><td>${r.p.id}</td><td>${(r.s.rad550 / 1.8504 * 1e6).toPrecision(4)}</td><td>${(r.p.ref550 / 1.8504 * 1e6).toPrecision(4)}</td><td>${(r.s.rad550 / r.p.ref550 - 1 >= 0 ? "+" : "") + ((r.s.rad550 / r.p.ref550 - 1) * 100).toFixed(2)}%</td><td>${r.d550.toExponential(1)}</td><td>${r.dY.toExponential(1)}</td><td><span class="sw" style="background:rgb(${r.scr.rgb.join(",")})"></span>${r.scr.rgb.join(",")}</td></tr>`)
    .join("");
  (window as unknown as { __c: unknown }).__c = { worst, n: rows.length };
}
main().catch((e) => ($("#status").textContent = `止まりました：${e instanceof Error ? e.message : e}`));
