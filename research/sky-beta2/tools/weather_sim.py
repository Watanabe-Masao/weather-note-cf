"""晴れ・曇り・雨を同じ時刻で並べるシミュレーション（#537、11/27 渡辺さん「代表的な晴・曇り・雨を同じ時刻で何パターンか」）。
python3 research/sky-beta2/tools/weather_sim.py <cases.json> <比較ページの json（?dump=1）> <hillaire_spectral.ts> <出力 png> [出力 json]

晴天は Hillaire 15 波長の帯（線形 sRGB、cd/m²）。雲は **仮の簡略モデル**（一様に空を覆う 1 枚の層、高さ CLOUD_H km、既定 2）。光の収支は `cloud_model.py`（11/29 に作り直し。説明と確かめはそちら）：
- 雲を通り抜けた晴天の光：exp(−τ / sin(高さ)) × 晴天の光
- 雲が散らした光：直射（雲の高さから太陽へ大気を積分した透過。地上が日没しても、雲の高さから太陽が見えれば雲の底を照らす）と、
  空の光（地表の天空照度で代用）を、それぞれ「散乱で抜けた分」だけ数える。τ → 0 で晴天に戻る。明るさの分布は CIE の標準曇天空
明るさは輝度 Y（= 0.2126R + 0.7152G + 0.0722B、線形 sRGB）で書く（11/29 から。前の表は G）
- 雨は τ を大きくしただけ（雨粒・雨のかすみ・雲底の高さは入れていない）
露出は「晴天の基準」：その時刻の晴天の帯の 99 パーセンタイルで決め、同じ時刻の天気はすべて同じ露出で表示する。
比べのため、雨を「場面ごとの露出」で引き伸ばした 1 枚も足す（これが不自然になる例）。"""
import json, math, os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cloud_model as cm
from PIL import Image, ImageDraw, ImageFont

cases = json.load(open(sys.argv[1]))
web = json.load(open(sys.argv[2]))
ts = open(sys.argv[3]).read()
out_png = sys.argv[4]
out_json = sys.argv[5] if len(sys.argv) > 5 else None
groups = json.loads(re.search(r"SPECTRAL_GROUPS = (\[.*?\]);", ts, re.S).group(1))
cmf = np.array(json.loads(re.search(r"SPECTRAL_CMF: number\[\]\[\] = (\[.*?\]);", ts, re.S).group(1)))
D = float(re.search(r"SPECTRAL_STEP_NM = ([0-9.]+)", ts).group(1))
M = np.array([[3.2406, -1.5372, -0.4986], [-0.9689, 1.8758, 0.0415], [0.0557, -0.204, 1.057]])
# 15 波長（λ の小さい順）の定数
lam, ray, mie, oz, sol = [], [], [], [], []
for g in groups:
    for k in (2, 1, 0):
        lam.append(g["lambdas"][k]); ray.append(g["rayleighScattering"][k]); mie.append(g["mieExtinction"][k]); oz.append(g["ozoneAbsorption"][k]); sol.append(g["solarIrradiance"][k])
order = np.argsort(lam)
ray, mie, oz, sol = (np.array(x)[order] for x in (ray, mie, oz, sol))
TAU_V = ray * 8.0 + mie * 1.2 + oz * 15.0  # 鉛直の光学的厚さ（Rayleigh 尺度高 8 km、Mie 1.2 km、オゾンは高さ 10〜40 km の三角形の分布で面積 15 km）


def direct_horizontal(alt_deg):
    """晴天の直達の水平面照度（線形 sRGB、lx 相当）。Kasten–Young の大気路程。太陽が地平線の下なら 0。"""
    if alt_deg <= 0:
        return np.zeros(3)
    z = 90 - alt_deg
    m = 1 / (math.cos(math.radians(z)) + 0.50572 * (96.07995 - z) ** -1.6364)
    e = sol * np.exp(-TAU_V * m) * math.sin(math.radians(alt_deg))  # W/m²/nm
    xyz = 683 * D * e @ cmf
    return M @ xyz


# 雲の分光の透過（環境変数 CLOUD_SPECTRAL=1）：Lee・Hernández-Andrés（2005、Applied Optics 44, 5712）の測定では、曇天の透過は λ^−c に比例し、
# 薄い層雲で c ≈ 0.270、厚い層雲で c ≈ 0.611（太陽 5° 以上）。仕組みは、多重散乱で長くなった光路での水滴の弱い吸収（590 nm より長い側）。
# ここでは c を τ 3 で 0.27、τ 30 で 0.611、その間は log τ で線形（**仮**。論文の「薄い・厚い」の境の τ は確かめていない）。550 nm で 1 に正規化。
SPECTRAL = os.environ.get("CLOUD_SPECTRAL") == "1"
LAM = np.sort(np.array(lam))


