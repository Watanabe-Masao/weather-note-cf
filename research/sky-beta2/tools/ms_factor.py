"""MC の表と Hillaire（hset.ts）から、多重散乱の不足の倍率 k = MC の多重散乱 ÷ Hillaire の多重散乱 を出す（11/29、#537）。
python3 -I research/sky-beta2/tools/ms_factor.py <mcset.jsonl> <hset.json> [--table]"""
import json, math, sys
mc = [json.loads(l) for l in open(sys.argv[1]) if l.startswith("{")]
hil = json.load(open(sys.argv[2]))
WI = {680: 0, 550: 1, 440: 2}
R = math.pi / 180

def theta(sun, dz, al):
    c = math.sin(al * R) * math.sin(sun * R) + math.cos(al * R) * math.cos(sun * R) * math.cos(dz * R)
    return math.degrees(math.acos(max(-1, min(1, c))))

rows = []
for r in mc:
    key = f"{r['sun']:g}|{r['aod']:g}|{r['h']:g}"
    hk = next(k for k in hil if [float(x) for x in k.split("|")] == [r["sun"], r["aod"], r["h"]])
    for v, m in r["r"].items():
        dz, al = (0, 90) if v == "zen" else (int(v[1:v.index("a")]), int(v[v.index("a") + 1:]))
        h = hil[hk][v]
        i = WI[r["wl"]]
        msH = h["tot"][i] - h["ss"][i]
        msM = m["mW"] - m["single"]
        rows.append(dict(sun=r["sun"], aod=r["aod"], h=r["h"], wl=r["wl"], v=v, dz=dz, al=al, th=theta(r["sun"], dz, al),
                         mc=m["mW"], se=m["se"], mcs=m["single"], hil=h["tot"][i], hils=h["ss"][i], k=msM / msH if msH > 1e-9 else None))
json.dump(rows, open(sys.argv[2].replace(".json", "_k.json"), "w"))
if "--table" in sys.argv:
    for sun in (30, 15, 5, -1.9):
        print(f"\n太陽 {sun}°（550 nm、k）：視線 " + " ".join(f"{x['v']:>7}" for x in rows if x["sun"] == sun and x["aod"] == 0.05 and x["h"] == 0.8 and x["wl"] == 550))
        for aod, h in ((0.05, 0.8), (0.05, 2), (0.17, 0.8), (0.17, 2), (0.3, 0.8), (0.3, 2)):
            ks = [x for x in rows if x["sun"] == sun and x["aod"] == aod and x["h"] == h and x["wl"] == 550]
            print(f"  AOD {aod} H {h}: " + " ".join(f"{x['k']:7.2f}" if x["k"] else "      —" for x in ks))
    tot = [x for x in rows if x["mc"] > 0]
    import statistics
    rat = [x["hil"] / x["mc"] for x in tot if x["mc"] > 3 * x["se"]]
    print("\n今の Hillaire ÷ MC（全体）：中央値", round(statistics.median(rat), 3), "  10〜90%", [round(sorted(rat)[int(len(rat) * q)], 3) for q in (0.1, 0.9)])
    ss = [x["hils"] / x["mcs"] for x in tot if x["mcs"] > 0.05 * x["mc"] and x["mcs"] > 0.01]
    print("一回散乱 Hillaire ÷ MC：中央値", round(statistics.median(ss), 3), [round(sorted(ss)[int(len(ss) * q)], 3) for q in (0.05, 0.95)])
