"""雲の光の収支（11/29、外部レビューの指摘で作り直し、#537）。一様な 1 枚の雲の層（光学的厚さ τ、雲の高さ hc、非対称 g）。
weather_sim.py が使う。`python3 -I research/sky-beta2/tools/cloud_model.py` で、下の確かめ（テスト）を走らせる。

前の式の誤り（レビュー、確かめた）：
  1. 日没後に直射の透過が 0 になると、雲の散乱の項 T − e^(−τ/μ0) が T のまま残り、雲を透過した空の光（through）と二重に数えた（τ → 0 で晴天の約 2 倍）。
  2. 雲に届く直射を、地上の水平面の直射で代えた（地上が日没すると、高い雲への直射も消える）。
直した形：
  - 雲の下の空 = 雲をそのまま抜けた晴天の光（e^(−τ/sin a)） + 雲が散らした光。散らした光は、届いた光ごとに「散乱で抜けた分」だけを数える：
      直射：T(τ) − e^(−τ/μ0)（μ0 > 0、雲の上から）。μ0 ≤ 0 でも、雲の高さから太陽が見えれば（地球の影の外）、雲の底を下から照らし、反射 1 − T(τ) が下へ散る。
      空の光：T(τ) − e^(−1.66 τ)（拡散光がそのまま抜ける割合を、拡散の係数 1.66 で近似）。
    どれも τ → 0 で 0 になり、晴天に戻る。
  - 雲に届く直射は、雲の高さ hc から太陽の方向へ、大気（Rayleigh・Mie・オゾン）を積分した透過率で計算する（球の地球。地形・屈折・ほかの雲は入れない）。
  - 全透過率：直射は入射角による δ-Eddington の T(τ, μ0)（11/29、libRadtran の DISORT との照合で、入射角で大きく変わると分かったため）、
    空の光は拡散入射の T(τ) = 1 / (1 + 0.75 (1 − g) τ)。散った光の向きの分布は CIE の標準曇天空（前と同じ）。
"""
import math
import os
import numpy as np

R0, RT = 6360.0, 6420.0


def dip_deg(h_km):
    """高さ h から見た、見かけの地平線の伏角（°）。屈折は入れない。"""
    return math.degrees(math.acos(R0 / (R0 + h_km)))


def path_transmittance(h_km, alt_deg, ray, mie, oz, mie_h=1.2, n=600):
    """高さ h の点から、高さ alt の方向（太陽）へ大気の上端までの透過率（波長ごとの配列）。途中で地球に当たれば 0。"""
    o = np.array([0.0, 0.0, R0 + h_km])
    d = np.array([math.cos(math.radians(alt_deg)), 0.0, math.sin(math.radians(alt_deg))])
    b = o @ d
    c = o @ o - R0 * R0
    disc = b * b - c
    if disc > 0 and -b - math.sqrt(disc) > 0:
        return np.zeros_like(ray)
    tmax = -b + math.sqrt(b * b - (o @ o - RT * RT))
    e = tmax * (np.arange(n + 1) / n) ** 2
    t = (e[1:] + e[:-1]) / 2
    dt = np.diff(e)
    hh = np.linalg.norm(o[None, :] + t[:, None] * d[None, :], axis=1) - R0
    dz = np.clip(np.where(hh < 25, hh / 15 - 2 / 3, -hh / 15 + 8 / 3), 0, 1)
    depth = np.outer(np.exp(-hh / 8.0) * dt, ray).sum(0) + np.outer(np.exp(-hh / mie_h) * dt, mie).sum(0) + np.outer(dz * dt, oz).sum(0)
    return np.exp(-depth)


def t_total(tau, g=0.85):
    """拡散光が入るときの全透過率（2 流近似、保存散乱）。空の光に使う。"""
    return 1.0 / (1.0 + 0.75 * (1.0 - g) * tau)


def t_total_dir(tau, mu0, g=0.85):
    """直射が角 μ0 で入るときの全透過率（δ-Eddington、保存散乱、地面は黒）。11/29、libRadtran の DISORT と照らして入射角を入れた。
    τ 10・g 0.85：太陽 90° 0.581（DISORT 0.578）、30° 0.412（0.396）、5° 0.266（0.205。低い太陽で 3 割高い。2 流近似の限界）。"""
    mu0 = max(mu0, 0.01)
    f = g * g
    ts, gs = tau * (1 - f), g / (1 + g)
    g1, g3 = 0.75 * (1 - gs), (2 - 3 * gs * mu0) / 4
    R = (g1 * ts + (g3 - g1 * mu0) * (1 - math.exp(-ts / mu0))) / (1 + g1 * ts)
    return 1.0 - R


