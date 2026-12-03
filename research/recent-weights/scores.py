# ER-14（WPE 外部レビュー、2026-12-03）：「ここ5年」の重みを、これからの年で続けて確かめる成績表。
# 毎年 1 月（前の年の 12 月がそろってから）に、data/ の CSV を取り直して流し、out/scores.csv に年の行を足す（前の年の行は消さない）。
#   python3 scores.py data/kochi_47893_daily_2010-01_YYYY-12.csv > out/scores.md   （out/scores.csv も書き直す）
# 成績：その月の実際の値と「ここ5年」の差（丸める前）の絶対値。方式ごと・項目ごと・季節ごと・年ごとに、平均・90% 点・95% 点。
# 見直しの合図（決まり、docs/data-selection.md DS-12）：1 年ごとの成績は揺れが大きい（雨は月の差が 100mm 規模）ので、
#   2016 年からその年までの**通算**の絶対値の平均で比べる。今の方式（4・4・3・2・2）の通算が、ほかの方式のどれかより
#   3% 以上悪い年が 2 年続いたら、重みを見直す（自動では変えない）。
import csv, statistics as st, sys, os
from analyze import ITEMS, W, value, recent

NOW = "4・4・3・2・2"  # 12/1 から（#680）
SEASON = {12: "冬", 1: "冬", 2: "冬", 3: "春", 4: "春", 5: "春", 6: "夏", 7: "夏", 8: "夏", 9: "秋", 10: "秋", 11: "秋"}
REL = 0.03  # 通算で 3% 以上悪い
WATCH_FROM = 2026  # 重みを決めた（2026-12-01、#680）あとの年だけで合図を見る。それより前は決めるのに使った年なので参考
SHORT = {"単純平均": "単純", "4・4・3・2・2": "44322", "5・4・3・2・1（今）": "54321"}  # analyze.py の名前（「今」は 12/1 より前の今）

def q(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round((len(xs) - 1) * p)))]

def rows_of(days, first, last):
    out = []
    for Y in range(first, last + 1):
        for m in range(1, 13):
            for k in ITEMS:
                a = value(days, Y, m, k)
                if a is None: continue
                vals = [value(days, Y - i, m, k) for i in range(1, 6)]
                rs = {n: recent(vals, w) for n, w in W.items()}
                if not all(rs.values()): continue
                for n, r in rs.items(): out.append({"year": Y, "month": m, "season": SEASON[m], "item": k, "way": n, "err": abs(a - r[0])})
    return out

def main(path):
    from analyze import load
    days = load(path)
    last = max(int(d[:4]) for d in days if d[5:7] == "12" and d[8:] == "31")  # 12/31 までそろった最後の年
    rs = rows_of(days, 2016, last)
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, "out", "scores.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f); w.writerow(["year", "item", "season", "way", "n", "mean", "p90", "p95"])
        for Y in sorted({r["year"] for r in rs}):
            for k in ITEMS:
                for s in ["全体", "冬", "春", "夏", "秋"]:
                    for n in W:
                        e = [r["err"] for r in rs if r["year"] == Y and r["item"] == k and r["way"] == n and (s == "全体" or r["season"] == s)]
                        if e: w.writerow([Y, k, s, n, len(e), round(st.mean(e), 4), round(q(e, .9), 4), round(q(e, .95), 4)])
    P = print
    P(f"# 「ここ5年」の重みの成績表（ER-14）\n\nデータ：{os.path.basename(path)}。対象：2016〜{last} 年の各月。今の方式：{NOW}。\n")
    P("## 1. 全部の年（月ごとの |実際 − ここ5年| の平均／90%点／95%点）\n")
    P("| 項目 | " + " | ".join(SHORT[n] for n in W) + " |"); P("|---|" + "---|" * len(W))
    for k in ITEMS:
        cells = []
        for n in W:
            e = [r["err"] for r in rs if r["item"] == k and r["way"] == n]
            cells.append(f"{st.mean(e):.3g}／{q(e, .9):.3g}／{q(e, .95):.3g}")
        P(f"| {ITEMS[k][0]}（{ITEMS[k][2]}） | " + " | ".join(cells) + " |")
    P("\n## 2. 季節ごと（平均）\n")
    P("| 項目 | 季節 | " + " | ".join(SHORT[n] for n in W) + " |"); P("|---|---|" + "---|" * len(W))
    for k in ITEMS:
        for s in ["冬", "春", "夏", "秋"]:
            P(f"| {ITEMS[k][0]} | {s} | " + " | ".join(f"{st.mean([r['err'] for r in rs if r['item'] == k and r['way'] == n and r['season'] == s]):.3g}" for n in W) + " |")
    P("\n## 3. 年ごと（その年の平均）と、通算（2016 年からその年まで）の平均、見直しの合図\n")
    P(f"並びは {'・'.join(SHORT[n] for n in W)}。{WATCH_FROM} 年から、通算で今の方式（{NOW}）がほかのどれかより {REL:.0%} 以上悪い年に ✗。2 年続いたら見直す。{WATCH_FROM - 1} 年までは重みを決めるのに使った年（参考）。\n")
    P("| 年 | " + " | ".join(f"{ITEMS[k][0]} その年 | {ITEMS[k][0]} 通算" for k in ITEMS) + " |"); P("|---|" + "---|---|" * len(ITEMS))
    flags = {k: [] for k in ITEMS}
    for Y in sorted({r["year"] for r in rs}):
        cells = []
        for k in ITEMS:
            one = {n: st.mean([r["err"] for r in rs if r["year"] == Y and r["item"] == k and r["way"] == n]) for n in W}
            cum = {n: st.mean([r["err"] for r in rs if r["year"] <= Y and r["item"] == k and r["way"] == n]) for n in W}
            bad = Y >= WATCH_FROM and any(cum[NOW] >= cum[n] * (1 + REL) for n in W if n != NOW)
            flags[k].append((Y, bad))
            cells.append("・".join(f"{one[n]:.3g}" for n in W))
            cells.append("・".join(f"{cum[n]:.3g}" for n in W) + (" ✗" if bad else ""))
        P(f"| {Y} | " + " | ".join(cells) + " |")
    P("")
    for k in ITEMS:
        run = 0; hit = None
        for Y, bad in flags[k]:
            run = run + 1 if bad else 0
            if run >= 2: hit = Y
        P(f"- {ITEMS[k][0]}：" + (f"**{hit} 年までに 2 年続いた（見直しの合図）**" if hit else ("合図なし" if any(Y >= WATCH_FROM for Y, _ in flags[k]) else f"まだ見ていない（{WATCH_FROM} 年がそろってから）")))

if __name__ == "__main__":
    main(sys.argv[1])
