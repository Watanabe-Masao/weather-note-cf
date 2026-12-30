"""計算ごとの予報の性格を数える。決めは kimekata.md。
使い方: python3 count.py <model-prev の 47893 のフォルダ> <obs-hourly をつないだ csv> [--tameshi]
--tameshi は、予報を「観測＋決めた癖」に替えて、道具が癖を言い当てるかを見る（本物の予報は読まない）。"""
import csv, gzip, json, math, sys
from datetime import date, timedelta
from collections import defaultdict
import numpy as np

ROOT, OBS = sys.argv[1], sys.argv[2]
TEST = '--tameshi' in sys.argv
M = ['ecmwf_ifs025', 'gfs_global', 'icon_global', 'jma_gsm']
NAME = dict(zip(M, ['ヨーロッパ', 'アメリカ', 'ドイツ', '気象庁の粗い版']))
M3 = M[:3]
D0, D1 = date(2024, 2, 1), date(2026, 11, 30)
N = (D1 - D0).days + 1
DAYS = [D0 + timedelta(i) for i in range(N)]
mon = np.array([d.month - 1 for d in DAYS])
ym = np.array([(d.year - 2024) * 12 + d.month - 1 for d in DAYS])
sea = (mon + 1) % 12 // 3
per = np.array([0 if d < date(2025, 2, 1) else 1 if d < date(2026, 2, 1) else 2 for d in DAYS])
ecv = np.array([0 if d < date(2024, 11, 12) else 1 if d < date(2026, 5, 12) else 2 for d in DAYS])
nan = np.nan
rng = np.random.default_rng(20261230)

def read_obs():
    o = {k: np.full((N, 24), nan) for k in ('temp', 'rain', 'sun', 'rad')}
    with open(OBS) as f:
        for r in csv.DictReader(f):
            i = (date.fromisoformat(r['date']) - D0).days
            if not 0 <= i < N: continue
            h = int(r['hour'] if 'hour' in r else r['time']) - 1
            if r['temp'] != '': o['temp'][i, h] = float(r['temp'])
            o['rain'][i, h] = float(r['rain'] or 0)
            # 昼（9〜16時）の空欄は欠け、夜の空欄は0（レビュー R10、2026-12-30 に直した）
            day = 9 <= h + 1 <= 16
            o['sun'][i, h] = float(r['sun'] or (nan if day else 0))
            o['rad'][i, h] = float(r['radiation'] or (nan if day else 0))
    return o

FIELD = {'temp': 'temperature_2m', 'cloud': 'cloud_cover', 'rad': 'shortwave_radiation', 'rain': 'precipitation',
         'rh': 'relative_humidity_2m', 'p': 'pressure_msl', 'ws': 'wind_speed_10m', 'wd': 'wind_direction_10m'}

def read_model(m, lag):
    flat = {k: np.full(N * 24 + 1, nan) for k in FIELD}
    y, mo = 2024, 2
    while (y, mo) <= (2026, 11):
        with gzip.open(f'{ROOT}/{y}-{mo:02d}/{m}.json.gz') as f: j = json.loads(f.read())
        h = (j[0] if isinstance(j, list) else j)['hourly']
        t = [(date.fromisoformat(x[:10]) - D0).days * 24 + int(x[11:13]) for x in h['time']]
        for k, name in FIELD.items():
            c = [q for q in h if q.startswith(f'{name}_previous_day{lag}')]
            if not c: continue
            for i, v in zip(t, h[c[0]]):
                if v is not None and 0 <= i <= N * 24: flat[k][i] = v
        y, mo = (y + 1, 1) if mo == 12 else (y, mo + 1)
    r = {k: v[1:].reshape(N, 24) for k, v in flat.items()}   # 1〜24時
    r['cloud'] = np.clip(r['cloud'], 0, 100); r['rain'] = np.maximum(r['rain'], 0)
    return r

def thin(a, step, off):
    """観測を、予報と同じ間隔に間引いて、同じ曲線で埋める"""
    f = np.concatenate([[nan], a.ravel()]); out = np.full_like(f, nan)
    n = len(f)
    for i in range(off, n, step):
        out[i] = f[i]
        if i - step < 0 or i + 2 * step >= n: continue
        y0, y1, y2, y3 = f[i - step], f[i], f[i + step], f[i + 2 * step]
        for j in range(1, step):
            t = j / step
            out[i + j] = (-.5*y0+1.5*y1-1.5*y2+.5*y3)*t**3+(y0-2.5*y1+2*y2-.5*y3)*t**2+(-.5*y0+.5*y2)*t+y1
    return out[1:].reshape(N, 24)