# DISORT の全透過率表（11/29、Linux で作成。check/cloud-transmission-disort.csv）。HG g 0.85、単散乱アルベド 1、黒い地面。
_TAB = None


def _table():
    global _TAB
    if _TAB is None:
        import csv, os
        p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "check", "cloud-transmission-disort.csv")
        rows = list(csv.DictReader(l for l in open(p) if not l.startswith("#")))
        taus = sorted({float(r["tau"]) for r in rows})
        els = sorted({float(r["solar_elevation_deg"]) for r in rows})
        T = np.zeros((len(taus), len(els)))
        ti = {t: i for i, t in enumerate(taus)}
        ei = {e: j for j, e in enumerate(els)}
        for r in rows:
            T[ti[float(r["tau"])], ei[float(r["solar_elevation_deg"])]] = float(r["total_transmittance"])
        # 拡散入射（空の光）の全透過率と、散乱せずに抜ける分：2∫T(μ)μ dμ・2∫e^(−τ/μ)μ dμ（高さ 0〜90° を 0.25° 刻み、2° より下は 2° の値）
        e = np.arange(0.125, 90, 0.25)
        w = np.sin(np.radians(e)) * np.cos(np.radians(e)) * np.radians(0.25) * 2
        Tdif = np.array([np.sum(np.interp(e, els, T[i]) * w) for i in range(len(taus))])
        _TAB = (np.log(np.array(taus)), np.array(els), T, Tdif, e, w)
    return _TAB


def t_dir_table(tau, el_deg):
    """直射を太陽の高さ el で入れたときの全透過率（DISORT の表を ln τ と高さで線形補間）。
    τ < 0.3 は τ 0 の 1 と線形に、τ > 100 は 2 流近似の形 (1 + kτ)⁻¹ で延ばす。高さ 2° より下は 2° の値（表の外）。"""
    lt, els, T, _, _, _ = _table()
    el = min(max(el_deg, els[0]), els[-1])
    j = min(np.searchsorted(els, el, side="right") - 1, len(els) - 2)
    b = (el - els[j]) / (els[j + 1] - els[j])
    at = lambda i: T[i, j] * (1 - b) + T[i, j + 1] * b
    if tau <= 0:
        return 1.0
    x = math.log(tau)
    if x <= lt[0]:
        return 1.0 + (at(0) - 1.0) * tau / math.exp(lt[0])
    if x >= lt[-1]:
        k = 0.75 * (1 - 0.85)
        return at(len(lt) - 1) * (1 + k * math.exp(lt[-1])) / (1 + k * tau)
    i = min(np.searchsorted(lt, x, side="right") - 1, len(lt) - 2)
    a = (x - lt[i]) / (lt[i + 1] - lt[i])
    return at(i) * (1 - a) + at(i + 1) * a


def t_diff_table(tau):
    """拡散入射（空の光）の全透過率と、そのうち散乱せずに抜ける分。"""
    lt, _, _, Tdif, e, w = _table()
    mu = np.sin(np.radians(e))
    direct = float(np.sum(np.exp(-tau / mu) * w))
    if tau <= 0:
        return 1.0, 1.0
    x = math.log(tau)
    if x <= lt[0]:
        tot = 1.0 + (Tdif[0] - 1.0) * tau / math.exp(lt[0])
    elif x >= lt[-1]:
        k = 0.75 * (1 - 0.85)
        tot = Tdif[-1] * (1 + k * math.exp(lt[-1])) / (1 + k * tau)
    else:
        tot = float(np.interp(x, lt, Tdif))
    return tot, direct


USE_TABLE = True


