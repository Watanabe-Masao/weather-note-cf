"""多重散乱の倍率 k の式（薄明の項つき、11/29 採用、#537）。昼〜日没直後の表（hset_k.json）と薄明の表（hdusk_k.json）から、波長ごとに係数を作る。
ln k = c0 + c1·τa·e^(−θ/15) + c2·τa·e^(−θ/50) + c3·e^(−θ/15) + c4·(1−sin h) + c5·τa·(1−sin h) + c6·τa·sin h + c7·τa
       + c8·t + c9·t·(1−sin h) + c10·t·τa + c11·t²（t = max(0, −太陽の高さ) / 6.8）
作る：昼〜日没直後は AOD 0.05・0.3、H 0.8 km、太陽 30・5・−1.9°。薄明（−4・−6.8°）は AOD 0.05・0.3。確かめる：残り全部（AOD 0.17・H 2 km・太陽 15°・薄明の標準と 0.17）。
python3 -I research/sky-beta2/tools/ms_fit_tw.py <hset_k.json> <hdusk_k.json> <出力の係数 json>"""
import json, math, sys
import numpy as np

day = [r for r in json.load(open(sys.argv[1])) if r["k"] and r["k"] > 0 and r["mc"] > 4 * r["se"]]
dusk = [r for r in json.load(open(sys.argv[2])) if r["k"] and r["k"] > 0 and r["mc"] > 4 * r["se"]]
R = math.pi / 180

def f(r):
    ta = r["aod"] * (r["wl"] / 550) ** -1.3
    th = r["th"]; sa = math.sin(r["al"] * R); low = 1 - sa
    t = max(0.0, -r["sun"]) / 6.8
    return [1, ta * math.exp(-th / 15), ta * math.exp(-th / 50), math.exp(-th / 15), low, ta * low, ta * sa, ta, t, t * low, t * ta, t * t]

train = [r for r in day if r["aod"] in (0.05, 0.3) and r["h"] == 0.8 and r["sun"] in (30, 5, -1.9)] + [r for r in dusk if r["aod"] in (0.05, 0.3)]
test = [r for r in day + dusk if r not in train]
C = {}
for wl in (680, 550, 440):
    rs = [r for r in train if r["wl"] == wl]
    X = np.array([f(r) for r in rs]); y = np.log([r["k"] for r in rs]); w = np.array([max(0.05, (r["mc"] - r["mcs"]) / r["mc"]) for r in rs])
    C[wl] = np.linalg.lstsq(X * w[:, None], y * w, rcond=None)[0]
cor = lambda r: r["hils"] + math.exp(float(np.dot(C[r["wl"]], f(r)))) * (r["hil"] - r["hils"])
for name, rs in (("昼と日没直後", [r for r in test if r["sun"] >= -1.9]), ("薄明 −4°", [r for r in test if r["sun"] == -4]), ("薄明 −6.8°", [r for r in test if r["sun"] == -6.8])):
    e0 = np.array([r["hil"] / r["mc"] for r in rs]); e1 = np.array([cor(r) / r["mc"] for r in rs])
    q = lambda e: f"中央値 {np.median(e):.3f}・5〜95% {np.percentile(e, 5):.2f}〜{np.percentile(e, 95):.2f}・±10% 以内 {np.mean(abs(e - 1) <= 0.1) * 100:.0f}%"
    print(f"確かめる条件・{name}（{len(rs)} 点）\n  直す前 {q(e0)}\n  直した後 {q(e1)}")
json.dump({wl: [round(x, 5) for x in c] for wl, c in C.items()}, open(sys.argv[3], "w"))
