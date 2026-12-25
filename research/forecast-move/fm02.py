"""FM-02：何日前の予報が、そのあと何℃動いたか（季節ごと）。決め方と読み方は README.md の「ふだんの動き」。
使い方：python3 fm02.py <shiromatz の forecast の ZIP のフォルダ> <モデルの json のフォルダ（fm01.py が読む。ここの数には使わない）>
出力：shared/claims/moveUsual.ts の COUNTS と同じ並び（−3 以下・−2・−1・0・+1・+2・+3 以上の日数）と、2 つの期間ごとの「1℃ 以内」の割合。"""
import contextlib, io
from datetime import date, timedelta

with contextlib.redirect_stdout(io.StringIO()):
    from fm01 import FC

SEASONS = {"冬": (12, 1, 2), "春": (3, 4, 5), "夏": (6, 7, 8), "秋": (9, 10, 11)}
HALVES = [(date(2021, 11, 1), date(2024, 3, 31)), (date(2024, 4, 1), date(2026, 10, 31))]
END = {"max": 1, "min": 2}  # 最低は 2 日前まで：前日の最低は朝 0〜9 時で、量が違う


def moves(item, lead, months, span):
    out, t = [], span[0]
    while t <= span[1]:
        a, b = FC.get((t, lead), {}).get(item), FC.get((t, END[item]), {}).get(item)
        if t.month in months and a is not None and b is not None: out.append(int(b - a))
        t += timedelta(days=1)
    return out


for item in END:
    for lead in range(7, END[item], -1):
        for name, months in SEASONS.items():
            h = [moves(item, lead, months, s) for s in HALVES]
            row = [sum(max(-3, min(3, d)) == i for d in h[0] + h[1]) for i in range(-3, 4)]
            print(item, lead, name, row, sum(row), "1℃以内", *(f"{100 * sum(abs(d) <= 1 for d in x) / len(x):.0f}%" for x in h))
