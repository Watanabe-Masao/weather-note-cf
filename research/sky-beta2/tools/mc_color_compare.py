"""モンテカルロ（3 波長）と Hillaire（3 波長、aerosol.ts）の色の向きを比べる（11/29、#537）。
色の向き＝ 680 nm ÷ 440 nm の放射輝度の比（大きいほど赤寄り）。明るさ＝ 550 nm の比（Hillaire ÷ MC）。
python3 -I research/sky-beta2/tools/mc_color_compare.py <mc3.jsonl> <aerosol.json>"""
import json, sys
rows = [json.loads(l) for l in open(sys.argv[1]) if l.startswith("{")]
hil = json.load(open(sys.argv[2]))
CASE = {5.0085: "sun+5", -1.8999: "sunset-1.9", -6.8329: "dusk-6.8"}
COND = {"0.0063936 1.2": "標準", "0.17 1.2": "AOD 0.17・α 1.3・H 1.2", "0.3 0.5": "AOD 0.3・α 1.3・H 0.5", "0.3 3": "AOD 0.3・α 1.3・H 3"}
V = ["太陽側3", "横3", "反対側3", "天頂"]
mc = {}
for r in rows:
    mc.setdefault((r["sun"], r["cond"]), {})[r["wl"]] = r["r"]
print("| 事例 | 条件 | 赤÷青 MC（Hillaire）太陽側・横・反対側 3°・天頂 | 550 nm の明るさ Hillaire÷MC |\n|---|---|---|---|")
for (sun, cond), w in mc.items():
    h = hil[CASE[sun]][COND[cond]]
    rb = " · ".join(f"{w[680][v]['mW'] / w[440][v]['mW']:.2f}（{h[v]['r680'] / h[v]['r440']:.2f}）" for v in V)
    br = " · ".join(f"{h[v]['r550'] / w[550][v]['mW']:.2f}" for v in V)
    print(f"| {CASE[sun]} | {COND[cond]} | {rb} | {br} |")
