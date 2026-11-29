"""β3 案 C：太陽を基準にした晴天空の表（#565）。
この大気条件・観測者の高さでの晴天空の表。水平方向に一様な大気と地表を仮定するので、太陽との方位の差を 0〜180° に折り返す
（雲を重ねる側には元の方位を渡す）。値は Bruneton（kochi_ref、32 ビット）で、2 種類を持つ：
  rad550：550 nm の放射輝度（W/m²/sr/nm。薄明の数値の確かめ用）
  lum：色の表示用の線形 sRGB 3 成分（15 波長を等色関数で積分、cd/m²）
保存は float16。太陽の高さの層ごとに、その層の最大値で割ってから 16 ビットにする（倍率は float32 で別に持つ）。
読む側は、各層をそれぞれの倍率で物理量に戻してから、太陽の高さの方向に補間する（正規化した値のまま層をまたいで混ぜない）。

  python3 -I table_c.py cases <事例 JSON> <out cases.txt>          kochi_ref に渡す視線（格子と試験点）
  python3 -I table_c.py pack <事例 JSON> <lum の出力> <rad の出力> <out フォルダ>   表（table_c.json）と参照値（ref_c.json）
"""
import base64, hashlib, json, math, os, sys
import numpy as np

DPHI = np.arange(0, 180.01, 2.0)                       # 太陽との方位の差（0 が太陽側）
ALT = np.arange(-2, 90.01, 1.0)                         # 見上げる高さ
SUN = np.round(np.concatenate([np.arange(-8.1, -0.01, 0.3), [0.0], np.arange(1, 8.01, 1.0)]), 4)  # 太陽の高さ（薄明 0.3°）
SUN_AZ_GRID = 180.0                                     # 格子を作るときの太陽の方位（どこでもよい）


def test_points(case):
    """主表（3 時刻 × 5 視線）と中間点。どれも Bruneton を直接その視線・太陽で評価する（①）。"""
    pts = []
    for t in case["times"]:
        for v in case["testPoints"]["views"]:
            az = v["az"] if "az" in v else (t["sunAz"] + v["dAz"]) % 360
            pts.append({"id": f'{t["id"]}|{v["id"]}', "kind": "main", "sunAlt": t["sunAlt"], "sunAz": t["sunAz"], "az": az, "alt": v["alt"]})
        # 視線の格子の中間（方位の差 91°・高さ 3.5°、方位の差 45°・高さ 20.5°、方位の差 179°・高さ 3.5°）
        for nm, dphi, alt in (("mid-side", 91, 3.5), ("mid-45", 45, 20.5), ("mid-anti", 179, 3.5)):
            pts.append({"id": f'{t["id"]}|{nm}', "kind": "midView", "sunAlt": t["sunAlt"], "sunAz": t["sunAz"], "az": (t["sunAz"] + dphi) % 360, "alt": alt})
        # 境目の確かめ：真北の直前・直後、太陽を挟む左右の同じ角、天頂で方位を変える
        for nm, az, alt in (("north-", 359.9, 10), ("north+", 0.1, 10), ("left30", (t["sunAz"] - 30) % 360, 10), ("right30", (t["sunAz"] + 30) % 360, 10), ("zenA", 0, 90), ("zenB", 137, 90)):
            pts.append({"id": f'{t["id"]}|{nm}', "kind": "boundary", "sunAlt": t["sunAlt"], "sunAz": t["sunAz"], "az": az, "alt": alt})
    # 太陽の高さの格子の中間（それぞれの時刻に近い所）
    for s in (4.5, -1.95, -6.75):
        for nm, dphi, alt in (("sun3", 0, 3), ("side3", 90, 3), ("anti3", 180, 3), ("zenith", 0, 90)):
            pts.append({"id": f"sunmid{s}|{nm}", "kind": "midSun", "sunAlt": s, "sunAz": SUN_AZ_GRID, "az": (SUN_AZ_GRID + dphi) % 360, "alt": alt})
    return pts


