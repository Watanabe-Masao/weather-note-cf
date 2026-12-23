"""問い 1：同じ 1℃ が、場面と時季でどれだけよくあることか。使い方：python3 count1.py > out1.md（README の決め方どおり）"""
import csv, os, random
from collections import defaultdict
from datetime import date, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
D1 = timedelta(1)
SEASONS = ["冬", "春", "夏", "秋"]
season = lambda d: SEASONS[d.month % 12 // 3]
syear = lambda d: d.year + (d.month == 12)          # 季節の年（冬は 1・2 月の年）
r1 = lambda x: round(x, 1)
trials = 0


def load():
    s = {"max": {}, "min": {}}
    for r in csv.DictReader(open(os.path.join(HERE, "data/kochi_47893_maxmin_2010-12_2026-11.csv"))):
        for k in s:
            if "]" not in r["q_" + k]:              # 資料不足は使わない（準正常は使う）
                s[k][date.fromisoformat(r["date"])] = float(r[k])
    return s


OBS = load()
YEARS = range(2011, 2027)
random.seed(20261223)
DRAWS = [[random.randrange(16) for _ in range(16)] for _ in range(2000)]


def rate(hits, days, years=YEARS):
    """hits・days：季節の年ごとの回数・日数。30 日あたりの回数と、年ごと引き直しの 90% の幅。"""
    h, n = [hits.get(y, 0) for y in years], [days.get(y, 0) for y in years]
    if not sum(n):
        return None
    p = 30 * sum(h) / sum(n)
    k = len(h)
    bs = sorted(30 * sum(h[i % k] for i in w[:k]) / max(1, sum(n[i % k] for i in w[:k])) for w in DRAWS) if k == 16 else [p]
    return p, bs[int(len(bs) * .05)], bs[int(len(bs) * .95)], sum(h)


def verdict(lo, hi):
    return "貴重" if hi <= 1 else "貴重ではない" if lo > 1 else "決められない"


def table(title, events, base):
    """events：{行の名前: 日の集まり}、base：分母の日の集まり。季節ごとに 1 マス。"""
    global trials
    print(f"\n### {title}\n\n| | " + " | ".join(SEASONS) + " |\n|---|" + "---|" * 4)
    for name, ev in events.items():
        cells = []
        for s in SEASONS:
            n, h = defaultdict(int), defaultdict(int)
            for d in base:
                if season(d) == s:
                    n[syear(d)] += 1
                    h[syear(d)] += d in ev
            if not n:
                cells.append("—"); continue
            trials += 1
            p, lo, hi, c = rate(h, n)
            a, b = rate(h, n, range(2011, 2019))[0], rate(h, n, range(2019, 2027))[0]
            cells.append(f"{p:.2f}（{lo:.2f}〜{hi:.2f}）{verdict(lo, hi)}・前{a:.2f} 後{b:.2f}・{c}回")
        print(f"| {name} | " + " | ".join(cells) + " |")


def diffs(v):
    return {d: r1(v[d] - v[d - D1]) for d in v if d - D1 in v}


def runs(df, sign, ok, N):
    """同じ向きの差が線を越えて、ちょうど N 回続いたところに届いた日。始まりの前の差が欠けていれば数えない。"""
    out = set()
    for d in df:
        k, x = 0, d
        while x in df and ok(sign * df[x]):
            k, x = k + 1, x - D1
            if k > N:
                break
        if k == N and x in df:
            out.add(d)
    return out


def normals():
    out = {}
    for r in csv.DictReader(open(os.path.join(HERE, "../standing-normal/data/kochi_normals_1991-2020.csv"))):
        out[r["md"]] = {k: float(r[k]) for k in ("max", "min")}
    return out


if __name__ == "__main__":
    NM = normals()
    md = lambda d: f"{d.month:02d}-{d.day:02d}" if (d.month, d.day) != (2, 29) else "02-28"
    for key, name in (("max", "最高"), ("min", "最低")):
        v = OBS[key]
        df = diffs(v)
        print(f"\n## {name}気温\n\n差のある日 {len(df)}")
        print("\n| 前の日との差（絶対値） | 25% | 50% | 75% | 90% | 1.0℃ 未満の割合 | ちょうど 0 |\n|---|---|---|---|---|---|---|")
        for s in SEASONS + ["全部"]:
            a = sorted(abs(x) for d, x in df.items() if s in ("全部", season(d)))
            q = lambda p: a[round((len(a) - 1) * p)]
            print(f"| {s} | {q(.25)} | {q(.5)} | {q(.75)} | {q(.9)} | {100 * sum(x < 1 for x in a) / len(a):.0f}% | {100 * sum(x == 0 for x in a) / len(a):.1f}% |")
        ev = {}
        for k in (1, 2, 3, 4, 5, 6, 7, 8):
            ev[f"+{k}℃ 以上"] = {d for d, x in df.items() if x >= k}
            ev[f"−{k}℃ 以下"] = {d for d, x in df.items() if x <= -k}
        table(f"場面 A：1 日の差（{name}）", ev, df)
        print(f"\n貴重になる差（{name}、前半 8 年で選び、後半 8 年で見る。0.5 刻み）\n")
        for sg, w in ((1, "上がる"), (-1, "下がる")):
            for s in SEASONS:
                f = {h: [sg * x for d, x in df.items() if season(d) == s and (syear(d) < 2019) == (h == 0)] for h in (0, 1)}
                rt = lambda h, k: 30 * sum(x >= k for x in f[h]) / len(f[h])
                k = next(k / 2 for k in range(1, 40) if rt(0, k / 2) <= 1)
                print(f"- {w}・{s}：{k}℃（前半 {rt(0, k):.2f} → 後半 {rt(1, k):.2f} 回）")
        base = {d for d in df}
        for tag, dd in (("そのまま", df), ("平年の傾きを引いた値", {d: x - (NM[md(d + 15 * D1)][key] - NM[md(d - 15 * D1)][key]) / 30 for d, x in df.items()})):
            ev = {}
            for en, ok in (("0 より大きい", lambda x: x > 1e-9), ("1℃ 以上", lambda x: x >= 1), ("2℃ 以上", lambda x: x >= 2)):
                for sg, w in ((1, "上がり"), (-1, "下がり")):
                    for N in (2, 3, 4):
                        if tag == "そのまま" or en == "0 より大きい":
                            ev[f"{en}の{w} {N} 回（{N + 1} 日間）"] = runs(dd, sg, ok, N)
            table(f"場面 B：続き（{name}、{tag}。名目は線 0 で 2 回 3.75・3 回 1.00・4 回 0.21）", ev, base)
        # 場面 C
        ev, b1, b2, b3 = defaultdict(set), set(), set(), set()
        yr = defaultdict(list)
        for d, x in v.items():
            yr[d.year].append(x)
        for d, x in v.items():
            if d.year - 1 >= 2011:
                b1.add(d)
                hi, lo = max(yr[d.year - 1]), min(yr[d.year - 1])
                for m, w in ((0.1, "越えた"), (1.0, "1℃ 以上越えた")):
                    if r1(x - hi) >= m: ev["C1 去年のいちばん高い日を" + w].add(d)
                    if r1(lo - x) >= m: ev["C1 去年のいちばん低い日を下に" + w].add(d)
            try: c = d.replace(year=d.year - 1)
            except ValueError: c = date(d.year - 1, 2, 28)
            w31 = [v.get(c + i * D1) for i in range(-15, 16)]
            if None not in w31:
                b2.add(d)
                for m, w in ((0.1, "越えた"), (1.0, "1℃ 以上越えた")):
                    if r1(x - max(w31)) >= m: ev["C2 去年の前後 15 日のいちばん高い日を" + w].add(d)
                    if r1(min(w31) - x) >= m: ev["C2 去年の前後 15 日のいちばん低い日を下に" + w].add(d)
            s0 = date(d.year - (d.month < 3), {0: 12, 1: 3, 2: 6, 3: 9}[d.month % 12 // 3], 1)
            sofar = [v.get(s0 + i * D1) for i in range((d - s0).days)]
            if len(sofar) >= 14 and None not in sofar:
                b3.add(d)
                for m, w in ((0.1, "越えた"), (1.0, "1℃ 以上越えた")):
                    if r1(x - max(sofar)) >= m: ev["C3 その季節のこれまででいちばん高い日を" + w].add(d)
                    if r1(min(sofar) - x) >= m: ev["C3 その季節のこれまででいちばん低い日を下に" + w].add(d)
        for c, b in (("C1", b1), ("C2", b2), ("C3", b3)):
            table(f"場面 {c}（{name}、比べた日 {len(b)}）", {k: e for k, e in sorted(ev.items()) if k.startswith(c)}, b)
        print(f"\nC1 を年で数える（{name}、年ごとの表。資料不足の印の年も、出た値までで使う）\n")
        A = {int(r["year"]): r for r in csv.DictReader(open(os.path.join(HERE, "data/kochi_47893_annual.csv")))}
        for lab, a, b in (("2004〜2026 年", 2004, 2026), ("1887〜2026 年（参考）", 1887, 2026)):
            for k, sg, w in (("max", 1, "いちばん高い最高が去年を"), ("min", -1, "いちばん低い最低が去年を下に")):
                if k != key: continue
                x = [r1(sg * (float(A[y][k]) - float(A[y - 1][k]))) for y in range(a, b + 1) if y in A and y - 1 in A and A[y][k] and A[y - 1][k]]
                print(f"- {lab}：{w}越えた年 {sum(i > 0 for i in x)}／{len(x)}、1℃ 以上越えた年 {sum(i >= 1 for i in x)}／{len(x)}")
    print(f"\n判定したマスの数：{trials}")
