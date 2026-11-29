"""多重散乱の倍率 k の式を、MC の表に合わせて作り、作るのに使わなかった条件で確かめる（11/29、#537）。
ln k = Σ c_i · x_i（x は太陽からの角 θ・視線の高さ・粒子の光学的厚さ τa(λ) から作る）。
採った形（11/29）：係数は 440・550・680 nm ごとに別（色の向きが合う）、項は 8 つ（下の feats3）。項の候補は、作る条件の中で
条件を 1 つずつ抜いて確かめる（leave-one-out）で比べ、確かめる条件は最後に 1 回だけ見た。全体で 1 組の係数（feats）は比べのために残す。
作る：AOD 0.05・0.3、H 0.8 km、太陽 30°・5°・−1.9°。確かめる：AOD 0.17 と H 2 km と太陽 15° を含む残り全部。
python3 -I research/sky-beta2/tools/ms_fit.py <hset_k.json>"""
import json, math, sys
import numpy as np

rows = [r for r in json.load(open(sys.argv[1])) if r["k"] and r["k"] > 0 and r["mc"] > 4 * r["se"]]
R = math.pi / 180
TR = {680: 0.0058023 * 8, 550: 0.0135578 * 8, 440: 0.0331 * 8}

def feats(r):
    ta = r["aod"] * (r["wl"] / 550) ** -1.3
    tr = TR[r["wl"]]
    th = r["th"]
    sa = math.sin(r["al"] * R)
    low = 1 - sa
    return [1, ta * math.exp(-th / 15), ta * math.exp(-th / 50), math.exp(-th / 15), low, ta * low, tr * low, ta * sa, tr * sa, ta]

NAMES = ["定数", "τa·e^(−θ/15)", "τa·e^(−θ/50)", "e^(−θ/15)", "1−sin h", "τa·(1−sin h)", "τr·(1−sin h)", "τa·sin h", "τr·sin h", "τa"]
train = [r for r in rows if r["aod"] in (0.05, 0.3) and r["h"] == 0.8 and r["sun"] in (30, 5, -1.9)]
test = [r for r in rows if r not in train]
X = np.array([feats(r) for r in train]); y = np.log([r["k"] for r in train])
# 明るさの大きい点ほど重く（多重散乱が全体に占める割合で重み）
w = np.array([max(0.05, (r["mc"] - r["mcs"]) / r["mc"]) for r in train])
c, *_ = np.linalg.lstsq(X * w[:, None], y * w, rcond=None)

def corrected(r):
    k = math.exp(float(np.dot(c, feats(r))))
    return r["hils"] + k * (r["hil"] - r["hils"])

def report(name, rs):
    e0 = np.array([r["hil"] / r["mc"] for r in rs]); e1 = np.array([corrected(r) / r["mc"] for r in rs])
    q = lambda e: f"中央値 {np.median(e):.3f}・5〜95% {np.percentile(e, 5):.2f}〜{np.percentile(e, 95):.2f}・±10% 以内 {np.mean(abs(e - 1) <= 0.1) * 100:.0f}%"
    print(f"{name}（{len(rs)} 点）\n  直す前 {q(e0)}\n  直した後 {q(e1)}")
    return e1

print("係数：" + "・".join(f"{n} {v:+.3f}" for n, v in zip(NAMES, c)))
report("作るのに使った条件", train)
e = report("確かめる条件（使っていない）", test)
# 色の向き（赤÷青）も確かめる
def rb(rs, f):
    out = []
    for r in rs:
        if r["wl"] != 680: continue
        b = next((x for x in rs if x["wl"] == 440 and x["sun"] == r["sun"] and x["aod"] == r["aod"] and x["h"] == r["h"] and x["v"] == r["v"]), None)
        if b: out.append((f(r) / f(b)) / (r["mc"] / b["mc"]))
    return np.array(out)
for name, f in (("直す前", lambda r: r["hil"]), ("直した後", corrected)):
    a = rb(test, f)
    print(f"赤÷青（確かめる条件）{name}：Hillaire÷MC 中央値 {np.median(a):.3f}・5〜95% {np.percentile(a, 5):.2f}〜{np.percentile(a, 95):.2f}")
# 採った形：波長ごとの係数
def feats3(r):
    ta = r["aod"] * (r["wl"] / 550) ** -1.3
    th = r["th"]; sa = math.sin(r["al"] * R); low = 1 - sa
    return [1, ta * math.exp(-th / 15), ta * math.exp(-th / 50), math.exp(-th / 15), low, ta * low, ta * sa, ta]
C3 = {}
for wl in (680, 550, 440):
    rs = [r for r in train if r["wl"] == wl]
    X3 = np.array([feats3(r) for r in rs]); y3 = np.log([r["k"] for r in rs]); w3 = np.array([max(0.05, (r["mc"] - r["mcs"]) / r["mc"]) for r in rs])
    C3[wl] = np.linalg.lstsq(X3 * w3[:, None], y3 * w3, rcond=None)[0]
cor3 = lambda r: r["hils"] + math.exp(float(np.dot(C3[r["wl"]], feats3(r)))) * (r["hil"] - r["hils"])
e3 = np.array([cor3(r) / r["mc"] for r in test])
print(f"波長ごとの係数（採った形）：確かめる条件の明るさ 中央値 {np.median(e3):.3f}・5〜95% {np.percentile(e3, 5):.2f}〜{np.percentile(e3, 95):.2f}・±10% 以内 {np.mean(abs(e3 - 1) <= 0.1) * 100:.0f}%")
a3 = rb(test, cor3)
print(f"赤÷青（確かめる条件）波長ごとの係数：Hillaire÷MC 中央値 {np.median(a3):.3f}・5〜95% {np.percentile(a3, 5):.2f}〜{np.percentile(a3, 95):.2f}")
json.dump({wl: c.tolist() for wl, c in C3.items()}, open(sys.argv[1].replace("_k.json", "_fit3.json"), "w"))
json.dump({"names": NAMES, "coef": c.tolist(), "tr": TR, "alpha": 1.3}, open(sys.argv[1].replace("_k.json", "_fit.json"), "w"), ensure_ascii=False)
worst = sorted(test, key=lambda r: abs(corrected(r) / r["mc"] - 1))[-6:]
print("確かめる条件で外れの大きい点：")
for r in worst: print(f"  太陽 {r['sun']}・AOD {r['aod']}・H {r['h']}・{r['wl']} nm・{r['v']}（θ {r['th']:.0f}°）：直した後 {corrected(r) / r['mc']:.2f}、直す前 {r['hil'] / r['mc']:.2f}")