CLOUD_H = float(os.environ.get("CLOUD_H", "2"))
# 太陽からこの雲までの経路にある、ほかの雲の光学的厚さ（実験 (b)、西の切れ間。0 で切れ間あり）
TAU_PATH = float(os.environ.get("TAU_PATH", "0"))
YW = np.array([0.2126, 0.7152, 0.0722])


def spec_to_rgb(e):
    return M @ (683 * D * e @ cmf)


def direct_at_cloud(alt_deg, hc):
    """雲の高さ hc での直射（線形 sRGB、水平面に投影、上からか下からかは符号でなく別に返す）と、太陽が見えるか。"""
    T = cm.path_transmittance(hc, alt_deg, ray, mie, oz)
    vis = bool(T.max() > 0)
    e = sol * T * abs(math.sin(math.radians(alt_deg)))
    return spec_to_rgb(e), vis, sol * T


def cloud_c(tau):
    if tau <= 3:
        return 0.27
    if tau >= 30:
        return 0.611
    return 0.27 + (0.611 - 0.27) * (math.log(tau) - math.log(3)) / (math.log(30) - math.log(3))


def tint(tau, base_spec):
    """雲の分光の透過を、基準の分光（雲の上に届く光の近似）に掛けたときの、線形 sRGB の各成分の倍率。"""
    f = (LAM / 550.0) ** -cloud_c(tau)
    a = M @ (base_spec @ cmf)
    b = M @ ((base_spec * f) @ cmf)
    return b / a


def cct(rgb):
    X, Y, Z = np.linalg.solve(M, rgb)
    x, y = X / (X + Y + Z), Y / (X + Y + Z)
    n = (x - 0.3320) / (0.1858 - y)
    return 449 * n**3 + 3525 * n**2 + 6823.3 * n + 5520.33  # McCamy


def srgb(x):
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 0), 1 / 2.4) - 0.055)


def show(L, e):
    return np.clip(np.round(255 * srgb(1 - np.exp(-np.maximum(L, 0) * e))), 0, 255).astype(np.uint8)


W, H = web["results"][0]["panoSize"]
AZ0, AZ1, AZS = cases["panorama"]["az"]
ALT0, ALT1, ALTS = cases["panorama"]["alt"]
alts = ALT0 + np.arange(H) * ALTS
G = 0.85
WEATHERS = [("晴れ", 0.0), ("薄曇り τ 3", 3.0), ("曇り τ 10", 10.0), ("厚い曇り τ 30", 30.0), ("雨（仮）τ 80", 80.0)]
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
f_t, f_l = ImageFont.truetype(FONT, 22), ImageFont.truetype(FONT, 15)
TITLES = {"sun+5": "太陽 +5°（16:34）", "sunset-1.9": "太陽 −1.9°（17:10）", "dusk-6.8": "太陽 −6.8°（17:35）"}

