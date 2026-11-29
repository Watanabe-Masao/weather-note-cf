"""多重散乱の補正の式を作るための MC の表（11/29、#537）。太陽 4・粒子の量 3 × 高さ 2・波長 3、視線 13。2 本ずつ並べて走らせる。
python3 -I research/sky-beta2/tools/mc_dataset.py <出力 jsonl> [光の数]"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

out = sys.argv[1]
N = sys.argv[2] if len(sys.argv) > 2 else "20000"
here = os.path.dirname(os.path.abspath(__file__))
VIEWS = os.environ.get("VIEWS") or (";".join(f"d{dz}a{al}:{dz}:{al}" for dz in (0, 45, 90, 180) for al in (3, 10, 30)) + ";zen:0:90")
SUNS = [float(x) for x in os.environ.get("SUNS", "30,15,5,-1.9").split(",")]
CONDS = [tuple(float(y) for y in x.split(":")) for x in os.environ.get("CONDS", "0.05:0.8,0.05:2,0.17:0.8,0.17:2,0.3:0.8,0.3:2").split(",")]
jobs = [(sun, aod, h, wl) for sun in SUNS for aod, h in CONDS for wl in (680, 550, 440)]
open(out, "w").close()

def run(j):
    sun, aod, h, wl = j
    env = dict(os.environ, WL=str(wl), VIEWS=VIEWS)
    r = subprocess.run([sys.executable, "-I", os.path.join(here, "mc_reference.py"), str(sun), str(aod), str(h), N], env=env, capture_output=True, text=True)
    line = r.stdout.strip().splitlines()[-1]
    with open(out, "a") as f:
        f.write(json.dumps({"sun": sun, "aod": aod, "h": h, "wl": wl, "r": json.loads(line)}, ensure_ascii=False) + "\n")

with ThreadPoolExecutor(os.cpu_count() or 2) as ex:
    list(ex.map(run, jobs))
with open(out, "a") as f:
    f.write("ALLDONE\n")
