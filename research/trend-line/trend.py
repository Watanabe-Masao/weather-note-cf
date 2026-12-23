"""「傾向」の線の根拠を数える共通の部品（README の決め方どおり）。"""
import csv, math, os, random, sys
from collections import defaultdict
from datetime import date, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../one-degree"))
from count1 import D1, OBS, SEASONS, normals, r1, season, syear  # noqa: E402

LINE = 1.0                                             # ほぼ同じの線（WORD_BOUNDS.nearSame）
NAME, WAY = {"max": "最高", "min": "最低"}, {1: "上がり", -1: "下がり"}
SPANS, SUMS = range(2, 8), [x / 2 for x in range(2, 17)]
need = lambda n: math.ceil(0.6 * n)
NM = normals()
md = lambda d: f"{d.month:02d}-{d.day:02d}" if (d.month, d.day) != (2, 29) else "02-28"
ALL = range(2011, 2027)
random.seed(20261223)
DRAWS = {k: [[random.randrange(k) for _ in range(k)] for _ in range(2000)] for k in (5, 8, 10, 16)}


def edges(v):
    """後の日 → 差（見せる 0.1℃ にそろえる）。"""
    return {d: r1(x - v[d - D1]) for d, x in v.items() if d - D1 in v}


def reads(seg, S, sg, noback=True, moves=True, last=True):
    """つなぎの並び seg（古い → 新しい）が、向き sg の傾向か。seg に欠けは無い。"""
    x = [sg * e for e in seg]
    return (r1(sum(x)) >= S and (not last or x[-1] > 0) and (not noback or min(x) > -LINE)
            and (not moves or sum(e > 0 for e in x) >= need(len(x))))


def seg_of(e, d, n):
    s = [e.get(d - i * D1) for i in range(n - 1, -1, -1)]
    return None if None in s else s


def says(e, n, S, sg, **k):
    return {d for d in e if (s := seg_of(e, d, n)) and reads(s, S, sg, **k)}


def kept(v, d, n):
    """最後の日 d のあと 3 日の平均 − 始まりの日（d−n）の前 3 日の平均。端の 2 日は入れない。欠けがあれば None。"""
    a = [v.get(d + i * D1) for i in (1, 2, 3)]
    b = [v.get(d - (n + i) * D1) for i in (1, 2, 3)]
    return None if None in a + b else sum(a) / 3 - sum(b) / 3


def band(num, den, years):
    """年ごとの num・den から、割合と 90% の幅。"""
    h, m = [num.get(y, 0) for y in years], [den.get(y, 0) for y in years]
    if not sum(m):
        return None
    bs = sorted(sum(h[i] for i in w) / t for w in DRAWS[len(h)] if (t := sum(m[i] for i in w)))
    return sum(h) / sum(m), bs[int(len(bs) * .05)], bs[int(len(bs) * .95)], sum(m)


def share(days, ok, years):
    """days のうち ok(d) が真の割合（None は分母に入れない）。"""
    num, den = defaultdict(int), defaultdict(int)
    for d in days:
        if (x := ok(d)) is not None:
            den[syear(d)] += 1
            num[syear(d)] += x
    return band(num, den, years)


def remain(v, days, n, sg, years, line=LINE):
    return share(days, lambda d: None if (k := kept(v, d, n)) is None else sg * k >= line - 1e-9, years)


def shuffles(v, key, years, reps=200, seed=7):
    """平年を引いた残りを、同じ年・月の中で並べ替えた値を reps 通り。"""
    rnd = random.Random(seed)
    g = defaultdict(list)
    for d in v:
        if syear(d) in years:
            g[d.year, d.month].append(d)
    for _ in range(reps):
        out = {}
        for ds in g.values():
            x = [v[d] - NM[md(d)][key] for d in ds]
            rnd.shuffle(x)
            out.update({d: r1(a + NM[md(d)][key]) for d, a in zip(ds, x)})
        yield out


def verdict(b, ch, lo=2 / 3, hi=1 / 3):
    if b is None or b[3] < 30:
        return "決められない"
    if b[2] < lo or ch > hi:
        return "言えない"
    return "言える" if b[1] >= lo else "決められない"


pc = lambda b: "—" if b is None else f"{100 * b[0]:.0f}%（{100 * b[1]:.0f}〜{100 * b[2]:.0f}）"
