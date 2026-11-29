# python3 -I research/sky-beta2/tools/mc_reference.py <太陽の高さ°> <AOD550> <粒子の高さの尺度 km> [光の数]（11/29、#537）
# 多重散乱の参照：球の大気での後ろ向きモンテカルロ（550 nm）。デルタ追跡で衝突を選び、衝突ごとに太陽へ次の事象の推定（透過率は表から）。
# 地面は反射率 0.1 の完全拡散。Rayleigh・Mie（Cornette–Shanks g 0.8、単散乱アルベド 0.9）・オゾン（Bruneton と同じ山形）。
import numpy as np, math, sys, json
R0, RT = 6360.0, 6420.0
import os
# 波長（環境変数 WL＝680・550・440。Hillaire の 3 波長と同じ定数）
_WL = int(os.environ.get("WL", "550"))
_K = {680: (0.0058023, 0.00064972, 1.474), 550: (0.0135578, 0.0018809, 1.8504), 440: (0.0331, 0.000085017, 1.91198)}[_WL]
ALPHA = float(os.environ.get("ALPHA", "1.3"))
ray, HR, oz, SOLAR = _K[0], 8.0, _K[1], _K[2]
rng = np.random.default_rng(1)

def make(aod, H):
    b0 = aod / H * (_WL / 550) ** (-ALPHA if aod > 0.01 else 0)
    def comps(h):
        h = np.maximum(h, 0)
        r = ray * np.exp(-h / HR); m = b0 * np.exp(-h / H)
        z = oz * np.clip(np.where(h < 25, h / 15 - 2 / 3, -h / 15 + 8 / 3), 0, 1)
        return r, m, z
    smax = ray + b0 + oz
    # 太陽への透過率の表 T(r, mu)
    NR, NM = 128, 512
    rs = R0 + (RT - R0) * (np.arange(NR) / (NR - 1)) ** 2
    mus = np.linspace(-1, 1, NM)
    T = np.zeros((NR, NM))
    for i, r in enumerate(rs):
        for j, mu in enumerate(mus):
            o = np.array([0, 0, r]); d = np.array([math.sqrt(max(0, 1 - mu * mu)), 0, mu])
            b = o @ d; c = o @ o - R0 * R0; disc = b * b - c
            if disc > 0 and -b - math.sqrt(disc) > 0: continue
            t1 = -b + math.sqrt(b * b - (o @ o - RT * RT))
            n = 300; e = t1 * (np.arange(n + 1) / n) ** 2; ts = (e[1:] + e[:-1]) / 2; dt = np.diff(e)
            q = o + np.outer(ts, d); hh = np.linalg.norm(q, axis=1) - R0
            rr, mm, zz = comps(hh); T[i, j] = math.exp(-np.sum((rr + mm * 1.0 + zz) * dt))
    def Tsun(p, s):
        r = np.linalg.norm(p, axis=1); mu = np.clip((p @ s) / r, -1, 1)
        fi = np.sqrt(np.clip((r - R0) / (RT - R0), 0, 1)) * (NR - 1); fj = (mu + 1) / 2 * (NM - 1)
        i0 = np.clip(fi.astype(int), 0, NR - 2); j0 = np.clip(fj.astype(int), 0, NM - 2); a = fi - i0; b = fj - j0
        Ti = (T[i0, j0] * (1 - a) * (1 - b) + T[i0 + 1, j0] * a * (1 - b) + T[i0, j0 + 1] * (1 - a) * b + T[i0 + 1, j0 + 1] * a * b)
        # 地球の影（11/29 外部レビュー）：表の補間が日なたと影の境をまたぐと、影の中に光が漏れる。太陽への光線が地球に当たるなら 0 にする。
        horizon = -np.sqrt(np.clip(1 - (R0 / r) ** 2, 0, 1))
        return np.where(mu < horizon, 0.0, Ti)
    return comps, smax, Tsun

def cs(g, mu):
    k = 3 / (8 * math.pi) * (1 - g * g) / (2 + g * g)
    return k * (1 + mu * mu) / (1 + g * g - 2 * g * mu) ** 1.5
def pr(mu): return 3 / (16 * math.pi) * (1 + mu * mu)
def sample_hg(g, n):
    u = rng.random(n); s = (1 - g * g) / (1 - g + 2 * g * u)
    return (1 + g * g - s * s) / (2 * g)
def sample_ray(n):
    # 棄却法（1+μ²）
    out = np.empty(n); k = 0
    while k < n:
        mu = rng.uniform(-1, 1, 2 * (n - k)); acc = rng.random(2 * (n - k)) < (1 + mu * mu) / 2
        m = mu[acc][: n - k]; out[k:k + len(m)] = m; k += len(m)
    return out
def rotate(d, mu):
    n = len(d); phi = rng.uniform(0, 2 * math.pi, n); st = np.sqrt(np.clip(1 - mu * mu, 0, 1))
    a = np.where(np.abs(d[:, 2:3]) < 0.9, np.array([[0, 0, 1.0]]), np.array([[1.0, 0, 0]]))
    u = np.cross(d, a); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(d, u)
    return d * mu[:, None] + u * (st * np.cos(phi))[:, None] + v * (st * np.sin(phi))[:, None]

