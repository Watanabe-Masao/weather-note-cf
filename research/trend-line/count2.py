"""仮置きの A で確かめていなかった物。使い方：python3 count2.py <shiromatz の forecast フォルダ> > out2.md（README の決め方どおり）"""
import importlib.util

from trend import *

spec = importlib.util.spec_from_file_location("od2", os.path.join(HERE, "../one-degree/count2.py"))  # 同じ名前なので、場所で読む
od2 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(od2)
load_fc, mins, rj = od2.load_fc, od2.mins, od2.rj

KS = [(k, sg) for k in ("max", "min") for sg in (1, -1)]
LINES = [((5, 2.0), "A（6 日間・2℃）"), ((6, 2.0), "7 日間・2℃")]
F5 = range(2022, 2027)


def chance(v, key, years, n, S, sg, reps=200):
    return sum(len(says(edges(w), n, S, sg)) for w in shuffles(v, key, years, reps)) / reps


def deseason(v, key):
    return {d: x - NM[md(d)][key] for d, x in v.items()}


def diffband(e, days, sg, line):
    """傾向の次の日に向き sg で 1℃ 以上動いた割合と、同じ月の全部の日の割合との差（年ごと引き直しの 90%）。"""
    mon = defaultdict(list)
    for d, x in e.items():
        mon[d.month].append(sg * x >= line)
    exp = {m: sum(x) / len(x) for m, x in mon.items()}
    num, base, den = defaultdict(float), defaultdict(float), defaultdict(int)
    for d in days:
        t = d + D1
        if t in e:
            y = syear(d); den[y] += 1; num[y] += sg * e[t] >= line; base[y] += exp[t.month]
    ys = list(ALL)
    f = lambda w: (sum(num[ys[i]] - base[ys[i]] for i in w) / max(1, sum(den[ys[i]] for i in w)))
    bs = sorted(f(w) for w in DRAWS[16])
    n = sum(den.values())
    return sum(num.values()) / n, sum(base.values()) / n, bs[100], bs[1899]


