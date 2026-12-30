"""独立レビュー R1（2026-12-30）で指摘された所の数え直し。線と問いは動かさない。
使い方: python3 review1.py <count.py と同じ2つ> [固定した回のフォルダ]
固定した回＝Open-Meteo Single Runs API で取った、日本時間 朝9時からの1つの計算（<計算>.json.gz、2026-04-02〜）。"""
import contextlib, io
with contextlib.redirect_stdout(io.StringIO()):
    from count import *
FIX = sys.argv[3] if len(sys.argv) > 3 else None
R = 2000

print('## R07 そのままの外れと、いつものずれを引いた外れ（最高、4つとも同じ向きに1℃以上）')
G = np.array([F1[m]['max'] - o['max'] for m in M])
for tag, X in (('そのまま', np.where(has, G, nan)), ('いつものずれを引いた', E)):
    for sg, nm in ((1, '高い側'), (-1, '低い側')):
        h = k4 & (sg * X >= 1).all(0)
        print(f'{tag}・{nm}: {h.sum()}/{k4.sum()}日  雨の日 {h[grp==2].sum()}/{(k4&(grp==2)).sum()}  雨でない日 {h[grp!=2].sum()}/{(k4&(grp!=2)).sum()}')

print('\n## R10 観測の昼の欠け（count.py は、直す前は空欄を0として足していた）')
bad_s, bad_r = np.zeros(N, bool), np.zeros(N, bool)
with open(OBS) as f:
    for r in csv.DictReader(f):
        i = (date.fromisoformat(r['date']) - D0).days; h = int(r['hour'] if 'hour' in r else r['time'])
        if not 0 <= i < N or not 9 <= h <= 16: continue
        if r['sun'] == '': bad_s[i] = 1; print('日照の欠け', r['date'], h, '時  その日の合計', round(float(np.nansum(O['sun'][i])), 1))
        if r['radiation'] == '': bad_r[i] = 1; print('日射の欠け', r['date'], h, '時')

def boot_w(L, seed):
    g = np.random.default_rng(seed); k = math.ceil(N / L)
    st = g.integers(0, N, (R, k)); ix = (st[:, :, None] + np.arange(L)).reshape(R, -1)[:, :N] % N
    return [np.bincount(q, minlength=N).astype(float) for q in ix]
YM = ym - ym.min(); NY = YM.max() + 1
def wanom(x, ok, w):
    """重みつきで、年と月ごとの平均を引く。引き直しの中で平均から計算し直す"""
    k = ok & np.isfinite(x); v = np.where(k, w, 0); c = np.bincount(YM, v, NY)
    with np.errstate(all='ignore'): return np.where(k & (w > 0), x - (np.bincount(YM, v * np.where(k, x, 0), NY) / c)[YM], nan)
def wq(x, w, q):
    k = np.isfinite(x) & (w > 0); return np.percentile(np.repeat(x[k], w[k].astype(int)), q) if k.any() else nan
one = np.ones(N)

def q2b(w, m):
    ok = okc & np.isfinite(F1[m]['max']) & np.isfinite(o['max']) & ~bad_r
    a, b, c, d = (wanom(x, ok, w) for x in (F1[m]['sf'], F1[m]['max'], o['sf'], o['max'])); s = lambda x, y: np.nansum(w*x*y) / np.nansum(w*x*x)
    return s(a, b) / s(c, d)
def q3(w):
    sp = lambda F, k: np.ptp(np.array([wanom(F[m][k], np.ones(N, bool), w) for m in M3]), 0)
    s = sp(F2, 'max'); hit = np.zeros(N, bool); fin = np.isfinite(s)
    for g in range(12):
        k = mon == g; hit |= k & fin & (s >= wq(np.where(k, s, nan), w, 80))
    P = np.array([wanom(F1[m]['u'], np.ones(N, bool), w) for m in M3]); Q = np.array([wanom(F1[m]['v'], np.ones(N, bool), w) for m in M3])
    fe = {'気圧': sp(F1, 'p'), '昼の雲': sp(F1, 'cl'), '湿度': sp(F1, 'rh'), '気温': sp(F1, 'tm'), '風': np.max([np.hypot(P[a]-P[b], Q[a]-Q[b]) for a, b in ((0,1),(0,2),(1,2))], 0)}
    r = []
    for v in fe.values():
        k = np.isfinite(v); mu = np.bincount(mon, np.where(k, v*w, 0), 12) / np.bincount(mon, np.where(k, w, 0), 12)
        x = prev(v / mu[mon]); a, b = hit & np.isfinite(x), ~hit & fin & np.isfinite(x)
        r.append((w[a] @ x[a] / w[a].sum()) / (w[b] @ x[b] / w[b].sum()))
    return r
def q4(w):
    e = np.array([wanom(F1[m]['max'] - o['max'], has, w) for m in M]); k = np.isfinite(e).all(0); r = []
    for sg in (1, -1):
        h = k & (sg * e >= 1).all(0); r.append((w[h & (grp == 2)].sum() / w[k & (grp == 2)].sum()) / (w[h].sum() / w[k].sum()))
    return r