rows_per = len(WEATHERS) + 1
row_h = H + 21
img = Image.new("RGB", (W + 32, 16 + len(cases["cases"]) * (36 + rows_per * (row_h + 5) + 10) + 80), (24, 27, 34))
dr = ImageDraw.Draw(img)
y = 16
summary = {}
for c in cases["cases"]:
    r = next(x for x in web["results"] if x["id"] == c["id"])
    clear = np.array(r["hillaireSpectralPano"], dtype=np.float64).reshape(H, W, 3)
    ids = [v["id"] for v in c["views"]]
    zen = np.array(r["hillaireSpectral"][ids.index("zenith") * 3 : ids.index("zenith") * 3 + 3])
    # 天空の水平面照度：0〜60° は帯から、60〜90° は 60° の行の平均と天頂の間を線形に
    up = alts >= 0
    sa, ca = np.sin(np.radians(alts)), np.cos(np.radians(alts))
    dA, dZ = math.radians(ALTS), math.radians(AZS)
    E_sky = np.einsum("jic,j->c", clear[up], (sa * ca)[up]) * dA * dZ
    row60 = clear[-1].mean(axis=0)
    for a in np.arange(60.25, 90, 0.5):
        t = (a - 60) / 30
        E_sky += ((1 - t) * row60 + t * zen) * math.sin(math.radians(a)) * math.cos(math.radians(a)) * dA * 2 * math.pi
    E_dir = direct_horizontal(c["sunAlt"])  # 地上（参考に残す）
    E_dc, vis_c, sdir_c = direct_at_cloud(c["sunAlt"], CLOUD_H)
    from_top = c["sunAlt"] > 0
    E_dir_top = E_dc if from_top else np.zeros(3)
    E_dir_base = np.zeros(3) if from_top else E_dc
    e_ref = 1.0 / np.percentile(clear[up][..., 1], 99)  # 晴天の基準の露出（99 パーセンタイルの G が 1 − e⁻¹。表示だけ。数字は Y）
    dr.text((16, y), f"{TITLES.get(c['id'], c['id'])}　雲の高さ {CLOUD_H:g} km・露出は晴れの空で決め、5 枚共通", font=f_t, fill=(235, 238, 245))
    y += 36
    summary[c["id"]] = {"cloud_h_km": CLOUD_H, "E_sky_Y": float(YW @ E_sky), "E_direct_ground_Y": float(YW @ E_dir), "E_direct_cloud_Y": float(YW @ E_dc), "sun_visible_from_cloud": vis_c, "weathers": {}}
    rain_L = None
    for name, tau in WEATHERS:
        if tau == 0:
            L = clear.copy()
            Tt = 1.0
        else:
            Tt = cm.t_total(tau, G)
            tnt = None
            if SPECTRAL:
                # 散った光の色の基準：雲に届く直射（雲の高さからの透過）と天空（太陽の分光 × λ^−4）を、届いた量の比で混ぜた近似
                ssky = sol * (LAM / 550.0) ** -4
                top, base_, skyf = cm.scattered_parts(tau, c["sunAlt"], vis_c, G)
                wdir = (top + base_) * float(YW @ E_dc)
                wsky = skyf * float(YW @ E_sky)
                wd = wdir / max(wdir + wsky, 1e-12)
                sd = sdir_c / max(float(YW @ spec_to_rgb(sdir_c)), 1e-30) if vis_c else 0 * sol
                b = wd * sd + (1 - wd) * ssky / float(YW @ spec_to_rgb(ssky))
                tnt = tint(tau, b)
            L = cm.under_cloud(clear, alts, tau, E_dir_top, E_dir_base, E_sky, c["sunAlt"], vis_c, G, tnt, azs_deg=AZ0 + np.arange(W) * AZS, sun_az=c["sunAz"], tau_sun_path=TAU_PATH)
        mean_g = float((L[up] @ YW).mean())
        cz = None
        if tau > 0:
            zrow = L[-1].mean(axis=0)
            try:
                cz = float(cct(zrow))
            except Exception:
                cz = None
        jj = int(round((3 - ALT0) / ALTS))
        ii = int(round(((c["sunAz"] - AZ0) % 360) / AZS)) % W
        sv = np.maximum(L[jj, ii], 0)
        warm_sun3 = float((sv[0] - sv[2]) / sv.sum()) if sv.sum() > 0 else 0.0
        summary[c["id"]]["weathers"][name] = {"tau": tau, "T": Tt, "mean_Y_cd": mean_g, "cct_60deg_K": cz, "warm_sun_side_3deg": warm_sun3}
        img.paste(Image.fromarray(show(L, e_ref)[::-1]), (16, y))
        rel = mean_g / summary[c["id"]]["weathers"]["晴れ"]["mean_Y_cd"]
        extra = f"・高さ 60° の色温度 約 {cz:,.0f} K" if (cz and tau > 0) else ""
        dr.text((16, y + H + 2), f"{name}　空の平均の輝度 Y：晴れの {rel:.2f} 倍{extra}", font=f_l, fill=(170, 178, 192))
        y += row_h + 5
        rain_L = L
    e_rain = 1.0 / np.percentile(rain_L[up][..., 1], 99)
    img.paste(Image.fromarray(show(rain_L, e_rain)[::-1]), (16, y))
    dr.text((16, y + H + 2), "参考：雨（仮）を「場面ごとの露出」で引き伸ばすと（晴れと同じ明るさに見えてしまう例）", font=f_l, fill=(220, 150, 120))
    y += row_h + 15
for k, t in enumerate(["Hillaire 15 波長・表 128×128 の晴天に、仮の簡略な雲を重ねた。" + ("雲の分光の透過は Lee・Hernández-Andrés 2005 の λ^−c（仮の割り当て）。" if SPECTRAL else "雲そのものは色を持たない（色は雲に届く光の色）。"), f"雲は一様な 1 枚の層（高さ {CLOUD_H:g} km、雲に届く直射は雲の高さから計算）、散った光の分布は CIE 標準曇天空。τ は雲の光学的厚さ。", "雨は τ を大きくしただけ。左が北、方位 0〜360°、高さ −2〜60°。"]):
    dr.text((16, y + 20 * k), t, font=f_l, fill=(150, 158, 172))
img.save(out_png)
if out_json:
    json.dump(summary, open(out_json, "w"), ensure_ascii=False, indent=1)
for k, v in summary.items():
    print(k, {n: (round(w["mean_Y_cd"] / v["weathers"]["晴れ"]["mean_Y_cd"], 3), None if w["cct_60deg_K"] is None else round(w["cct_60deg_K"]), round(w["warm_sun_side_3deg"], 2)) for n, w in v["weathers"].items()})
