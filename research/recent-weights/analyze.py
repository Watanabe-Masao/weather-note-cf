# ui-14「ここ5年」の重みの比べ（research/recent-weights）。
# 入力：data/kochi_47893_daily_*.csv（fetch.ts が作る。アプリと同じ読み方）。
# 集計の条件は #677 の recentCompare と同じにする：
#   - 比べる日は終わった日だけ（ここでは過去の月・年なので全部の日）。2/29 は比べる日から外す。
#   - 項目ごとに、日がそろった年だけを使う（その項目に値があり、資料不足でない日が全部そろう）。0mm・0時間はそろった値。
#   - 準正常「)」は使う（DS-10）。3年未満なら出さない。
#   - 値：気温は平均、雨・日照は合計。差は表示の桁で丸めた値どうし（気温 0.1、雨・日照 1）。
#   - 言葉：幅（使えた年のいちばん低い〜高い）の中か外か。外なら「どの年より」。差の向き（多い・少ない）。
# 3方式：単純平均 1・1・1・1・1／4・4・3・2・2／5・4・3・2・1（今）。重みは k＝1（去年）〜5（5年前）。
#   python3 analyze.py data/kochi_47893_daily_2010-01_2026-11.csv > out/report.md
#   python3 analyze.py data/kochi_47893_daily_2010-01_2026-11.csv --slide >> out/report.md
import csv, math, statistics as st, sys, collections, datetime as dt

W = {"単純平均": [1, 1, 1, 1, 1], "4・4・3・2・2": [4, 4, 3, 2, 2], "5・4・3・2・1（今）": [5, 4, 3, 2, 1]}
NOW = "5・4・3・2・1（今）"
ITEMS = {"temp": ("気温", 0.1, "℃", "高い", "低い"), "rain": ("雨", 1, "mm", "多い", "少ない"), "sun": ("日照", 1, "時間", "多い", "少ない")}
MIN_YEARS = 3
def rnd(v, step):  # Math.round と同じ（.5 は上へ）
    return math.floor(v / step + 0.5) * step

def load(path):
    days = {}
    for r in csv.DictReader(open(path, encoding="utf-8")):
        d = r["date"]
        days[d] = {}
        for k in ITEMS:
            v, q = r[k], r["q_" + k]
            days[d][k] = None if v == "" or q == "insufficient" else float(v)
    return days

def period_days(y, m):  # m=0 は年。2/29 を外す
    if m == 0:
        d0, d1 = dt.date(y, 1, 1), dt.date(y, 12, 31)
    else:
        d0 = dt.date(y, m, 1); d1 = (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(1))
    out = []; d = d0
    while d <= d1:
        if not (d.month == 2 and d.day == 29): out.append(d)
        d += dt.timedelta(1)
    return out

def value(days, y, m, k):
    ds = period_days(y, m); vs = []
    for d in ds:
        r = days.get(d.isoformat())
        if r is None or r[k] is None: return None
        vs.append(r[k])
    return sum(vs) / len(vs) if k == "temp" else sum(vs)

def recent(vals, w):  # vals[k-1]
    ys = [(wk, v) for wk, v in zip(w, vals) if v is not None]
    if len(ys) < MIN_YEARS: return None
    sw = sum(a for a, _ in ys)
    return sum(a * v for a, v in ys) / sw, min(v for _, v in ys), max(v for _, v in ys), len(ys)

