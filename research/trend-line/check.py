"""検算：numpy の配列で、別の組み方で主な数を数え直す（trend.py を読まない）。使い方：python3 check.py"""
import csv, datetime as dt, os
import numpy as np

H = os.path.dirname(os.path.abspath(__file__))
R = list(csv.DictReader(open(os.path.join(H, "../one-degree/data/kochi_47893_maxmin_2010-12_2026-11.csv"))))
d0 = dt.date(2010, 12, 1)
assert all(dt.date.fromisoformat(r["date"]) == d0 + dt.timedelta(i) for i, r in enumerate(R))
rng = np.random.default_rng(1)
for key in ("max", "min"):
    t = np.array([np.nan if "]" in r["q_" + key] else round(float(r[key]) * 10) for r in R])     # 0.1℃ を整数で持つ
    ym = np.array([int(r["date"][:4]) * 12 + int(r["date"][5:7]) for r in R])
    nm = {r["md"]: float(r[key]) * 10 for r in csv.DictReader(open(os.path.join(H, "../standing-normal/data/kochi_normals_1991-2020.csv")))}
    base = np.array([nm[r["date"][5:].replace("02-29", "02-28")] for r in R])

    def hit(x, n, S, sg):
        w = np.lib.stride_tricks.sliding_window_view(sg * x, n + 1)            # 値 n+1 日分
        g = np.diff(w, axis=1)
        with np.errstate(invalid="ignore"):
            return ((w[:, -1] - w[:, 0] >= S * 10) & (g[:, -1] > 0) & (g > -10).all(1) & ((g > 0).sum(1) >= -(-6 * n // 10))) & ~np.isnan(w).any(1)

    for n, S in ((5, 2), (6, 2), (5, 6)):
        for sg in (1, -1):
            h = np.flatnonzero(hit(t, n, S, sg))                               # 始まりの日の番号
            q = h[(h >= 3) & (h + n + 3 < len(t))]
            k = sg * (sum(t[q + n + i] for i in (1, 2, 3)) - sum(t[q - i] for i in (1, 2, 3)))
            k = k[~np.isnan(k)]
            c = []
            for _ in range(200):
                x = t - base
                for m in np.unique(ym):
                    i = np.flatnonzero((ym == m) & ~np.isnan(x)); x[i] = rng.permutation(x[i])
                c.append(hit(np.floor(x + base + .5), n, S, sg).sum())
            print(key, f"つなぎ {n}・{S}℃", "上" if sg > 0 else "下", f"出る日 {len(h)}、残る {100 * np.mean(k >= 30):.1f}%（{len(k)} 日）、偶然 {100 * np.mean(c) / len(h):.0f}%")