def scattered_parts(tau, sun_alt, sun_visible_from_cloud, g=0.85):
    """届いた光ごとの、雲が散らして下へ送る割合：(直射・上から, 直射・底を下から, 空の光)。"""
    mu0 = math.sin(math.radians(sun_alt))
    if USE_TABLE and abs(g - 0.85) < 1e-9:
        # DISORT の表（11/29）。直射は太陽の高さの表、空の光は表を角度で積分した拡散入射の値
        top = max(t_dir_table(tau, sun_alt) - math.exp(-tau / mu0), 0.0) if mu0 > 0 else 0.0
        base = (1.0 - t_dir_table(tau, -sun_alt)) if (mu0 <= 0 and sun_visible_from_cloud) else 0.0
        tot, direct = t_diff_table(tau)
        return top, base, max(tot - direct, 0.0)
    top = max(t_total_dir(tau, mu0, g) - math.exp(-tau / mu0), 0.0) if mu0 > 0 else 0.0
    # 底を下から照らす光は、雲の下側で反射して下へ戻る（反射率 1 − T、入射角は |μ0|）
    base = (1.0 - t_total_dir(tau, -mu0, g)) if (mu0 <= 0 and sun_visible_from_cloud) else 0.0
    sky = max(t_total(tau, g) - math.exp(-1.66 * tau), 0.0)
    return top, base, sky


# DISORT の方向別の放射輝度（11/29、実験 (a)、check/cloud-directional-disort.csv）。上から直射が入ったとき、雲の底を下へ出る散乱光
# （直射のデルタ成分を除く）を、上端の直射の水平面フラックス 1 あたりで（sr⁻¹）。τ 1・3・10・30 × 太陽 2・5・10・30°
# × 見る天頂角 0〜87°（3°）× 太陽との方位の差 0〜180°（15°、0 が太陽側）。
# 使い方：表の値を、格子の上で半球に積分した散乱フラックスで割った「形」S にし、全透過率の表の散乱フラックス
# （T(τ, 太陽) − e^(−τ/μ0)）を掛ける。格子の点では表の値そのもの（積分のずれ 1% 以内）、表の外（τ < 1・> 30、太陽 > 30°）は形を端の値で延ばす。
_DIR = None


def _dir_table():
    global _DIR
    if _DIR is None:
        import csv, os
        p = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "check", "cloud-directional-disort.csv")
        rows = list(csv.DictReader(open(p)))
        k = "diffuse_radiance_per_incident_horizontal_flux_sr_inv"
        taus = sorted({float(r["tau"]) for r in rows}); els = sorted({float(r["solar_elevation_deg"]) for r in rows})
        vz = sorted({float(r["view_zenith_deg"]) for r in rows}); da = sorted({float(r["relative_azimuth_deg"]) for r in rows})
        L = np.zeros((len(taus), len(els), len(vz), len(da)))
        for r in rows:
            L[taus.index(float(r["tau"])), els.index(float(r["solar_elevation_deg"])), vz.index(float(r["view_zenith_deg"])), da.index(float(r["relative_azimuth_deg"]))] = float(r[k])
        th, ph = np.radians(vz), np.radians(da)
        S = np.zeros_like(L)
        for i in range(len(taus)):
            for j in range(len(els)):
                a = np.trapezoid(L[i, j], ph, axis=-1) * 2
                F = np.trapezoid(np.cos(th) * np.sin(th) * a, th) + a[-1] * np.cos(th[-1]) * np.sin(th[-1]) * math.radians(3) / 2
                S[i, j] = L[i, j] / F
        _DIR = (np.log(taus), np.array(els), np.array(vz), np.array(da), S)
    return _DIR


def _lerp_idx(grid, x):
    x = min(max(x, grid[0]), grid[-1])
    i = min(int(np.searchsorted(grid, x, side="right")) - 1, len(grid) - 2)
    return i, (x - grid[i]) / (grid[i + 1] - grid[i])