if __name__ == "__main__":
    print("## 4. 季節ごと（16 年）\n\n②は、その季節に出る日の割り算。「進みを引く」＝平年の進みを引いた値で数えた①。「全部の日」＝傾向と関係なく全部の日の①。")
    for (n, S), lab in LINES:
        print(f"\n### {lab}\n\n| | 季節 | 出る日（30 日あたり） | ①残る割合 | ①進みを引く | ①全部の日 | ②偶然 | 判定 |\n|---|---|---|---|---|---|---|---|")
        for key, sg in KS:
            v = OBS[key]; e = edges(v); q = deseason(v, key)
            real = says(e, n, S, sg)
            ch = defaultdict(int)
            for w in shuffles(v, key, ALL):
                for d in says(edges(w), n, S, sg): ch[season(d)] += 1
            for s in SEASONS:
                ds = {d for d in real if season(d) == s}; al = {d for d in e if season(d) == s}
                b, h = remain(v, ds, n, sg, ALL), ch[s] / 200 / max(1, len(ds))
                print(f"| {NAME[key]}・{WAY[sg]} | {s} | {len(ds)}（{30 * len(ds) / len(al):.1f}） | {pc(b)} | {pc(remain(q, ds, n, sg, ALL))} | {pc(remain(v, al, n, sg, ALL))} | {100 * h:.0f}% | {verdict(b, h)} |")
    print("\n## 5. 次の日はどちらへ動くか（16 年）\n\n| 線 | | 同じ向きに 1℃ 以上 | 同じ月の全部の日 | 差の 90% の幅 | 逆向きに 1℃ 以上 | 同じ月の全部の日 | 差の 90% の幅 |\n|---|---|---|---|---|---|---|---|")
    for (n, S), lab in LINES:
        for key, sg in KS:
            e = edges(OBS[key]); ds = says(e, n, S, sg)
            c = []
            for g in (sg, -sg):
                p, q, lo, hi = diffband(e, ds, g, 1)
                c += [f"{100 * p:.0f}%", f"{100 * q:.0f}%", f"{100 * lo:+.0f}〜{100 * hi:+.0f}"]
            print(f"| {lab} | {NAME[key]}・{WAY[sg]} | " + " | ".join(c) + " |")
    print("\n**あとから足した比べ**（次の日に逆へ動くのは傾向のあとだけか）：その日に同じ向きに少しでも動いた全部の日の、次の日\n")
    for key, sg in KS:
        e = edges(OBS[key]); ds = {d for d, x in e.items() if sg * x > 0 and d + D1 in e}
        print(f"- {NAME[key]}・{WAY[sg]}：同じ向きに 1℃ 以上 {100 * sum(sg * e[d + D1] >= 1 for d in ds) / len(ds):.0f}%、逆向きに 1℃ 以上 {100 * sum(sg * e[d + D1] <= -1 for d in ds) / len(ds):.0f}%（{len(ds)} 日）")
    print("\n## 6. 条件の効き目（A から 1 つ外す、16 年）\n\n| | 条件 | 出る日（30 日あたり） | ①残る割合 | 新しく出た日（30 日あたり） |\n|---|---|---|---|---|")
    for key, sg in KS:
        v = OBS[key]; e = edges(v)
        for lab, k in (("A", {}), ("1℃ 以上の逆があってもよい", {"noback": False}), ("その向きの数を問わない", {"moves": False}), ("最後の向きを問わない", {"last": False}), ("合計だけ（6 日で 2℃）", {"noback": False, "moves": False, "last": False})):
            ds = says(e, 5, 2.0, sg, **k)
            print(f"| {NAME[key]}・{WAY[sg]} | {lab} | {len(ds)}（{30 * len(ds) / len(e):.1f}） | {pc(remain(v, ds, 5, sg, ALL))} | {30 * sum(d - D1 not in ds for d in ds) / len(e):.1f} |")
    print("\n## 7. 朝の最低どうし（起時が 0〜9 時の外の日を欠けにする）\n\n| 線 | | 出る日（30 日あたり） | ①残る割合 | ②偶然 | 判定 |\n|---|---|---|---|---|---|")
    AT = {date.fromisoformat(r["date"]): r["min_at"] for r in csv.DictReader(open(os.path.join(HERE, "../one-degree/data/kochi_47893_maxmin_2010-12_2026-11.csv")))}
    mor = {d: x for d, x in OBS["min"].items() if mins(AT[d]) <= 540}
    for (n, S), lab in LINES:
        for sg in (1, -1):
            e = edges(mor); ds = says(e, n, S, sg); b = remain(mor, ds, n, sg, ALL)
            h = chance(mor, "min", ALL, n, S, sg) / len(ds)
            print(f"| {lab} | {WAY[sg]} | {len(ds)}（{30 * len(ds) / len(e):.1f}） | {pc(b)} | {100 * h:.0f}% | {verdict(b, h)} |")
    print("\n## 8. 高知以外（2016-12〜2026-11、線は選び直さない）")
    ST = {"47412": "札幌", "47590": "仙台", "47604": "新潟", "47618": "松本", "47772": "大阪", "47807": "福岡", "47936": "那覇"}
    O = {b: {"max": {}, "min": {}} for b in ST}
    for r in csv.DictReader(open(os.path.join(HERE, "data/others_maxmin_2016-12_2026-11.csv"))):
        for k in ("max", "min"):
            if r[k] and "]" not in r["q_" + k]: O[r["block"]][k][date.fromisoformat(r["date"])] = float(r[k])
    O["47893"] = {k: {d: x for d, x in OBS[k].items() if syear(d) >= 2017} for k in ("max", "min")}
    Y10 = range(2017, 2027)

    def smooth_normals(v):
        """平年の代わり：10 年の同じ日の平均を、前後 15 日でならした値（②の並べ替えと同じ使い方。地点の平年は読んでいない）。"""
        g = defaultdict(list)
        for d, x in v.items(): g[date(2001, *map(int, md(d).split("-")))].append(x)
        m = {d: sum(x) / len(x) for d, x in g.items()}
        return {f"{d.month:02d}-{d.day:02d}": sum(m[date(2001, 1, 1) + ((d - date(2001, 1, 1)).days + i) % 365 * D1] for i in range(-15, 16)) / 31 for d in m}

    keep = dict(NM)
    for (n, S), lab in LINES:
        print(f"\n### {lab}\n\n| 地点 | " + " | ".join(f"{NAME[k]}・{WAY[sg]}" for k, sg in KS) + " |\n|---|---|---|---|---|")
        for b in ["47412", "47590", "47604", "47618", "47772", "47893", "47807", "47936"]:
            row = []
            for key, sg in KS:
                v = O[b][key]; e = edges(v); ds = says(e, n, S, sg)
                sm = smooth_normals(v)
                for m in sm: NM[m] = {key: sm[m]}
                h = chance(v, key, Y10, n, S, sg, 100) / max(1, len(ds))
                r = remain(v, ds, n, sg, Y10)
                row.append(f"{pc(r)}・偶然 {100 * h:.0f}%・30 日に {30 * len(ds) / len(e):.1f} 日 {verdict(r, h)}")
            print(f"| {ST.get(b, '高知')} | " + " | ".join(row) + " |")
    NM.update(keep)
    print("\n## 9. 予報の日を含む並び（2021-11〜2026-11）\n\n| 線 | 並び | 丸め | | 出ると言った日 | 観測がそろっても傾向 | 観測では逆向きに動いていた（合計） | ①残る割合 | 観測で傾向だった日のうち、予報でも出た |\n|---|---|---|---|---|---|---|---|---|")
    FC = load_fc(sys.argv[1])
    fc = lambda a, h, b, k: FC.get((a, h, b), {}).get(k)
    days = [date(2021, 11, 1) + i * D1 for i in range(1856)]
    CASES = [("昨日の観測→今日の予報（5 時）", "max", 5, (0,)), ("→今日の予報→明日の予報（5 時）", "max", 5, (0, 1)), ("今日の観測→明日の予報（17 時）", "min", 17, (1,))]
    for (n, S), lab in LINES:
        for w, key, hh, ahead in CASES:
            v = OBS[key]; e = edges(v)
            for rl, rnd in (("両側を整数", True), ("観測は丸めない", False)):
                for sg in (1, -1):
                    said, truth = {}, set()
                    for d in days:
                        end = d + ahead[-1] * D1
                        f = [fc(d, hh, d + a * D1, key) for a in ahead]
                        k = n - len(ahead)
                        seg = [e.get(d + (ahead[0] - 1 - i) * D1) for i in range(k - 1, -1, -1)]
                        full = seg_of(e, end, n)
                        o = v.get(d + (ahead[0] - 1) * D1)
                        if None in f or None in seg or full is None or o is None: continue
                        x = [rj(o) if rnd else o, *f]
                        if reads(seg + [r1(b - a) for a, b in zip(x, x[1:])], S, sg): said[end] = full
                        if reads(full, S, sg): truth.add(end)
                    if not said: continue
                    ok = {d for d in said if d in truth}
                    b = share(said, lambda d: d in truth, F5)
                    bad = sum(sg * sum(said[d]) < 0 for d in said)
                    print(f"| {lab} | {w} | {rl} | {NAME[key]}・{WAY[sg]} | {len(said)} | {pc(b)} | {bad} | {pc(remain(v, set(said), n, sg, F5))} | {len(ok)}／{len(truth)} |")