def main(path):
    days = load(path)
    years = sorted({int(d[:4]) for d in days})
    out = []
    P = out.append
    P(f"データ：{path}（{len(days)} 日、{years[0]}〜{years[-1]}）\n")
    cases = []  # 1つの対象（年・月・項目）ごと
    for Y in range(2016, 2026 + 1):
        for m in list(range(1, 13)) + [0]:
            if Y == 2026 and (m == 0 or m == 12): continue
            for k in ITEMS:
                a = value(days, Y, m, k)
                if a is None: continue
                vals = [value(days, Y - i, m, k) for i in range(1, 6)]
                c = {"Y": Y, "m": m, "k": k, "a": a, "vals": vals, "r": {}}
                for name, w in W.items():
                    c["r"][name] = recent(vals, w)
                if all(c["r"].values()): cases.append(c)
    step = lambda k: ITEMS[k][1]
    def diff(c, name):
        k = c["k"]; r = c["r"][name][0]
        return rnd(rnd(c["a"], step(k)) - rnd(r, step(k)), step(k))
    def sign(x): return 0 if abs(x) < 1e-9 else (1 if x > 0 else -1)
    def place(c, name):
        k = c["k"]; s = step(k); _, lo, hi, _ = c["r"][name]
        a = rnd(c["a"], s)
        return "above" if a > rnd(hi, s) else "below" if a < rnd(lo, s) else "in"

    sel = [c for c in cases if c["Y"] <= 2025]
    P("## 1. 対象（2016〜2025 年の各月と各年）")
    cnt = collections.Counter((c["k"], c["m"] == 0) for c in sel)
    P("| 項目 | 月の数 | 年の数 |"); P("|---|---|---|")
    for k in ITEMS: P(f"| {ITEMS[k][0]} | {cnt[(k, False)]} | {cnt[(k, True)]} |")

    P("\n## 2. 画面に出る差の動き（今の 5・4・3・2・1 と比べて）")
    P("「差」は「ここ5年との差」（表示の桁で丸めた値どうし）。幅の中・外（どの年より）は重みで変わらない（使えた年の最小〜最大で決まる）。")
    BIG = {"temp": 0.5, "rain": 12, "sun": 12}
    P("| 項目 | 月／年 | 方式 | 差の動き 中央値 | 90%点 | 最大 | 動きが大きい（気温 0.5℃・雨 12mm・日照 12時間 以上） | 向き（多い・少ない／高い・低い）が入れ替わる | うち差が ±0 をまたぐだけ |"); P("|---|---|---|---|---|---|---|---|---|")
    for k in ITEMS:
      for yr in (False, True):
        cs = [c for c in sel if c["k"] == k and (c["m"] == 0) == yr]
        for name in W:
            if name == NOW: continue
            mv = sorted(abs(diff(c, name) - diff(c, NOW)) for c in cs)
            flip = [c for c in cs if sign(diff(c, name)) != sign(diff(c, NOW))]
            zero = [c for c in flip if sign(diff(c, name)) == 0 or sign(diff(c, NOW)) == 0]
            q = lambda p: mv[min(len(mv) - 1, int(round((len(mv) - 1) * p)))]
            big = sum(x >= BIG[k] - 1e-9 for x in mv)
            P(f"| {ITEMS[k][0]} | {'年' if yr else '月'} | {name} | {q(.5):.4g}{ITEMS[k][2]} | {q(.9):.4g} | {q(1):.4g} | {big}/{len(cs)} | {len(flip)}/{len(cs)} | {len(zero)} |")
    P("\n大きく動いた月（今との差の動き、項目ごとに上位5）：")
    for k in ITEMS:
        cs = [c for c in sel if c["k"] == k and c["m"] != 0]
        top = sorted(cs, key=lambda c: -max(abs(diff(c, n) - diff(c, NOW)) for n in W))[:5]
        P(f"- {ITEMS[k][0]}：" + "、".join(f"{c['Y']}-{c['m']:02d}（" + "／".join(f"{n[:4]} {diff(c, n):+.4g}" for n in W) + "）" for c in top))

    P("\n## 3. 1年を外したときの基準の動き（5年そろった月）")
    P("「ここ5年」の値が、その年を外すとどれだけ動くか（絶対値）。")
    P("| 項目 | 方式 | 去年を外す 中央値／最大 | 5年前を外す 中央値／最大 | 去年の重みの割合 | 5年前の重みの割合 |"); P("|---|---|---|---|---|---|")
    for k in ITEMS:
        cs = [c for c in sel if c["k"] == k and c["m"] != 0 and all(v is not None for v in c["vals"])]
        for name, w in W.items():
            d1 = sorted(abs(recent([None] + c["vals"][1:], w)[0] - c["r"][name][0]) for c in cs)
            d5 = sorted(abs(recent(c["vals"][:4] + [None], w)[0] - c["r"][name][0]) for c in cs)
            P(f"| {ITEMS[k][0]} | {name} | {st.median(d1):.3g}／{max(d1):.3g} | {st.median(d5):.3g}／{max(d5):.3g} | {w[0]/sum(w):.0%} | {w[4]/sum(w):.0%} |")
    P("\n5年前がその5年でいちばん多い（少ない）年だったとき、5年前が基準を動かした量（5年前を外したときとの差の絶対値）：")
    P("| 項目 | 方式 | 5年前が最大 | 5年前が最小 |"); P("|---|---|---|---|")
    for k in ITEMS:
        cs = [c for c in sel if c["k"] == k and c["m"] != 0 and all(v is not None for v in c["vals"])]
        for name, w in W.items():
            hi = [abs(recent(c["vals"][:4] + [None], w)[0] - c["r"][name][0]) for c in cs if c["vals"][4] == max(c["vals"])]
            lo = [abs(recent(c["vals"][:4] + [None], w)[0] - c["r"][name][0]) for c in cs if c["vals"][4] == min(c["vals"])]
            f = lambda xs: f"中央 {st.median(xs):.3g}・最大 {max(xs):.3g}（{len(xs)}）" if xs else "—"
            P(f"| {ITEMS[k][0]} | {name} | {f(hi)} | {f(lo)} |")

    P("\n## 4. その年の実際の値との差（参考：基準の偏り）")
    P("実際 − ここ5年（丸める前）。当てる物ではないが、気温が上がり続ける間は、古い年を重く見るほど「高め」に出やすい。")
    P("| 項目 | 方式 | 平均（偏り） | 絶対値の平均 | 2023〜2025 の平均（偏り） |"); P("|---|---|---|---|---|")
    for k in ITEMS:
        cs = [c for c in sel if c["k"] == k and c["m"] != 0]
        for name in W:
            e = [c["a"] - c["r"][name][0] for c in cs]
            e2 = [c["a"] - c["r"][name][0] for c in cs if c["Y"] >= 2023]
            P(f"| {ITEMS[k][0]} | {name} | {st.mean(e):+.3g} | {st.mean(map(abs, e)):.3g} | {st.mean(e2):+.3g} |")

    P("\n## 5. 例：2026年11月")
    for c in [c for c in cases if c["Y"] == 2026 and c["m"] == 11]:
        P(f"- {ITEMS[c['k']][0]}：実際 {rnd(c['a'], step(c['k'])):.4g}、" + "、".join(f"{n} → ここ5年 {rnd(c['r'][n][0], step(c['k'])):.4g}（差 {diff(c, n):+.4g}）" for n in W) + f"、幅 {rnd(c['r'][NOW][1], step(c['k'])):.4g}〜{rnd(c['r'][NOW][2], step(c['k'])):.4g}（{place(c, NOW)}）")
    print("\n".join(out))

