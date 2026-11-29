"""check/cloud-transmission-disort.csv（DISORT、HG g 0.85、黒い地面）を webgl/cloud_table.ts に書き出す（11/29、#537）。
python3 -I research/sky-beta2/tools/cloud_table_ts.py research/sky-beta2/check/cloud-transmission-disort.csv research/sky-beta2/webgl/cloud_table.ts"""
import csv, sys
src, out = sys.argv[1:3]
rows = list(csv.DictReader(l for l in open(src) if not l.startswith("#")))
taus = sorted({float(r["tau"]) for r in rows})
els = sorted({float(r["solar_elevation_deg"]) for r in rows})
T = {(float(r["tau"]), float(r["solar_elevation_deg"])): float(r["total_transmittance"]) for r in rows}
assert len(T) == len(taus) * len(els)
with open(out, "w") as f:
    f.write("// 自動生成（tools/cloud_table_ts.py、元は check/cloud-transmission-disort.csv）。手で直さない。\n")
    f.write("// DISORT（libRadtran C-DISORT、84 ストリーム）：一様な雲の層、HG g 0.85、単散乱アルベド 1、黒い地面。直射を太陽の高さで入れたときの全透過率。\n")
    f.write(f"export const CLOUD_TAU = [{', '.join(f'{t:.7g}' for t in taus)}];\n")
    f.write(f"export const CLOUD_EL = [{', '.join(f'{e:g}' for e in els)}];\n")
    f.write("/** [τ の番号][高さの番号] */\nexport const CLOUD_T: number[][] = [\n")
    for t in taus:
        f.write("  [" + ", ".join(f"{T[(t, e)]:.6g}" for e in els) + "],\n")
    f.write("];\n")
print(len(taus), len(els))
