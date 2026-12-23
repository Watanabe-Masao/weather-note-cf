"""続いて出た日をまとめ、最初に出た日だけで数え直す（外部レビュー 1 の指摘。結果を見たあとに足した数え）。使い方：python3 count3.py > out3.md"""
from trend import *

EARLY, LATE = range(2011, 2019), range(2019, 2027)


def firsts(ds, gap=1):
    """前の gap 日のどれにも出ていない日。"""
    return {d for d in ds if not any(d - i * D1 in ds for i in range(1, gap + 1))}


if __name__ == "__main__":
    print("## 10. 最初に出た日だけ\n\n前の日に同じ向きの傾向が出ていない日だけを残す。①の決め方・線・幅の取り方は同じ。②は、並べ替えた値も最初に出た日だけで数えた比。\n")
    print("| 線 | | 期間 | 全部の日の① | 最初に出た日の① | 最初に出た日の数 | ②偶然（最初の日） | 判定（最初の日） |\n|---|---|---|---|---|---|---|---|")
    for n, S in ((5, 2.0), (6, 2.0)):
        for key in ("max", "min"):
            v = OBS[key]
            for sg in (1, -1):
                for w, ys in (("16 年", ALL), ("前半", EARLY), ("後半", LATE)):
                    u = {d: x for d, x in v.items() if syear(d) in ys}
                    a = says(edges(u), n, S, sg)
                    f = firsts(a)
                    b = remain(u, f, n, sg, ys)
                    h = sum(len(firsts(says(edges(x), n, S, sg))) for x in shuffles(v, key, ys)) / 200 / len(f)
                    print(f"| {n + 1} 日間・{S}℃ | {NAME[key]}・{WAY[sg]} | {w} | {pc(remain(u, a, n, sg, ys))} | {pc(b)} | {len(f)} | {100 * h:.0f}% | {verdict(b, h)} |")
    print("\n**最初に出た日だけで、2/3 の下の端に届く線があるか**（16 年。偶然の割合は見ていない。30 日以上の組だけ）\n")
    for key in ("max", "min"):
        for sg in (1, -1):
            hit = []
            for n in SPANS:
                for S in SUMS:
                    b = remain(OBS[key], firsts(says(edges(OBS[key]), n, S, sg)), n, sg, ALL)
                    if b and b[3] >= 30 and b[1] >= 2 / 3: hit.append(f"{n + 1} 日間・{S}℃（{pc(b)}、{b[3]} 日）")
            print(f"- {NAME[key]}・{WAY[sg]}：" + ("、".join(hit) or "無し"))
    print("\n**「最初」の決め方を変えても同じか**（7 日間・2℃、最低・上がり、後半 8 年。残った日／数えた日）\n\n| 値の使い方 | 前の日に出ていない | 前の 6 日に出ていない |\n|---|---|---|")
    R = csv.DictReader(open(os.path.join(HERE, "../one-degree/data/kochi_47893_maxmin_2010-12_2026-11.csv")))
    clean = {date.fromisoformat(r["date"]): float(r["min"]) for r in R if r["min"] and not r["q_min"]}
    for lab, v in (("準正常の印の日も使う（この調査）", OBS["min"]), ("印のある日を全部除く（外部レビューの 31／49 と同じ）", clean)):
        u = {d: x for d, x in v.items() if syear(d) in LATE}
        row = []
        for g in (1, 6):
            q = [x >= 1 - 1e-9 for d in firsts(says(edges(u), 6, 2.0, 1), g) if (x := kept(u, d, 6)) is not None]
            row.append(f"{100 * sum(q) / len(q):.0f}%（{sum(q)}／{len(q)}）")
        print(f"| {lab} | " + " | ".join(row) + " |")
