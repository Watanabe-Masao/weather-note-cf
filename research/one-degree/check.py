"""確かめ：主な数を、別の組み方（文字列の並び・numpy・別の読み方）でもう一度数える。使い方：python3 check.py <shiromatz の forecast フォルダ>"""
import csv, io, re, sys, zipfile, os
import numpy as np
R = list(csv.DictReader(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "data/kochi_47893_maxmin_2010-12_2026-11.csv"))))
D = np.array([r["date"] for r in R], "datetime64[D]")
assert (np.diff(D) == np.timedelta64(1, "D")).all()
mon = np.array([int(r["date"][5:7]) for r in R])
S = {"冬": (12, 1, 2), "春": (3, 4, 5), "夏": (6, 7, 8), "秋": (9, 10, 11)}
X = {k: np.array([np.nan if "]" in r["q_" + k] else round(float(r[k]) * 10) for r in R]) for k in ("max", "min")}  # 0.1℃ 単位の整数
per30 = lambda hit, base: 30 * hit.sum() / base.sum()
for k, x in X.items():
    d = np.diff(x)                                   # d[i] は i+1 日目の差
    ok = ~np.isnan(d); m = mon[1:]
    print(k, "A +1/-1/+5", {s: [round(per30(ok & np.isin(m, v) & c, ok & np.isin(m, v)), 2) for c in (d >= 10, d <= -10, d >= 50)] for s, v in S.items()})
    for lab, up, dn in (("線0", d > 0, d < 0), ("線1", d >= 10, d <= -10)):
        for w, a in (("上", up), ("下", dn)):
            t = "".join("?" if not o else "U" if b else "." for o, b in zip(ok, a))
            for N in (2, 3, 4):                      # ちょうど N 回目に届いた所を正規表現で探す
                e = [z.end() - 1 for z in re.finditer(r"(?<=\.)U{%d}" % N, t)]
                h = np.zeros(len(d), bool); h[e] = True
                print("  B", lab, w, N, {s: round(per30(h & np.isin(m, v), ok & np.isin(m, v)), 2) for s, v in S.items()})
    f = np.floor(x / 10 + .5) * 10; df = np.diff(f)
    c = lambda z: np.where(np.abs(z) < 10, 0, np.sign(z))
    r2 = f[1:] - x[:-1]
    print("  2a R1", round(100 * (c(df) != c(d))[ok].mean(), 1), "R2", round(100 * (c(r2) != c(d))[ok].mean(), 1))
# C2：last-year-max の数（年 20.5・10.6、2021-11〜2026-10）と同じ期間で照らす
x, idx = X["max"], {str(a): i for i, a in enumerate(D)}
hi = lo = n = 0
for i, a in enumerate(D):
    if not (np.datetime64("2021-11-01") <= a <= np.datetime64("2026-10-31")) or str(a)[5:] == "02-29": continue
    j = idx.get(f"{int(str(a)[:4]) - 1}{str(a)[4:]}")
    if j is None or j < 15 or D[j - 15] < np.datetime64("2021-11-01") or np.isnan(x[j - 15:j + 16]).any(): continue
    n += 1; hi += x[i] > x[j - 15:j + 16].max(); lo += x[i] < x[j - 15:j + 16].min()
print("C2 照らし", n, "年あたり 上", round(365.25 * hi / n, 1), "下", round(365.25 * lo / n, 1))
# 名目：独立な値を並べ替えたとき
g = np.random.default_rng(1).random(2_000_000); u = np.diff(g) > 0
for N in (2, 3, 4):
    w = ~u[: len(u) - N]
    for i in range(1, N + 1): w = w & u[i: len(u) - N + i]
    print("名目", N, round(30 * w.mean(), 2))
# 予報：fs03.py の読み方（1 日前、いちばん遅い発表）の誤差と、5 時の今日の最高
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../forecast-source"))
rows = []
for fn in sorted(os.listdir(sys.argv[1])):
    z = zipfile.ZipFile(os.path.join(sys.argv[1], fn)); nm = [a for a in z.namelist() if "_390000" in a]
    b = z.read(nm[0]) if nm else None
    if b is None or nm[0].endswith(".zip"):
        inner = nm[0] if nm else [a for a in z.namelist() if a.endswith(".zip")][0]
        y = zipfile.ZipFile(io.BytesIO(z.read(inner))); b = y.read([a for a in y.namelist() if "_390000" in a][0])
    head, *ls = b.decode("utf-8-sig").splitlines()
    h = head.split(","); t = h.index("temps" if "temps" in h else "temp")
    for r in csv.reader(ls):
        if "高知" in r and r[t]: rows.append((r[1], r[2], int(r[t])))
for lab, hh, h2, off, k in (("今日の最高 5 時", "05:00", "09", 0, "max"), ("明日の最高 5 時", "05:00", "09", 1, "max"), ("明日の最低 17 時", "17:00", "00", 1, "min"), ("明日の最高 17 時", "17:00", "09", 1, "max")):
    fc = {}
    for a, b, v in rows:
        if a[11:16] == hh and b[11:13] == h2 and np.datetime64(b[:10]) - np.datetime64(a[:10]) == np.timedelta64(off, "D"): fc[b[:10]] = v
    j = np.array([idx[q] for q in fc if q in idx]); v = np.array([fc[q] * 10 for q in fc if q in idx]); e = (v - X[k][j]) / 10
    s = f"誤差 平均 {np.nanmean(e):+.2f}・絶対値の平均 {np.nanmean(abs(e)):.2f}"
    if lab in ("今日の最高 5 時", "明日の最低 17 時"):
        p = X[k][j - 1]; q = j > 0; sh = v - np.floor(p / 10 + .5) * 10; tr = X[k][j] - p
        c = lambda z: np.where(np.abs(z) < 10, 0, np.sign(z)); good = ~np.isnan(tr) & (D[j] <= np.datetime64("2026-11-30"))
        s += f"・向きの食い違い {100 * (c(sh) != c(tr))[good].mean():.1f}%（{good.sum()}）"
        for g in (10, 20, -10, -20):
            w = good & (sh == g); s += f"・{g // 10:+d}℃ で同じ向きに 1℃ 以上 {100 * (np.sign(g) * tr[w] >= 10).mean():.0f}%"
            for lb, ph in (("前", D[j] < np.datetime64("2024-05-16")), ("後", D[j] >= np.datetime64("2024-05-16"))):
                s += f" {lb}{100 * (np.sign(g) * tr[w & ph] >= 10).mean():.0f}"
    print(lab, len(j), s)
