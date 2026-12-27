"""海からの風が入った日の次の夜と、海面水温。使い方：python3 count.py h.csv area516.txt（決めは kimekata.md）"""
import csv
import datetime as dt
import sys

import numpy as np

DIRS = "北 北北東 北東 東北東 東 東南東 南東 南南東 南 南南西 南西 西南西 西 西北西 北西 北北西".split()
DEG = {n: i * 22.5 for i, n in enumerate(DIRS)}
FIRST, LAST = dt.date(2016, 1, 1), dt.date(2025, 12, 31)
COLD = {10, 11, 12, 1, 2, 3, 4}
DAY = dt.timedelta(days=1)


def num(text):
    try:
        return float(text)
    except ValueError:
        return None


def read_hours(path):
    out = {}
    with open(path) as f:
        for r in csv.DictReader(f):
            day = dt.date.fromisoformat(r["date"])
            if not FIRST <= day <= LAST:
                continue
            key = (day, int(r["time"]))
            assert key not in out, key
            bad = {m.split("=")[0] for m in r["marks"].split(";") if m}
            out[key] = {
                "temp": None if "temp" in bad else num(r["temp"]),
                "dew": None if "dew" in bad else num(r["dew"]),
                "rain": num(r["rain"]),
                "wind": num(r["wind"]),
                "dir": r["direction"],
            }
    return out


def read_sea(path):
    out = {}
    with open(path) as f:
        next(f)
        for line in f:
            y, m, d, _, flag, temp = (x.strip() for x in line.split(","))
            if flag == "R":
                out[dt.date(int(y), int(m), int(d))] = float(temp)
    return out


def from_sea(h):
    """海からの風か。風が読めない時刻は None"""
    if h is None or h["wind"] is None or h["dir"] not in DEG:
        # 静穏は向きが無い＝海からの風ではない
        return False if h is not None and h["dir"] == "静穏" else None
    return h["wind"] >= 1 and 135 <= DEG[h["dir"]] <= 225


def build(hours, sea):
    daily = {}
    day = FIRST
    while day <= LAST:
        t = [hours.get((day, h), {}).get("temp") for h in range(1, 25)]
        daily[day] = None if None in t else sum(t) / 24
        day += DAY
    rows, lost = [], {}
    day = FIRST + 9 * DAY
    while day <= LAST:
        prev = day - DAY
        night = [hours.get((prev, h)) for h in range(21, 25)] + [hours.get((day, h)) for h in range(1, 7)]
        noon = [hours.get((prev, h)) for h in range(12, 19)]
        before = [daily[day - k * DAY] for k in range(3, 10)]
        t = [h and h["temp"] for h in night]
        dew = [h and h["dew"] for h in night[4:]]
        wind = [from_sea(h) for h in noon]
        s = {k: sea.get(day - k * DAY) for k in (2, 3, 7)}
        eve = hours.get((prev, 18), {}).get("temp")
        why = ("気温" if None in t else "露点" if None in dew else "風" if None in wind
               else "前の週" if None in before else "海" if None in s.values() else "18時" if eve is None else None)
        if why:
            lost[why] = lost.get(why, 0) + 1
        else:
            wet = any((h["rain"] or 0) > 0 for h in noon + night)
            rows.append(dict(day=day, tmin=min(t), dew=sum(dew) / 6, drop=eve - min(t), n=sum(wind),
                             before=sum(before) / 7, wet=wet, **{f"s{k}": v for k, v in s.items()}))
        day += DAY
    return rows, lost


def half(d):
    return dt.date(2021, 12, 31) >= d


def winter(d):
    return d.year if d.month >= 7 else d.year - 1


def design(rows, need=4, lag="s2", air=True, sea=None):
    """列の最後の2つが、海からの風の日の傾きと、ほかの日の傾き"""
    X = []
    for i, r in enumerate(rows):
        a = 2 * np.pi * (r["day"].timetuple().tm_yday - 1) / 365.25
        base = [1.0, (r["day"] - dt.date(2021, 1, 1)).days / 3652.5]
        for k in (1, 2, 3):
            base += [np.sin(k * a), np.cos(k * a)]
        if air:
            base.append((r["before"] - 12) / 10)
        g = 1.0 if r["n"] >= need else 0.0
        s = (r[lag] if sea is None else sea[i]) - 20
        X.append([g * b for b in base] + [(1 - g) * b for b in base] + [g * s, (1 - g) * s])
    return np.array(X)


