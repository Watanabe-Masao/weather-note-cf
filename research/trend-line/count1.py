"""高知の観測で、何日・何度なら「傾向」と言えるか。使い方：python3 count1.py > out1.md"""
from trend import *

EARLY, LATE = range(2011, 2019), range(2019, 2027)
A = (5, 2.0)
KS = [(k, sg) for k in ("max", "min") for sg in (1, -1)]


def grid(v, key, years):
    """{(n, S, sg): (出る日の数, 残る割合の幅, 偶然の割合)}"""
    e = edges(v)
    e = {d: x for d, x in e.items() if syear(d) in years}
    real = {(n, S, sg): says(e, n, S, sg) for n in SPANS for S in SUMS for sg in (1, -1)}
    ch = defaultdict(int)
    for w in shuffles(v, key, years):
        f = edges(w)
        for n in SPANS:
            for d in f:
                s = seg_of(f, d, n)
                if s is None: continue
                for sg in (1, -1):
                    if reads(s, SUMS[0], sg):
                        for S in SUMS:
                            if r1(sg * sum(s)) >= S: ch[n, S, sg] += 1
    return {c: (len(ds), remain(v, ds, c[0], c[2], years), ch[c] / 200 / len(ds) if ds else 9) for c, ds in real.items()}, e


def pick(g, sg, lo=2 / 3, hi=1 / 3):
    out = {}
    for n in SPANS:
        ok = [verdict(g[n, S, sg][1], g[n, S, sg][2], lo, hi) for S in SUMS]
        cnt = [g[n, S, sg][1][3] if g[n, S, sg][1] else 0 for S in SUMS]
        out[n] = next((S for i, S in enumerate(SUMS) if ok[i] == "言える" and all(o == "言える" for o, c in zip(ok[i:], cnt[i:]) if c >= 30)), None)
    return out


if __name__ == "__main__":
    G, E_ = {}, {}
    for key in ("max", "min"):
        for lab, ys in (("前", EARLY), ("後", LATE), ("全", ALL)):
            G[key, lab], E_[key, lab] = grid(OBS[key], key, ys)
    r30 = lambda n, key, lab: 30 * n / len(E_[key, lab])
    print("## 1. 仮置きの A（つなぎ 5 つ・2℃）\n\n| | 期間 | 出る日（30 日あたり） | ①残る割合（90% の幅） | ②偶然の割合 | 判定 |\n|---|---|---|---|---|---|")
    for key, sg in KS:
        for lab, w in (("全", "16 年"), ("前", "前半 8 年"), ("後", "後半 8 年")):
            c, b, h = G[key, lab][(*A, sg)]
            print(f"| {NAME[key]}・{WAY[sg]} | {w} | {c}（{r30(c, key, lab):.1f}） | {pc(b)} | {100 * h:.0f}% | {verdict(b, h)} |")
    print("\n**比べる相手：傾向と関係なく全部の日で、同じ間（つなぎ 5 つ）に高さが 1℃ 以上移っていた割合**\n")
    for key, sg in KS:
        print(f"- {NAME[key]}・{WAY[sg]}：{pc(remain(OBS[key], E_[key, '全'], 5, sg, ALL))}")
    print("\n## 2. 何日・何度の表（16 年、①残る割合の値／②偶然の割合／30 日あたりの日数）")
    for key, sg in KS:
        print(f"\n### {NAME[key]}・{WAY[sg]}\n\n| 合計 | " + " | ".join(f"{n + 1} 日間（つなぎ {n}）" for n in SPANS) + " |\n|---|" + "---|" * len(SPANS))
        for S in SUMS:
            row = []
            for n in SPANS:
                c, b, h = G[key, "全"][n, S, sg]
                row.append("—" if not b or b[3] < 30 else f"{100 * b[0]:.0f}%／{100 * h:.0f}%／{r30(c, key, '全'):.1f} {verdict(b, h)}")
            print(f"| {S}℃ | " + " | ".join(row) + " |")
    print("\n## 3. 前半 8 年で選んだ「言える」いちばん小さい合計と、後半 8 年の確かめ")
    for lo, hi, w in ((2 / 3, 1 / 3, "決めた線：残る 2/3・偶然 1/3"), (1 / 2, 1 / 3, "参考：残る 1/2"), (3 / 4, 1 / 3, "参考：残る 3/4")):
        print(f"\n### {w}\n\n| | " + " | ".join(f"{n + 1} 日間" for n in SPANS) + " |\n|---|" + "---|" * len(SPANS))
        for key, sg in KS:
            p, row = pick(G[key, "前"], sg, lo, hi), []
            for n in SPANS:
                if p[n] is None: row.append("無し"); continue
                c, b, h = G[key, "後"][n, p[n], sg]
                good = b and b[0] >= lo and h <= hi
                row.append(f"{p[n]}℃ → 後半 {pc(b)}・偶然 {100 * h:.0f}%・30 日に {r30(c, key, '後'):.1f} 日 {'確かめた' if good else '崩れた'}")
            print(f"| {NAME[key]}・{WAY[sg]} | " + " | ".join(row) + " |")
    print(f"\n試した組の数：{len(SPANS)}×{len(SUMS)}×4 = {len(SPANS) * len(SUMS) * 4}")