def write_cases(case, out):
    h = case["site"]["observerHeightM"]
    with open(out, "w") as f:
        f.write(f"height {h}\npano 0 360 120 -2 58 60\n")
        for k, s in enumerate(SUN):
            f.write(f"case g{k:02d} {s} {SUN_AZ_GRID}\n")
            for a in ALT:
                for d in DPHI:
                    f.write(f"view v {(SUN_AZ_GRID + d) % 360:.4f} {a:.4f}\n")
        for k, p in enumerate(test_points(case)):
            f.write(f"case t{k:03d} {p['sunAlt']} {p['sunAz']}\nview p {p['az']:.4f} {p['alt']:.4f}\n")


def read_views(d, cid):
    return np.array([[float(x) for x in l.split()[1:4]] for l in open(os.path.join(d, f"{cid}.views.txt"))], dtype=np.float64)


def pack(case, lum_dir, rad_dir, out):
    os.makedirs(out, exist_ok=True)
    nS, nA, nD = len(SUN), len(ALT), len(DPHI)
    lum = np.stack([read_views(lum_dir, f"g{k:02d}") for k in range(nS)]).reshape(nS, nA, nD, 3)
    rad = np.stack([read_views(rad_dir, f"g{k:02d}")[:, 1] for k in range(nS)]).reshape(nS, nA, nD)
    # 層ごとの倍率（その層の最大値）。0 以下は 0 にそろえる（Bruneton の小さな負の丸めを除く）
    lum = np.maximum(lum, 0)
    rad = np.maximum(rad, 0)
    sl = lum.reshape(nS, -1).max(axis=1)
    sr = rad.reshape(nS, -1).max(axis=1)
    q_lum = (lum / sl[:, None, None, None]).astype(np.float16)
    q_rad = (rad / sr[:, None, None]).astype(np.float16)
    np.save(os.path.join(out, "_full_lum.npy"), lum)
    np.save(os.path.join(out, "_full_rad.npy"), rad)
    blob = q_lum.tobytes() + q_rad.tobytes()
    meta = {
        "_note": "β3 案 C の晴天空の表（#565、tools/table_c.py）。float16 を base64。並びは [太陽の高さ][高さ][方位の差]（lum はさらに 3 成分）。値 × その層の倍率 = 物理量",
        "version": hashlib.sha256(blob).hexdigest()[:12],
        "case": case["id"],
        "model": "Bruneton kochi_ref 32 ビット・標準の表",
        "atmosphere": {k: v["value"] for k, v in case["atmosphere"].items()},
        "observerHeightM": case["site"]["observerHeightM"],
        "axes": {"sunAlt": SUN.tolist(), "alt": ALT.tolist(), "dphi": DPHI.tolist()},
        "scaleLum": sl.tolist(), "scaleRad550": sr.tolist(),
        "units": {"lum": "cd/m²（線形 sRGB の 3 成分）", "rad550": "W/m²/sr/nm"},
        "lum": base64.b64encode(q_lum.tobytes()).decode(), "rad550": base64.b64encode(q_rad.tobytes()).decode(),
        "zeros": {"lum": int(((q_lum == 0) & (lum > 0)).sum()), "rad550": int(((q_rad == 0) & (rad > 0)).sum())},
    }
    json.dump(meta, open(os.path.join(out, "table_c.json"), "w"), ensure_ascii=False)
    pts = test_points(case)
    ref = []
    for k, p in enumerate(pts):
        L = read_views(lum_dir, f"t{k:03d}")[0]
        R = read_views(rad_dir, f"t{k:03d}")[0]
        ref.append({**p, "lum": [max(0.0, x) for x in L.tolist()], "rad550": max(0.0, float(R[1]))})
    json.dump({"case": case["id"], "version": meta["version"], "points": ref}, open(os.path.join(out, "ref_c.json"), "w"), ensure_ascii=False, indent=1)
    print("版", meta["version"], "大きさ", len(blob), "バイト（base64 前）", "0 になった点", meta["zeros"])


if __name__ == "__main__":
    case = json.load(open(sys.argv[2]))
    if sys.argv[1] == "cases":
        write_cases(case, sys.argv[3])
    elif sys.argv[1] == "pack":
        pack(case, sys.argv[3], sys.argv[4], sys.argv[5])
