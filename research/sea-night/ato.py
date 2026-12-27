"""答えを見たあとに足した確かめ（合否に使わない）。海の値と同じ2日前の、陸の気温（一日の平均）もそろえる。使い方は count.py と同じ"""
import datetime as dt
import sys

import numpy as np

import count as c


def main():
    hours, sea = c.read_hours(sys.argv[1]), c.read_sea(sys.argv[2])
    rows = [r for r in c.build(hours, sea)[0] if r["day"].month in c.COLD]
    air = []
    for r in rows:
        t = [hours.get((r["day"] - dt.timedelta(days=2), h), {}).get("temp") for h in range(1, 25)]
        air.append(None if None in t else sum(t) / 24)
    keep = [i for i, a in enumerate(air) if a is not None]
    rows, air = [rows[i] for i in keep], np.array([air[i] for i in keep])
    g = np.array([r["n"] >= 4 for r in rows], float)
    for what, name in (("tmin", "夜の最低気温"), ("dew", "明け方の露点")):
        X = c.design(rows)
        X = np.column_stack([g * (air - 12) / 10, (1 - g) * (air - 12) / 10, X])
        y = np.array([r[what] for r in rows])
        a, b = c.fit(X, y)
        bs = c.boot(rows, X, y)
        (l1, h1), (l2, h2) = c.band(bs[:, 0]), c.band(bs[:, 1])
        print(f"{name}｜海からの風 {int(g.sum())}日 {a:+.2f}（{l1:+.2f}〜{h1:+.2f}）｜ほか {int((1 - g).sum())}日 {b:+.2f}（{l2:+.2f}〜{h2:+.2f}）")


if __name__ == "__main__":
    main()