def toa():
    """大気の上の日射（高知、前の1時間、W/m2）"""
    la, lo = math.radians(33.567), 133.549; z = np.zeros((N, 24))
    for i, d in enumerate(DAYS):
        n = d.timetuple().tm_yday; B = 2 * math.pi * (n - 81) / 364
        eot = 9.87 * math.sin(2*B) - 7.53 * math.cos(B) - 1.5 * math.sin(B)
        de = math.radians(23.45 * math.sin(2 * math.pi * (284 + n) / 365)); e = 1361 * (1 + .033 * math.cos(2 * math.pi * n / 365))
        for h in range(24):
            for q in range(6):
                s = h + (q + .5) / 6 + (4 * (lo - 135) + eot) / 60
                c = math.sin(la)*math.sin(de) + math.cos(la)*math.cos(de)*math.cos(math.radians(15*(s-12)))
                z[i, h] += max(c, 0) * e / 6
    return z

# 引き直し：7日の塊。日ごとの重み（何回選ばれたか）
B = 4000
def boots():
    W = np.zeros((B, N), np.float32); k = math.ceil(N / 7)
    st = rng.integers(0, N, (B, k)); ix = (st[:, :, None] + np.arange(7)).reshape(B, -1)[:, :N] % N
    for b in range(B): W[b] = np.bincount(ix[b], minlength=N)
    return W
W = boots()

def mm(x, ok, w=None):
    """暦の月ごとの平均を、同じ重みで平均"""
    ok = ok & np.isfinite(x); y = np.where(ok, x, 0)
    if w is None:
        v = [x[ok & (mon == m)].mean() for m in range(12) if (ok & (mon == m)).sum() >= 3]
        return float(np.mean(v)) if v else nan
    s = np.zeros((len(w), 12)); c = np.zeros((len(w), 12))
    for m in range(12):
        k = ok & (mon == m)
        if k.sum() < 3: continue
        s[:, m] = w[:, k] @ y[k]; c[:, m] = w[:, k].sum(1)
    with np.errstate(all='ignore'): return np.nanmean(np.where(c > 0, s / c, nan), 1)

def ci(v): return [float(q) for q in np.nanpercentile(v, [.5, 99.5])]
def judge(e, c, p, n, null, big):
    why = []
    if n < 60: why.append('日数不足')
    if c[0] <= null <= c[1]: why.append('幅が違いなしをまたぐ')
    if not (all(q > null for q in p) or all(q < null for q in p)): why.append('期間で向きが違う')
    if not big(e): why.append('小さい')
    return '★性格' if not why else '－' + '・'.join(why)
def show(tag, e, c, p, n, null, big, f='{:+.2f}', extra=''):
    J = judge(e, c, p, n, null, big)
    print(f'{tag}\t{n}日\t{f.format(e)}\t[{f.format(c[0])}, {f.format(c[1])}]\t期間 {" ".join(f.format(q) for q in p)}\t{J}{extra}')
    RES.append((tag, n, e, c, list(p), J)); return J
RES = []
def mean_test(tag, x, ok, big, extra=''):
    ok = ok & np.isfinite(x)
    return show(tag, mm(x, ok), ci(mm(x, ok, W)), [mm(x, ok & (per == q)) for q in range(3)], int(ok.sum()), 0, lambda e: abs(e) >= big, extra=extra)

def anom(x, ok=None):
    ok = np.isfinite(x) if ok is None else ok & np.isfinite(x); r = np.full(N, nan)
    for g in np.unique(ym):
        k = ok & (ym == g)
        if k.sum() >= 5: r[k] = x[k] - x[k].mean()
    return r