if __name__ == "__main__" and len(sys.argv) == 2:
    main(sys.argv[1])

def slide(path):
    # 基準のぶれ：同じ月の「ここ5年」が、1年進むとどれだけ動くか（2017〜2025、前の年も5年そろった月）
    days = load(path); out = []
    out.append("\n## 6. 基準のぶれ（同じ月の「ここ5年」が、1年進むと動く量。2017〜2025）")
    out.append("| 項目 | 方式 | 中央値 | 90%点 | 最大 |"); out.append("|---|---|---|---|---|")
    for k in ITEMS:
        for name, w in W.items():
            mv = []
            for Y in range(2017, 2026):
                for m in range(1, 13):
                    a = [value(days, Y - i, m, k) for i in range(1, 6)]
                    b = [value(days, Y - 1 - i, m, k) for i in range(1, 6)]
                    if None in a or None in b: continue
                    mv.append(abs(recent(a, w)[0] - recent(b, w)[0]))
            mv.sort(); q = lambda p: mv[min(len(mv) - 1, int(round((len(mv) - 1) * p)))]
            out.append(f"| {ITEMS[k][0]} | {name} | {q(.5):.3g} | {q(.9):.3g} | {q(1):.3g} |")
    print("\n".join(out))

if __name__ == "__main__" and len(sys.argv) > 2 and sys.argv[2] == "--slide":
    slide(sys.argv[1])
