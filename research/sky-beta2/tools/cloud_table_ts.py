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
# 方向別の放射輝度（実験 (a)）も、同じフォルダの cloud-directional-disort.csv から webgl/cloud_dir_table.ts に
import os
src2 = os.path.join(os.path.dirname(src), "cloud-directional-disort.csv")
out2 = os.path.join(os.path.dirname(out), "cloud_dir_table.ts")
rows = list(csv.DictReader(open(src2)))
k = "diffuse_radiance_per_incident_horizontal_flux_sr_inv"
ax = [sorted({float(r[c]) for r in rows}) for c in ("tau", "solar_elevation_deg", "view_zenith_deg", "relative_azimuth_deg")]
V = {tuple(float(r[c]) for c in ("tau", "solar_elevation_deg", "view_zenith_deg", "relative_azimuth_deg")): float(r[k]) for r in rows}
with open(out2, "w") as f:
    f.write("// 自動生成（tools/cloud_table_ts.py、元は check/cloud-directional-disort.csv）。手で直さない。\n")
    f.write("// DISORT：上から直射が入ったとき雲の底を下へ出る散乱光（直射のデルタ成分を除く）÷ 上端の直射の水平面フラックス（sr⁻¹）。方位の差 0 が太陽側。\n")
    for name, a in zip(("DIR_TAU", "DIR_EL", "DIR_VZ", "DIR_DPHI"), ax):
        f.write(f"export const {name} = [{', '.join(f'{x:g}' for x in a)}];\n")
    f.write("/** [τ][太陽][天頂角][方位の差] を 1 列に */\nexport const DIR_L = [\n")
    for t in ax[0]:
        for e in ax[1]:
            for z in ax[2]:
                f.write("  " + ", ".join(f"{V[(t, e, z, d)]:.6g}" for d in ax[3]) + ",\n")
    f.write("];\n")
print(out2)
