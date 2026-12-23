# 傾向の読み方の候補 A・B・C と、1℃ 以上の連続の回数ごとに、出る日の割合を数える（高知 47893 の日最高）。
# 使い方：python3 research/flow-trend/count.py > research/flow-trend/out.md（材料は research/one-degree/data、ネットワークは使わない）
import csv
import os
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "one-degree", "data", "kochi_47893_maxmin_2010-12_2026-11.csv")
rows = list(csv.DictReader(open(SRC, encoding="utf-8")))
v = [float(r["max"]) if r["max"] else None for r in rows]
d = [None] + [(round(b - a, 1) if a is not None and b is not None else None) for a, b in zip(v, v[1:])]
START = 8  # 5 つのつなぎと 3 日平均がそろう所から
days = range(START, len(d))
N = len(days)
LINE = 1.0


def run(i, s):
    n, j = 0, i
    while j >= 1 and d[j] is not None and d[j] * s >= LINE and n < 7:
        n += 1
        j -= 1
    return n


def trend_a(i):  # shared/claims/dayFlow.ts flowTrendOf と同じ（上がり）
    seg = d[i - 4 : i + 1]
    if any(x is None for x in seg):
        return False
    return all(x > -LINE for x in seg) and round(sum(seg), 1) >= 2 and sum(1 for x in seg if x > 0) >= 3 and seg[-1] > 0


def trend_b(i):
    seg = d[i - 4 : i + 1]
    if any(x is None for x in seg) or v[i] is None or v[i - 5] is None:
        return False
    return round(v[i] - v[i - 5], 1) >= 2 and all(x > -LINE for x in seg)


def trend_c(i):
    ma = []
    for k in range(i - 3, i + 1):
        s = v[k - 2 : k + 1]
        if any(x is None for x in s):
            return False
        ma.append(sum(s) / 3)
    return all(b > a for a, b in zip(ma, ma[1:]))


def pct(k):
    return f"{k} 日（{k / N * 100:.1f}%、30 日あたり {k / N * 30:.1f} 回）"


print(f"材料：{os.path.basename(SRC)}、{rows[START]['date']}〜{rows[-1]['date']} の {N} 日\n")
print("## 傾向の候補（上がり）\n")
print("| 候補 | 出る日 | そのうち 1℃ 以上の上がりが 2 回以上続いていない日 |\n|---|---|---|")
for name, f in [
    ("A 5 つのつなぎで 1℃ 以上の下がりなし・合計 2℃ 以上・上がり 3 つ以上・最後も上がり", trend_a),
    ("B 5 日前より 2℃ 以上高い・1℃ 以上の下がりなし", trend_b),
    ("C 3 日平均が 3 回続けて上がる", trend_c),
]:
    tot = sum(1 for i in days if f(i))
    only = sum(1 for i in days if f(i) and run(i, 1) < 2)
    print(f"| {name} | {pct(tot)} | {pct(only)} |")
print("\n## 1℃ 以上の連続が、その日までに何回続いたか\n")
print("| 回数 | 上がり | 下がり |\n|---|---|---|")
cu = Counter(run(i, 1) for i in days)
cd = Counter(run(i, -1) for i in days)
for k in range(1, 6):
    print(f"| {k} | {pct(cu[k])} | {pct(cd[k])} |")
