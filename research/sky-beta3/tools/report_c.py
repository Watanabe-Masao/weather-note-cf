"""β3 案 C の 4 段階の表を作る（#565）。
python3 -I report_c.py <table_c.json> <ref_c.json> <device.json（run_c.ts の出力）> <out.md> [<_full_lum.npy> <_full_rad.npy>]
- 格子点：① 保存前（_full_*.npy）↔ ② 読み戻した値（table_c.json の float16 × 倍率）
- 中間点（試験点）：① その視線・太陽で Bruneton を直接評価した値 ↔ Linux で表を補間した値（同じ手順の Python 版）
- 同じ点：Linux の補間 ↔ ③ 端末の側の実装（tablec.ts）
- 同じ視線：③ → ④ 固定の露出のあとの RGB
"""
import base64, json, math, os, sys
import numpy as np

F0 = 1.8504  # 550 nm の太陽の放射照度（W/m²/nm、kochi_ref の表と同じ）
YW = np.array([0.2126, 0.7152, 0.0722])


def load(tpath):
    t = json.load(open(tpath))
    S, A, D = (np.array(t["axes"][k]) for k in ("sunAlt", "alt", "dphi"))
    lum = np.frombuffer(base64.b64decode(t["lum"]), dtype=np.float16).astype(np.float64).reshape(len(S), len(A), len(D), 3) * np.array(t["scaleLum"])[:, None, None, None]
    rad = np.frombuffer(base64.b64decode(t["rad550"]), dtype=np.float16).astype(np.float64).reshape(len(S), len(A), len(D)) * np.array(t["scaleRad550"])[:, None, None]
    return t, S, A, D, lum, rad


def bracket(g, x):
    x = min(max(x, g[0]), g[-1])
    i = min(int(np.searchsorted(g, x, side="right")) - 1, len(g) - 2)
    return i, (x - g[i]) / (g[i + 1] - g[i])


def interp(S, A, D, lum, rad, sun_alt, sun_az, az, alt, mode="linear"):
    """tablec.ts の sample と同じ手順（各層で双線形 → 物理量 → 太陽の高さの方向に）。"""
    dphi = abs(((az - sun_az + 180) % 360) - 180)
    k, w = bracket(S, sun_alt)
    ai, ab = bracket(A, alt)
    di, db = bracket(D, dphi)
    def layer(arr, kk):
        return (arr[kk, ai, di] * (1 - ab) * (1 - db) + arr[kk, ai + 1, di] * ab * (1 - db) + arr[kk, ai, di + 1] * (1 - ab) * db + arr[kk, ai + 1, di + 1] * ab * db)
    def mix(a, b):
        a, b = np.asarray(a, float), np.asarray(b, float)
        if mode == "log" and np.all(a > 0) and np.all(b > 0):
            return np.exp(np.log(a) * (1 - w) + np.log(b) * w)
        return a * (1 - w) + b * w
    return mix(layer(lum, k), layer(lum, k + 1)), float(mix(layer(rad, k), layer(rad, k + 1)))


def rel(a, b):
    return (a / b - 1) if b > 0 else float("nan")