def fit(X, y):
    return np.linalg.lstsq(X, y, rcond=None)[0][-2:]


def boot(rows, X, y, n=4000, seed=20261228):
    ids = {}
    for i, r in enumerate(rows):
        ids.setdefault((r["day"].year, r["day"].month), []).append(i)
    A = np.array([X[v].T @ X[v] for v in ids.values()])
    B = np.array([X[v].T @ y[v] for v in ids.values()])
    rng = np.random.default_rng(seed)
    out = []
    for _ in range(n):
        w = np.bincount(rng.integers(0, len(A), len(A)), minlength=len(A)).astype(float)
        out.append(np.linalg.lstsq(np.tensordot(w, A, 1), w @ B, rcond=None)[0][-2:])
    out = np.array(out)
    return np.column_stack([out, out[:, 0] - out[:, 1]])


def band(v):
    lo, hi = np.percentile(v, [1.25, 98.75])
    return lo, hi


def line(name, rows, what, **kw):
    X, y = design(rows, **kw), np.array([r[what] for r in rows])
    a, b = fit(X, y)
    bs = boot(rows, X, y)
    cells = [f"{v:+.2f}（{lo:+.2f}〜{hi:+.2f}）" for v, (lo, hi) in zip((a, b, a - b), map(band, bs.T))]
    g = sum(r["n"] >= kw.get("need", 4) for r in rows)
    print(f"{name}｜海からの風 {g}日 {cells[0]}｜ほか {len(rows) - g}日 {cells[1]}｜差 {cells[2]}")
    return a, a - b, band(bs[:, 0]), band(bs[:, 2])


def judge(rows, what):
    a, d, (lo, hi), (dlo, _) = line("全部", rows, what)
    parts = [line(n, [r for r in rows if half(r["day"]) == h], what) for n, h in (("前半2016〜21", True), ("後半2022〜25", False))]
    loo = []
    for w in sorted({winter(r["day"]) for r in rows}):
        q = [r for r in rows if winter(r["day"]) != w]
        loo.append(fit(design(q), np.array([r[what] for r in q]))[0])
    print(f"冬を1つずつ抜く：{min(loo):+.2f}〜{max(loo):+.2f}")
    if a >= 0.2 and lo > 0 and all(p[0] > 0 for p in parts) and min(loo) > 0:
        print("判定：成り立つ")
    elif hi < 0.2:
        print("判定：成り立たない")
    else:
        print("判定：決められない")
    print("海からの風の日に、とくに：", "言える" if dlo > 0 and all(p[1] > 0 for p in parts) else "言えない")


def main():
    hours, sea = read_hours(sys.argv[1]), read_sea(sys.argv[2])
    every, lost = build(hours, sea)
    rows = [r for r in every if r["day"].month in COLD]
    print(f"使えた夜 {len(every)}（10〜4月 {len(rows)}）、使えなかった夜 {lost}")
    print("数は、海面水温が1℃高いときの差（℃）。かっこは97.5%の幅")
    for what, name in (("tmin", "主1 夜の最低気温"), ("dew", "主2 明け方の露点")):
        print(f"\n■ {name}")
        judge(rows, what)
        print("（参考）")
        line("前の週の気温をそろえない", rows, what, air=False)
        line("海は3日前", rows, what, lag="s3")
        line("海は7日前", rows, what, lag="s7")
        line("海からの風5つ以上", rows, what, need=5)
        line("雨の日を除く", [r for r in rows if not r["wet"]], what)
        line("一年の全部", every, what)
        fake = []
        for k in range(1, 10):
            other = []
            for r in rows:
                d = r["day"] - 2 * DAY
                year = 2016 + (d.year - 2016 + k) % 10
                other.append(sea[dt.date(year, d.month, min(d.day, 28) if d.month == 2 else d.day)])
            fake.append(fit(design(rows, sea=other), np.array([r[what] for r in rows]))[0])
        print("別の年の海に替える（海からの風の日）：", " ".join(f"{v:+.2f}" for v in sorted(fake)))
    print("\n■ 参考 夜の下がり幅（前日18時−夜の最低。マイナス＝冷え込みが弱い）")
    line("全部", rows, "drop")


if __name__ == "__main__":
    main()