O = read_obs(); TOA = toa()
full = lambda a: np.isfinite(a).all(1)
def daily(r):
    T = np.where(full(r['temp'])[:, None], r['temp'], nan); d = {'max': T.max(1), 'min': T.min(1), 'tm': T.mean(1)}; d['dtr'] = d['max'] - d['min']
    if 'cloud' in r:
        d['cl'] = r['cloud'][:, 8:15].mean(1); d['rain'] = r['rain'].sum(1); d['p'] = r['p'].mean(1); d['rh'] = r['rh'].mean(1)
        a = np.radians(r['wd']); d['u'] = -(r['ws']/3.6*np.sin(a)).mean(1); d['v'] = -(r['ws']/3.6*np.cos(a)).mean(1)
        d['sf'] = 100 * r['rad'][:, 9:15].sum(1) / (.75 * TOA[:, 9:15].sum(1))
    return d
o = daily(O); o['sf'] = 100 * O['rad'][:, 9:15].sum(1) / .0036 / (.75 * TOA[:, 9:15].sum(1))
rain, sun = O['rain'].sum(1), O['sun'].sum(1)
has = np.isfinite(o['max'])
# 天気の組。3＝日照が欠けて分けられない日
grp = np.where(rain >= 1, 2, np.where(np.isnan(sun), 3, np.where(sun >= 6, 0, 1))); GN = ['晴れ', 'くもり', '雨']; SN = ['冬', '春', '夏', '秋']
TH = {'ecmwf_ifs025': daily({'temp': thin(O['temp'], 3, 0)}), 'jma_gsm': daily({'temp': thin(O['temp'], 6, 3)})}

def fake(m, lag):
    k = M.index(m); r = {}
    base = O['temp']; dm = np.nanmean(base, 1)[:, None]
    noise = rng.normal(0, 1.2, (N, 1)); shared = SH
    r['temp'] = dm + (base - dm) * [.85, 1, 1, 1][k] + [0, .8, 0, 0][k] + noise + shared
    if m in TH: r['temp'] = thin(r['temp'], *((3, 0) if k == 0 else (6, 3)))
    r['cloud'] = np.repeat(np.clip(110 - 11 * sun + rng.normal(0, 8, N), 0, 100)[:, None], 24, 1)
    r['rad'] = O['rad'] / .0036 * [1, 1.6, 1, nan][k]
    r['rain'] = O['rain']; r['rh'] = 60 + rng.normal(0, 5, (N, 24)); r['ws'] = 5 + rng.normal(0, 1, (N, 24)); r['wd'] = np.full((N, 24), 180.)
    r['p'] = np.repeat(1013 + rng.normal(0, 1, (N, 1)), 24, 1)
    return r
SH = rng.normal(0, 1, (N, 1)) if TEST else None
rd = fake if TEST else read_model
raw1 = {m: rd(m, 1) for m in M}; F1 = {m: daily(raw1[m]) for m in M}; F2 = {m: daily(rd(m, 2)) for m in M3}

print('# 期間', D0, D1, N, '日', '（試し：作った値）' if TEST else '')
print('観測がある日', has.sum(), '天気の組', {GN[g]: int((has & (grp == g)).sum()) for g in range(3)})
print('\n## 問い1 予報−観測（℃）')
n0 = len(RES)
for k, kn in (('dtr', '昼夜の差'), ('max', '最高'), ('min', '最低')):
    for m in M:
        x = F1[m][k] - o[k]
        ex = ''
        if m == M[0]: ex = '\t更新ごと ' + ' '.join(f'{mm(x, has & (ecv == q)):+.2f}' for q in range(3))
        mean_test(f'{kn}/{NAME[m]}/全部', x, has, .5, ex)
        if m in TH: mean_test(f'{kn}/{NAME[m]}/全部・届き方をそろえた', F1[m][k] - TH[m][k], has, .5)
        for g in range(3): mean_test(f'{kn}/{NAME[m]}/{GN[g]}', x, has & (grp == g), .5)
        for s in range(4): mean_test(f'{kn}/{NAME[m]}/{SN[s]}', x, has & (sea == s), .5)
        if m in TH:
            for g in range(3): mean_test(f'{kn}/{NAME[m]}/{GN[g]}・届き方をそろえた', F1[m][k] - TH[m][k], has & (grp == g), .5)
            for s in range(4): mean_test(f'{kn}/{NAME[m]}/{SN[s]}・届き方をそろえた', F1[m][k] - TH[m][k], has & (sea == s), .5)