def dir_shape(tau, sun_el, view_alt, dphi):
    """雲の底の散乱光の向きの形 S（sr⁻¹、下向きの半球で ∫S cosθ dΩ = 1）。view_alt・dphi は配列でよい（方位の差は 0〜180° に畳む）。"""
    lt, els, vz, da, S = _dir_table()
    ti, ta = _lerp_idx(lt, math.log(max(tau, 1e-9)))
    ei, eb = _lerp_idx(els, sun_el)
    z = np.clip(90.0 - np.asarray(view_alt, float), vz[0], vz[-1])
    f = np.abs(((np.asarray(dphi, float) + 180.0) % 360.0) - 180.0)
    zi = np.clip(np.searchsorted(vz, z, side="right") - 1, 0, len(vz) - 2); zb = (z - vz[zi]) / (vz[zi + 1] - vz[zi])
    fi = np.clip(np.searchsorted(da, f, side="right") - 1, 0, len(da) - 2); fb = (f - da[fi]) / (da[fi + 1] - da[fi])
    out = 0.0
    for a, wa in ((ti, 1 - ta), (ti + 1, ta)):
        for b, wb in ((ei, 1 - eb), (ei + 1, eb)):
            T = S[a, b]
            v = (T[zi, fi] * (1 - zb) * (1 - fb) + T[zi + 1, fi] * zb * (1 - fb) + T[zi, fi + 1] * (1 - zb) * fb + T[zi + 1, fi + 1] * zb * fb)
            out = out + wa * wb * v
    return out


def under_cloud(clear, alts_deg, tau, E_dir_top, E_dir_base, E_sky_above, sun_alt, sun_visible, g=0.85, tint=None, azs_deg=None, sun_az=None, tau_sun_path=0.0):
    """雲の下の空（clear と同じ形：高さ × 方位 × 3）。E_* は線形 sRGB の水平面照度（同じ単位）。tint は散った光の色の倍率（3）。
    azs_deg と sun_az を渡すと、上から入った直射が散った光は DISORT の方向別の表で割り振る（太陽側が明るい。実験 (a)）。渡さなければ CIE 標準曇天空。
    tau_sun_path：太陽からこの雲までの経路にある、ほかの雲の光学的厚さ（経路に沿った値。実験 (b) の「西の切れ間」。0 で切れ間あり）。
    その雲が前へ散らす光は入れていない（遮った分は消えるだけ）。"""
    sa = np.sin(np.radians(alts_deg))
    up = alts_deg >= 0
    through = np.exp(-tau / np.maximum(sa, 0.05))[:, None, None] * clear
    top, base, sky = scattered_parts(tau, sun_alt, sun_visible, g)
    cut = math.exp(-tau_sun_path)
    E_top = top * E_dir_top * cut
    E_rest = base * E_dir_base * cut + sky * E_sky_above
    if tint is not None:
        E_top = E_top * tint
        E_rest = E_rest * tint
    dome_w = ((1 + 2 * np.maximum(sa, 0)) / 3)[:, None, None]
    directional = azs_deg is not None and sun_az is not None and abs(g - 0.85) < 1e-9 and USE_TABLE
    if directional:
        dphi = np.asarray(azs_deg)[None, :] - sun_az
        Sh = dir_shape(tau, max(sun_alt, 0.0), np.asarray(alts_deg)[:, None], dphi)
        L_top = Sh[:, :, None] * E_top[None, None, :]
        L = through + np.where(up[:, None, None], L_top + dome_w * (9 * E_rest / (7 * math.pi))[None, None, :], 0.0)
    else:
        L = through + np.where(up[:, None, None], dome_w * (9 * (E_top + E_rest) / (7 * math.pi))[None, None, :], 0.0)
    return L