def main():
    tpath, rpath, dpath, out = sys.argv[1:5]
    t, S, A, D, lum2, rad2 = load(tpath)
    ref = json.load(open(rpath))
    dev = {p["id"]: p for p in json.load(open(dpath))["points"]}
    lines = [f"表の版 `{t['version']}`（{t['case']}、{t['model']}）。軸：太陽の高さ {len(S)} 層（薄明 0.3°・昼 1°）× 高さ {len(A)}（1°）× 方位の差 {len(D)}（2°）。",
             f"大きさ：float16 で {len(S) * len(A) * len(D) * 4 * 2 / 1e6:.2f} MB（lum 3 成分 + rad550）、JSON（base64）で {os.path.getsize(tpath) / 1e6:.2f} MB。0 になった点：{t['zeros']}。", ""]
    # 格子点 ①↔②
    if len(sys.argv) > 6:
        lum1 = np.load(sys.argv[5])
        rad1 = np.load(sys.argv[6])
        y1 = lum1 @ YW
        y2 = lum2 @ YW
        lines += ["### 格子点：① 保存前 ↔ ② 読み戻した値（float16 と層ごとの正規化）", "", "| 太陽の高さ | 550 nm の相対差 中央値・最大 | 輝度 Y の相対差 中央値・最大 | 層の中の最小 ÷ 最大（550 nm） |", "|---|---|---|---|"]
        for s in (5.0, 0.0, -1.8, -2.1, -6.6, -6.9, -8.1):
            k = int(np.argmin(abs(S - s)))
            r = np.abs(rad2[k] / rad1[k] - 1)[rad1[k] > 0]
            y = np.abs(y2[k] / y1[k] - 1)[y1[k] > 0]
            lines.append(f"| {S[k]:+.1f}° | {np.median(r):.2e}・{r.max():.2e} | {np.median(y):.2e}・{y.max():.2e} | {rad1[k][rad1[k] > 0].min() / rad1[k].max():.1e} |")
        allr = np.abs(rad2 / rad1 - 1)[rad1 > 0]
        ally = np.abs(y2 / y1 - 1)[y1 > 0]
        lines += ["", f"全格子点：550 nm 最大 {allr.max():.2e}、輝度 Y 最大 {ally.max():.2e}。", ""]
    # 試験点
    pts = ref["points"]
    def row(p, mode="linear"):
        L, R = interp(S, A, D, lum2, rad2, p["sunAlt"], p["sunAz"], p["az"], p["alt"], mode)
        dv = dev[p["id"]]
        return L, R, dv
    lines += ["### 主表：3 時刻 × 5 視線（550 nm は L/F₀、10⁻⁶ sr⁻¹。輝度は cd/m²）", "",
              "| 点 | ① 直接評価 550 | Linux の補間 550（① との差） | ③ 端末 550（Linux との差） | ① 輝度 Y | Linux の補間 Y（差） | ③ 端末 Y（差） | ④ RGB（露出 1e-4 ／ 1e-2） |", "|---|---|---|---|---|---|---|---|"]
    stats = {"main": [], "midView": [], "midSun": []}
    for p in pts:
        L, R, dv = row(p)
        y1, yL, y3 = float(np.dot(p["lum"], YW)), float(np.dot(L, YW)), float(np.dot(dv["lum"], YW))
        if p["kind"] in stats:
            stats[p["kind"]].append((p["id"], rel(R, p["rad550"]), rel(yL, y1), rel(dv["rad550"], R), rel(y3, yL), p))
        if p["kind"] != "main":
            continue
        sc = lambda s: f"{tuple(s['rgb'])}{' 白飛び' if s['clipped'] else ''}{' 黒' if s['crushed'] else ''}"
        lines.append(f"| {p['id']} | {p['rad550'] / F0 * 1e6:.4g} | {R / F0 * 1e6:.4g}（{rel(R, p['rad550']):+.2%}） | {dv['rad550'] / F0 * 1e6:.4g}（{rel(dv['rad550'], R):+.1e}） | {y1:.4g} | {yL:.4g}（{rel(yL, y1):+.2%}） | {y3:.4g}（{rel(y3, yL):+.1e}） | {sc(dv['screen1e4'])} ／ {sc(dv['screen1e2'])} |")
    for kind, title in (("midView", "視線の格子の中間"), ("midSun", "太陽の高さの格子の中間")):
        lines += ["", f"### {title}：① 直接評価 ↔ Linux の補間（線形 ／ 対数）、Linux ↔ ③", "", "| 点 | 550 nm 線形（対数） | 輝度 Y 線形（対数） | ③ と Linux の差（550・Y） |", "|---|---|---|---|"]
        for pid, er, ey, e3r, e3y, p in stats[kind]:
            Ll, Rl = interp(S, A, D, lum2, rad2, p["sunAlt"], p["sunAz"], p["az"], p["alt"], "log")
            lines.append(f"| {pid} | {er:+.2%}（{rel(Rl, p['rad550']):+.2%}） | {ey:+.2%}（{rel(float(np.dot(Ll, YW)), float(np.dot(p['lum'], YW))):+.2%}） | {e3r:+.1e}・{e3y:+.1e} |")
    # 境目
    lines += ["", "### 境目の確かめ（③ 端末の実装。かっこは ① 直接評価の同じ比）", "", "| 時刻 | 真北の直前 ÷ 直後（550） | 太陽の左 30° ÷ 右 30°（550） | 天頂 方位 0° ÷ 137°（550） |", "|---|---|---|---|"]
    byid = {p["id"]: p for p in pts}
    for tid in sorted({p["id"].split("|")[0] for p in pts if p["kind"] == "boundary"}):
        g = lambda n: dev[f"{tid}|{n}"]["rad550"]
        r1 = lambda n: byid[f"{tid}|{n}"]["rad550"]
        lines.append(f"| {tid} | {g('north-') / g('north+'):.5f}（{r1('north-') / r1('north+'):.5f}） | {g('left30') / g('right30'):.5f}（{r1('left30') / r1('right30'):.5f}） | {g('zenA') / g('zenB'):.5f}（{r1('zenA') / r1('zenB'):.5f}） |")
    # 端末で確かめる用：Linux の補間値（同じ手順）を点ごとに
    lin = []
    for p in pts:
        L, R = interp(S, A, D, lum2, rad2, p["sunAlt"], p["sunAz"], p["az"], p["alt"])
        lin.append({"id": p["id"], "kind": p["kind"], "sunAlt": p["sunAlt"], "sunAz": p["sunAz"], "az": p["az"], "alt": p["alt"], "lum": [float(x) for x in L], "rad550": R, "ref550": p["rad550"]})
    json.dump({"version": t["version"], "points": lin}, open(os.path.join(os.path.dirname(out), "linux_c.json"), "w"), ensure_ascii=False)
    open(out, "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


main()