print('\n## R11 引き直すたびに、月の平均・割れた日の線も計算し直した幅（99%、2,000回）')
for L in (7, 14, 28):
    ws = boot_w(L, 20261230 + L)
    for tag, pt, v in [(f'つながり/{NAME[m]}', q2b(one, m), [q2b(w, m) for w in ws]) for m in M3] + \
        [(f'割れる前/{k}', p, q) for k, p, q in zip(FE, q3(one), np.array([q3(w) for w in ws]).T)] + \
        [(f'{k}/雨', p, q) for k, p, q in zip(('高すぎた', '低すぎた'), q4(one), np.array([q4(w) for w in ws]).T)]:
        v = np.array(v); c = ci(v); print(f'{L}日の塊\t{tag}\t{pt:.2f}\t[{c[0]:.2f}, {c[1]:.2f}]\t数えられない回 {int((~np.isfinite(v)).sum())}')

print('\n## R02 間の時刻の埋め方・位相を変えたときの、昼夜の差のずれ')
def lin(a, step, off):
    f = np.concatenate([[nan], a.ravel()]); out = np.full_like(f, nan)
    for i in range(off, len(f) - step, step):
        for j in range(step): out[i + j] = f[i] * (1 - j/step) + f[i + step] * j/step
    return out[1:].reshape(N, 24)
for m, st, off in (('ecmwf_ifs025', 3, 0), ('jma_gsm', 6, 3)):
    for q in range(st):
        a, b = (mm(F1[m]['dtr'] - daily({'temp': fn(O['temp'], st, q)})['dtr'], has) for fn in (thin, lin))
        print(f'{NAME[m]}\t始まり {q}時{"（実物）" if q == off else ""}\t曲線 {a:+.2f}\t直線 {b:+.2f}')
    print('  そろえないまま', round(mm(F1[m]['dtr'] - o['dtr'], has), 2))
for m, st, off in (('ecmwf_ifs025', 3, 0), ('jma_gsm', 6, 3), ('gfs_global', 3, 0), ('icon_global', 3, 0)):
    t = raw1[m]['temp']; print(f'  予報の間の時刻と、埋めた値の差の真ん中（{NAME[m]}、{st}時間ごと）曲線 {np.nanmedian(abs((t-thin(t,st,off))[abs(t-thin(t,st,off))>0])):.3f} 直線 {np.nanmedian(abs((t-lin(t,st,off))[abs(t-lin(t,st,off))>0])):.3f}')

if FIX:
    K = {}
    print('\n## R01 つないだ予報（_previous_day1）と、1つの計算（前の日の朝9時から）を、同じ日で比べる')
    for m in M:
        r = {k: np.full((N, 24), nan) for k in ('temp', 'rad')}
        for run, j in json.loads(gzip.open(f'{FIX}/{m}.json.gz').read()).items():
            i = (date.fromisoformat(run[:10]) - D0).days + 1
            if not 0 <= i < N: continue
            for t, a, b in zip(j['hourly']['time'], j['hourly']['temperature_2m'], j['hourly']['shortwave_radiation']):
                h = (date.fromisoformat(t[:10]) - D0).days * 24 + int(t[11:13]) - 1 - i * 24
                if 0 <= h < 24: r['temp'][i, h] = nan if a is None else a; r['rad'][i, h] = nan if b is None else b
        T = r['temp']; g = {'max': T.max(1), 'min': T.min(1)}; g['dtr'] = g['max'] - g['min']; g['sf'] = 100 * r['rad'][:, 9:15].sum(1) / (.75 * TOA[:, 9:15].sum(1))
        k = has & np.isfinite(g['max']) & np.isfinite(F1[m]['max'])
        K[m] = np.where(k, g['max'] - o['max'], nan)
        for q, n in (('dtr', '昼夜の差'), ('max', '最高'), ('min', '最低')):
            a, b = F1[m][q] - o[q], g[q] - o[q]; d = (b - a)[k]
            print(f'{NAME[m]}\t{n}\t{k.sum()}日\tずれ つないだ {a[k].mean():+.2f} 1つの計算 {b[k].mean():+.2f}\t日ごとの差の大きさ 真ん中 {np.median(abs(d)):.2f} 1℃以上 {100*(abs(d)>=1).mean():.0f}%')
        if m != 'jma_gsm':
            k = k & np.isfinite(g['sf']) & np.isfinite(F1[m]['sf']) & ~bad_r
            z = lambda s, x: slope(anom(s, k), anom(x, k), k & np.isfinite(anom(s, k)) & np.isfinite(anom(x, k)))
            ob = z(o['sf'], o['max']); print(f'{NAME[m]}\tつながりの比\t{k.sum()}日\tつないだ {z(F1[m]["sf"], F1[m]["max"])/ob:.2f} 1つの計算 {z(g["sf"], g["max"])/ob:.2f}')
    a, b = np.array([np.where(np.isfinite(K[m]), F1[m]['max'] - o['max'], nan) for m in M]), np.array([K[m] for m in M]); k = np.isfinite(a).all(0) & np.isfinite(b).all(0)
    a, b = (np.array([anom(q, k) for q in x]) for x in (a, b)); k &= np.isfinite(a).all(0)
    for sg, nm in ((1, '高い側'), (-1, '低い側')):
        p, q = k & (sg * a >= 1).all(0), k & (sg * b >= 1).all(0)
        print(f'4つともふだんより1℃以上{nm}\t{k.sum()}日\tつないだ {p.sum()}（雨 {p[grp==2].sum()}） 1つの計算 {q.sum()}（雨 {q[grp==2].sum()}） 両方 {(p&q).sum()}')