def _tests():
    ray = np.array([0.0331, 0.0135578, 0.0058023]); mie = np.full(3, 0.00444); oz = np.array([0.000085, 0.0018809, 0.00065])
    alts = np.arange(-2, 60.5, 0.5)
    rng = np.random.default_rng(1)
    clear = rng.uniform(0.5, 2.0, (len(alts), 8, 3))
    E = np.array([3.0, 3.0, 3.0])
    ok = True
    # 1) τ → 0 で晴天に戻る（日没前・日没直後・薄明、雲の高さ 2 km・8 km）
    for sun in (5.0, -1.9, -6.8):
        for hc in (2.0, 8.0):
            vis = sun > -dip_deg(hc)
            L = under_cloud(clear, alts, 1e-6, E, E, E, sun, vis)
            rel = float(np.max(np.abs(L - clear) / clear))
            print(f"τ→0 で晴天に戻る（太陽 {sun}°・雲 {hc} km）：最大の相対差 {rel:.2e}")
            ok &= rel < 1e-4
    # 2) 太陽 −1.9° で、真上の高さ 2 km は地球の影、8 km には直射が届く（地形・屈折は省く）
    for hc, want in ((2.0, False), (8.0, True)):
        T = path_transmittance(hc, -1.9, ray, mie, oz)
        got = bool(T.max() > 0)
        print(f"太陽 −1.9°・雲 {hc} km：伏角 {dip_deg(hc):.2f}°、直射の透過率 {np.round(T, 4)} → 届く {got}（期待 {want}）")
        ok &= got == want
    # 3) 直射の届く高い雲は赤い（680 nm の透過 ÷ 440 nm の透過が大きい）
    T8 = path_transmittance(8.0, -1.9, ray, mie, oz)
    print(f"高さ 8 km の雲に届く直射の色：680 ÷ 440 nm = {T8[2] / max(T8[0], 1e-30):.1f}")
    ok &= T8[2] > 3 * T8[0]
    # 4) 入射角による全透過率（δ-Eddington）と DISORT（libRadtran 2.0.6、τ 10、g 0.85）
    for alt, ref in ((90, 0.578), (30, 0.396), (5, 0.205)):
        v = t_total_dir(10, math.sin(math.radians(alt)), 0.85)
        print(f"全透過率 τ 10・太陽 {alt}°：{v:.3f}（DISORT {ref}、比 {v / ref:.2f}）")
        ok &= abs(v / ref - 1) < (0.35 if alt < 10 else 0.05)
    ok &= t_total_dir(1e-6, 0.1) > 1 - 1e-5
    # 4b) DISORT の表：格子点で表と一致、格子の間（τ 7・太陽 4.5°）と、拡散入射
    for tau_, el_, ref in ((10, 5, 0.204915), (10, 30, 0.395972), (10, 90, 0.577725)):
        v = t_dir_table(tau_, el_)
        print(f"表 τ {tau_}・{el_}°：{v:.6f}（{ref}）")
        ok &= abs(v - ref) < 1e-5
    print(f"表の格子の間 τ 7・4.5°：{t_dir_table(7, 4.5):.4f}、δ-Eddington {t_total_dir(7, math.sin(math.radians(4.5))):.4f}")
    for tau_ in (1, 10, 30):
        tot, direct = t_diff_table(tau_)
        print(f"拡散入射 τ {tau_}：全透過率 {tot:.3f}（2 流近似 {t_total(tau_):.3f}）、散乱せずに抜ける分 {direct:.4f}（e^(−1.66τ) {math.exp(-1.66 * tau_):.4f}）")
    ok &= t_dir_table(1e-6, 30) > 1 - 1e-5 and t_diff_table(1e-6)[0] > 1 - 1e-5
    # 4c) 方向別の表：格子の点で表の値に戻る（形 × 散乱フラックス）、薄い雲は太陽側が明るい、半球の積分が散乱フラックスに戻る
    import csv
    rows = {(r["tau"], r["solar_elevation_deg"], r["view_zenith_deg"], r["relative_azimuth_deg"]): float(r["diffuse_radiance_per_incident_horizontal_flux_sr_inv"]) for r in csv.DictReader(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "check", "cloud-directional-disort.csv")))}
    worst = 0.0
    for (t_, e_, z_, f_), v in list(rows.items())[::37]:
        tf, ef = float(t_), float(e_)
        flux = t_dir_table(tf, ef) - math.exp(-tf / math.sin(math.radians(ef)))
        w = float(dir_shape(tf, ef, 90 - float(z_), float(f_))) * flux
        worst = max(worst, abs(w / v - 1))
    print(f"方向別の表：格子の点（{len(rows) // 37} 点）で、形 × 散乱フラックスと表の値の差 最大 {worst:.2%}")
    ok &= worst < 0.015
    r1 = [float(dir_shape(1, 5, 30, f)) for f in (0, 90, 180)]
    print(f"τ 1・太陽 5°・見る高さ 30°：太陽側 / 反太陽側 = {r1[0] / r1[2]:.1f}（DISORT 23.1）")
    ok &= r1[0] > 10 * r1[2]
    # 5) τ が増えると、そのまま抜ける光は減り、散った光が増えてから減る（τ 30 の全体の透過 < τ 3）
    ok &= t_total(30) < t_total(3)
    print("すべて合格" if ok else "不合格あり")
    return ok


if __name__ == "__main__":
    raise SystemExit(0 if _tests() else 1)
