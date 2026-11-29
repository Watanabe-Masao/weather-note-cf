"""露出の決め方の比較（11/29 #537）と、太陽からの角距離（3D）の輪の重ね描き。
python3 -I research/sky-beta2/check/exposure.py <data（比較ページの data/）> <out>
- 帯は Bruneton の輝度（15 波長、cd/m²、線形 sRGB、方位 0〜360°・高度 −2〜60°・0.5° 刻み）。比較ページと同じもの。
- 露出 E（表示は 1 − exp(−E·L) → sRGB）の決め方：
  F  固定（3 事例で同じ 1e-4）
  P  場面ごと：帯（地平より上）の G の 99 パーセンタイルを 0.9 に（今の比較ページ。画素を同じ重みで数える）
  Pw 場面ごと：同じだが、画素を cos(高度)（その画素が受け持つ空の広さ）で重みを付けて数える
  K  場面ごと：cos 重みの対数平均の輝度を中間の明るさ（0.18）に（写真の自動露出に近い）
  A  一部だけ慣れる：E = F^(1−k)·Pw^k（k = 0.75）。日中と薄明の差を縮めるが、薄明はまだ暗く見える
- 輪：太陽から 20°・40°・60°・90° の角（3D の角、球面の余弦定理）。帯の上では高い所ほど横に広がった形になる。
"""
import base64, json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

data, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
cases = json.load(open(os.path.join(data, "cases.json")))
az0, az1, azs = cases["panorama"]["az"]
al0, al1, als = cases["panorama"]["alt"]
W = round((az1 - az0) / azs)
H = round((al1 - al0) / als) + 1
alts = al0 + np.arange(H) * als
azs_ = az0 + np.arange(W) * azs
E_FIXED = 1e-4
K_ADAPT = 0.75
RAD = math.pi / 180


def pano(cid):
    b = base64.b64decode(open(os.path.join(data, f"{cid}.pano.f16.txt")).read())
    return np.frombuffer(b, dtype="<f2").astype(np.float64).reshape(H, W, 3)


def wpercentile(v, w, q):
    o = np.argsort(v)
    cw = np.cumsum(w[o])
    return v[o][np.searchsorted(cw, q * cw[-1])]


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def angle3d(az, alt, saz, salt):
    c = np.sin(alt * RAD) * math.sin(salt * RAD) + np.cos(alt * RAD) * math.cos(salt * RAD) * np.cos((az - saz) * RAD)
    return np.degrees(np.arccos(np.clip(c, -1, 1)))


font = ImageFont.truetype("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 14)
rows, report = [], {}
for c in cases["cases"]:
    L = pano(c["id"])
    up = alts >= 0
    G = L[up, :, 1].ravel()
    wgt = np.repeat(np.cos(alts[up] * RAD), W)
    p99 = np.sort(G)[int(len(G) * 0.99)]
    p99w = wpercentile(G, wgt, 0.99)
    logavg = math.exp(np.sum(wgt * np.log(np.maximum(G, 1e-9))) / np.sum(wgt))
    E = {"F": E_FIXED, "P": 2.3 / p99, "Pw": 2.3 / p99w, "K": -math.log(1 - 0.18) / logavg}
    E["A"] = E_FIXED ** (1 - K_ADAPT) * E["Pw"] ** K_ADAPT
    AZ, AL = np.meshgrid(azs_, alts)
    ang = angle3d(AZ, AL, c["sunAz"], c["sunAlt"])
    # 天頂と地平（太陽の反対側）の明るさ（表示の値 0〜255、G）を、決め方ごとに
    zen = L[-1, :, 1].mean()
    anti = L[np.argmin(abs(alts - 10)), int(((c["sunAz"] + 180) % 360) / azs), 1]
    sunside = L[np.argmin(abs(alts - 3)), int((c["sunAz"] % 360) / azs), 1]
    report[c["id"]] = {
        "sunAlt": round(c["sunAlt"], 2),
        "p99_G": float(p99), "p99w_G": float(p99w), "logavg_w_G": logavg,
        "E": {k: float(v) for k, v in E.items()},
        "shown_G_0_255": {k: {"太陽側3°": round(float(srgb(1 - math.exp(-v * sunside)) * 255)), "反対側10°": round(float(srgb(1 - math.exp(-v * anti)) * 255)), "天頂近く60°": round(float(srgb(1 - math.exp(-v * zen)) * 255))} for k, v in E.items()},
    }
    for k in ["F", "P", "Pw", "K", "A"]:
        img = (srgb(1 - np.exp(-E[k] * L))[::-1] * 255).astype(np.uint8)  # 上が高い
        im = Image.fromarray(img, "RGB")
        d = ImageDraw.Draw(im)
        # 3D の角の輪（20/40/60/90°）：角がその値になる画素の境目
        a = ang[::-1]
        for deg in (20, 40, 60, 90):
            m = (a[:-1, :] < deg) != (a[1:, :] < deg)
            m2 = (a[:, :-1] < deg) != (a[:, 1:] < deg)
            ys, xs = np.nonzero(m)
            for y, x in zip(ys[::2], xs[::2]):
                im.putpixel((int(x), int(y)), (255, 255, 255) if deg % 40 == 0 else (255, 220, 120))
            ys, xs = np.nonzero(m2)
            for y, x in zip(ys[::2], xs[::2]):
                im.putpixel((int(x), int(y)), (255, 255, 255) if deg % 40 == 0 else (255, 220, 120))
        sx = int((c["sunAz"] % 360) / azs)
        sy = int((al1 - max(c["sunAlt"], al0)) / als)
        d.ellipse([sx - 3, sy - 3, sx + 3, sy + 3], outline=(255, 80, 80))
        rows.append((c["id"], k, im))

# 1 枚に並べる：行＝決め方、列＝事例
names = {"F": "F 固定", "P": "P 場面ごと（画素の重み同じ）", "Pw": "Pw 場面ごと（空の広さで重み）", "K": "K 対数平均を中間に", "A": f"A 一部だけ慣れる（k={K_ADAPT}）"}
ids = [c["id"] for c in cases["cases"]]
pad, lab = 8, 22
cw, ch = W, H
sheet = Image.new("RGB", (len(ids) * (cw + pad) + pad, len(names) * (ch + lab + pad) + lab + pad), (16, 20, 32))
d = ImageDraw.Draw(sheet)
for j, cid in enumerate(ids):
    d.text((pad + j * (cw + pad), 4), f"{cid}（太陽 {report[cid]['sunAlt']}°）", fill=(220, 220, 220), font=font)
for i, k in enumerate(names):
    y = lab + pad + i * (ch + lab + pad)
    d.text((pad, y), names[k], fill=(220, 220, 220), font=font)
    for j, cid in enumerate(ids):
        im = next(r[2] for r in rows if r[0] == cid and r[1] == k)
        sheet.paste(im, (pad + j * (cw + pad), y + lab))
sheet.save(os.path.join(out, "exposure-compare.png"))
json.dump(report, open(os.path.join(out, "exposure.json"), "w"), ensure_ascii=False, indent=1)
print(json.dumps(report, ensure_ascii=False, indent=1))