print('届き方だけで出る差（間引いて埋めた観測−観測）', {NAME[m]: {k: round(mm(TH[m][k] - o[k], has), 2) for k in ('dtr', 'max', 'min')} for m in TH})
print('試した数', len(RES) - n0, '越えた数', sum(r[5] == '★性格' for r in RES[n0:]))
print('参考 計算どうし（昼夜の差、予報−予報）')
for a in range(4):
    for b in range(a): mean_test(f'  差/{NAME[M[a]]}−{NAME[M[b]]}', F1[M[a]]['dtr'] - F1[M[b]]['dtr'], has, .5)

print('\n## 問い2a 雲90%以上の日に残る日ざし（快晴の％）')
c3 = np.array([F1[m]['cl'] for m in M3]); s3 = np.array([F1[m]['sf'] for m in M3]); okc = np.isfinite(c3).all(0) & np.isfinite(s3).all(0) & has
al = okc & (c3 >= 90).all(0)
print('3つとも90%以上', int(al.sum()), '日', {NAME[m]: round(mm(F1[m]['sf'], al), 1) for m in M3}, '観測', round(mm(o['sf'], al), 1))
for a in range(3):
    for b in range(a): mean_test(f'日ざし/{NAME[M3[a]]}−{NAME[M3[b]]}', s3[a] - s3[b], al, 10)
print('参考 それぞれが90%以上と出した日：日数・自分の日ざし・その日の観測')
for i, m in enumerate(M3):
    k = okc & (c3[i] >= 90); print(' ', NAME[m], int(k.sum()), round(mm(s3[i], k), 1), round(mm(o['sf'], k), 1), '｜雲10%未満', int((okc & (c3[i] < 10)).sum()), round(mm(s3[i], okc & (c3[i] < 10)), 1), round(mm(o['sf'], okc & (c3[i] < 10)), 1))
print('参考 日ざし 予報−観測'); [mean_test(f'  日ざし/{NAME[m]}/{q}', F1[m]['sf'] - o['sf'], okc & k, 10) for m in M3 for q, k in [('全部', has)] + [(GN[g], grp == g) for g in range(3)]]

print('\n## 問い2b 日ざし10ポイントあたりの最高（℃）、予報÷観測')
def slope(x, y, ok, w=None):
    X, Y = np.where(ok, x, 0), np.where(ok, y, 0)
    if w is None: return 10 * (X @ Y) / (X @ X)
    return 10 * (w @ (X * Y)) / (w @ (X * X))
for m in M3:
    for tag, oy in [('', o['max'])] + ([('・届き方をそろえた', TH[m]['max'])] if m in TH else []):
        ok = okc & np.isfinite(F1[m]['max']) & np.isfinite(oy)
        a, b, c, d = anom(F1[m]['sf'], ok), anom(F1[m]['max'], ok), anom(o['sf'], ok), anom(oy, ok); k = np.isfinite(a) & np.isfinite(b) & np.isfinite(c) & np.isfinite(d)
        f = lambda q, w=None: slope(a, b, q, w) / slope(c, d, q, w)
        show(f'つながり/{NAME[m]}{tag}', f(k), ci(f(k, W)), [f(k & (per == q)) for q in range(3)], int(k.sum()), 1, lambda e: e <= .8 or e >= 1.2, '{:.2f}', f'\t予報 {slope(a,b,k):.2f}℃ 観測 {slope(c,d,k):.2f}℃')

print('\n## 問い3 割れる前の日の開き（ふだんを1）')
def spread(F, k): return np.ptp(np.array([anom(F[m][k]) for m in M3]), 0)
s2 = spread(F2, 'max'); split = np.zeros(N, bool); norm = lambda x: x / np.array([np.nanmean(x[mon == g]) for g in range(12)])[mon]
for g in range(12):
    k = (mon == g) & np.isfinite(s2)
    if k.any(): split |= k & (s2 >= np.nanpercentile(s2[k], 80))
U, V = np.array([anom(F1[m]['u']) for m in M3]), np.array([anom(F1[m]['v']) for m in M3])
FE = {'気圧': spread(F1, 'p'), '昼の雲': spread(F1, 'cl'), '湿度': spread(F1, 'rh'), '気温': spread(F1, 'tm'),
      '風': np.max([np.hypot(U[a] - U[b], V[a] - V[b]) for a, b in ((0, 1), (0, 2), (1, 2))], 0)}