def radiance(sun_alt, view_az_diff, view_alt, aod, H, N=200000, bounces=40):
    comps, smax, Tsun = make(aod, H)
    s = np.array([0, math.cos(math.radians(sun_alt)), math.sin(math.radians(sun_alt))])
    a, e = math.radians(view_az_diff), math.radians(view_alt)
    d = np.tile([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)], (N, 1))
    p = np.tile([0, 0, R0 + 0.01], (N, 1)).astype(float)
    w = np.ones(N); alive = np.ones(N, bool); L = np.zeros(N); order = np.zeros(N, int)
    by_order = np.zeros(bounces + 2)
    for it in range(200000):
        idx = np.nonzero(alive)[0]
        if len(idx) == 0: break
        t = -np.log(rng.random(len(idx))) / smax
        q = p[idx] + d[idx] * t[:, None]
        r = np.linalg.norm(q, axis=1)
        out = r > RT
        # 地面に当たったか（線分が球 R0 と交わる）
        o = p[idx]; dd = d[idx]; b = np.einsum("ij,ij->i", o, dd); c = np.einsum("ij,ij->i", o, o) - R0 * R0
        disc = b * b - c; tg = np.where(disc > 0, -b - np.sqrt(np.maximum(disc, 0)), np.inf)
        ground = (tg > 1e-9) & (tg < t)
        alive[idx[out & ~ground]] = False
        gi = idx[ground]
        if len(gi):
            pg = p[gi] + d[gi] * tg[ground][:, None]; nrm = pg / np.linalg.norm(pg, axis=1, keepdims=True)
            cosS = np.clip(nrm @ s, 0, None)
            contrib = w[gi] * 0.1 / math.pi * cosS * Tsun(pg * (1 + 1e-7), s) * SOLAR
            L[gi] += contrib; np.add.at(by_order, np.minimum(order[gi] + 1, bounces + 1), contrib)
            # 新しい向き（余弦の重み）
            u1, u2 = rng.random(len(gi)), rng.random(len(gi)); ct = np.sqrt(u1); st = np.sqrt(1 - u1)
            tmp = np.where(np.abs(nrm[:, 2:3]) < 0.9, np.array([[0, 0, 1.0]]), np.array([[1.0, 0, 0]]))
            uu = np.cross(nrm, tmp); uu /= np.linalg.norm(uu, axis=1, keepdims=True); vv = np.cross(nrm, uu)
            phi = 2 * math.pi * u2
            d[gi] = nrm * ct[:, None] + uu * (st * np.cos(phi))[:, None] + vv * (st * np.sin(phi))[:, None]
            p[gi] = pg * (1 + 1e-9); w[gi] *= 0.1; order[gi] += 1
            alive[gi[order[gi] > bounces]] = False
        mi = idx[~out & ~ground]; qm = q[~out & ~ground]
        if len(mi) == 0: continue
        p[mi] = qm
        h = np.linalg.norm(qm, axis=1) - R0
        rr, mm, zz = comps(h); sig_t = rr + mm + zz
        real = rng.random(len(mi)) < sig_t / smax
        ci = mi[real]
        if len(ci) == 0: continue
        rr, mm, sig_t = rr[real], mm[real], sig_t[real]
        sig_s = rr + 0.9 * mm
        w[ci] *= sig_s / sig_t
        mu_s = np.clip(d[ci] @ s, -1, 1)
        ph = (rr * pr(mu_s) + 0.9 * mm * cs(0.8, mu_s)) / sig_s
        contrib = w[ci] * ph * Tsun(p[ci], s) * SOLAR
        L[ci] += contrib; np.add.at(by_order, np.minimum(order[ci] + 1, bounces + 1), contrib)
        isR = rng.random(len(ci)) < rr / sig_s
        mu_new = np.empty(len(ci))
        if isR.any(): mu_new[isR] = sample_ray(int(isR.sum()))
        if (~isR).any(): mu_new[~isR] = sample_hg(0.8, int((~isR).sum()))  # HG で選び、重みを CS/HG で直す
        hgp = lambda g, m: (1 - g * g) / (4 * math.pi * (1 + g * g - 2 * g * m) ** 1.5)
        fix = np.ones(len(ci)); fix[~isR] = cs(0.8, mu_new[~isR]) / hgp(0.8, mu_new[~isR])
        w[ci] *= fix
        d[ci] = rotate(d[ci], mu_new)
        order[ci] += 1
        kill = order[ci] > bounces
        alive[ci[kill]] = False
        # ロシアンルーレット
        low = w[ci] < 0.05
        surv = rng.random(len(ci)) < 0.5
        alive[ci[low & ~surv]] = False; w[ci[low & surv]] *= 2
    m = L.mean() * 1000; se = L.std() / math.sqrt(N) * 1000
    return m, se, (by_order / N * 1000).tolist()

if __name__ == "__main__":
    sun_alt, aod, H = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3])
    res = {}
    # 視線（環境変数 VIEWS＝"名前:方位差:高さ;…"。無ければ 4 つ）
    views = [("太陽側3", 0, 3), ("横3", 90, 3), ("反対側3", 180, 3), ("天頂", 0, 90)]
    if os.environ.get("VIEWS"):
        views = [(v.split(":")[0], float(v.split(":")[1]), float(v.split(":")[2])) for v in os.environ["VIEWS"].split(";")]
    for name, dz, al in views:
        m, se, bo = radiance(sun_alt, dz, al, aod, H, N=int(sys.argv[4]) if len(sys.argv) > 4 else 100000)
        sig = lambda x: float(f"{x:.4g}")  # 薄明は値が小さいので、桁でなく有効数字 4 桁で（11/29）
        res[name] = {"mW": sig(m), "se": sig(se), "single": sig(bo[1])}
        print(name, res[name], flush=True)
    print(json.dumps(res, ensure_ascii=False))