prev = lambda x: np.concatenate([[nan], x[:-1]])
print('割れた日', int(split.sum()), '開きの真ん中（割れた日・ふだん）', round(float(np.nanmedian(s2[split])), 2), round(float(np.nanmedian(s2[~split & np.isfinite(s2)])), 2))
r3 = np.nanmean([F2[m]['rain'] for m in M3], 0)
def ratio(x, ok, w=None):
    a, b = ok & split & np.isfinite(x), ok & ~split & np.isfinite(x) & np.isfinite(s2)
    if w is None: return x[a].mean() / x[b].mean()
    return (w[:, a] @ x[a] / w[:, a].sum(1)) / (w[:, b] @ x[b] / w[:, b].sum(1))
al1 = np.ones(N, bool)
for k, v in FE.items():
    x = prev(norm(v)); raw = prev(v); hi = np.zeros(N, bool)
    for g in range(12):
        q = (mon == g) & np.isfinite(x) & np.isfinite(s2)
        if q.any(): hi |= q & (x >= np.nanpercentile(x[q], 80))
    show(f'割れる前/{k}', ratio(x, al1), ci(ratio(x, al1, W)), [ratio(x, per == q) for q in range(3)], int((split & np.isfinite(x)).sum()), 1, lambda e: e >= 1.3, '{:.2f}',
         f'\t実際の開き 割れる前 {np.nanmean(raw[split]):.2f}・ふだん {np.nanmean(raw[~split]):.2f}\t開き上位20%の翌日が割れた {100*split[hi].mean():.0f}%\t雨の予報あり {ratio(x, r3 >= 1):.2f} なし {ratio(x, r3 < 1):.2f}')

print('\n## 問い4 4つとも同じ向き')
E = np.array([anom(F1[m]['max'] - o['max'], has) for m in M]); k4 = np.isfinite(E).all(0)
cal = 100 * np.nanmean([F1[m]['sf'] - o['sf'] for m in M3], 0)/100
for sg, nm in ((-1, '低すぎた'), (1, '高すぎた')):
    hit = k4 & (sg * E >= 1).all(0); ex = np.zeros(N); R = 2000
    I = [np.flatnonzero(k4 & (ym == g)) for g in np.unique(ym)]
    H = sg * E >= 1
    for i in I:
        if len(i): ex[i] = np.prod([H[a][i].mean() for a in range(4)])   # 並べ替えの期待値は、割合の積と同じ
    f = lambda q, w=None: hit[q].sum() / ex[q].sum() if w is None else (w[:, q] @ hit[q]) / (w[:, q] @ ex[q])
    show(f'{nm}/偶然との比', f(k4), ci(f(k4, W)), [f(k4 & (per == q)) for q in range(3)], int(k4.sum()), 1, lambda e: e >= 1.3, '{:.2f}', f'\t起きた {int(hit.sum())}日 偶然 {ex.sum():.1f}日')
    print('  季節ごとの日数', {SN[s]: int((hit & (sea == s)).sum()) for s in range(4)}, 'その日の日ざし 予報−観測', round(float(np.nanmean(cal[hit])), 1), 'ほかの日', round(float(np.nanmean(cal[k4 & ~hit])), 1))
    for g in range(3):
        q = k4 & (grp == g); f = lambda z, w=None: hit[q & z].mean() / hit[k4 & z].mean() if w is None else (w[:, q] @ hit[q] / w[:, q].sum(1)) / (w[:, k4] @ hit[k4] / w[:, k4].sum(1))
        show(f'{nm}/{GN[g]}', f(al1), ci(f(al1, W)), [f(per == p) for p in range(3)], int(q.sum()), 1, lambda e: e >= 1.3 or e <= 1 / 1.3, '{:.2f}', f'\t{int(hit[q].sum())}日・{100*hit[q].mean():.1f}%')

print('\n## 参考 雨の出し方（観測1mm以上の日の平均）')
q = has & (rain >= 1)
for n_, r in [('観測', O['rain'])] + [(NAME[m], raw1[m]['rain']) for m in M]:
    z = r[q & np.isfinite(r).all(1)]; print(' ', n_, len(z), '日 0.5mm以上の時間', round((z >= .5).sum(1).mean(), 1), 'いちばん強い1時間', round(z.max(1).mean(), 1), '合計', round(z.sum(1).mean(), 1))
