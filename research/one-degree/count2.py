"""問い 2：予報と観測の量の違い。使い方：python3 count2.py <shiromatz の forecast フォルダ> > out2.md（README の決め方どおり）"""
import csv, io, math, os, pickle, sys, tempfile
from collections import Counter, defaultdict
from datetime import date, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "../forecast-source")]
from count1 import D1, OBS, SEASONS, r1, season  # noqa: E402
from fs03 import find_csv  # noqa: E402

rj = lambda x: math.floor(x + 0.5)                   # 気象庁の四捨五入（.5 は大きい方へ）。アプリの roundJma と同じ向き
mins = lambda t: int(t[:2]) * 60 + int(t[3:5])
cls = lambda d, L: 0 if (abs(d) < L if L else d == 0) else (1 if d > 0 else -1)
W = {1: "上", 0: "ほぼ同じ", -1: "下"}
pct = lambda a, b: f"{100 * a / b:.1f}%（{a}／{b}）" if b else "—"


def load_fc(folder):
    """{(発表の日, 時, 対象日): {max, min}}：府県天気予報の気温（5・11・17 時の定時だけ）。"""
    fc = defaultdict(dict)
    for fn in sorted(os.listdir(folder)):
        ym = fn[9:15]
        raw = find_csv(open(os.path.join(folder, fn), "rb").read(), f"forecast_{ym}_390000.csv")
        for r in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
            if r["areaName"] != "高知":
                continue
            t = r.get("temps") or r.get("temp")
            rep, td = r["reportDatetime"], r["timeDefine"]
            if not t or rep[11:16] not in ("05:00", "11:00", "17:00"):
                continue
            a, b = date.fromisoformat(rep[:10]), date.fromisoformat(td[:10])
            # 今日の分は 0 時と 9 時の両方に最高が入る（最低ではない）。明日の 0 時は朝の最低、9 時は最高。
            if td[11:13] == "09":
                fc[(a, int(rep[11:13]), b)]["max"] = int(t)
            elif td[11:13] == "00" and b > a:
                fc[(a, int(rep[11:13]), b)]["min"] = int(t)
    return fc


def compare(pairs, title, Ls=(1.0, 0, 2.0)):
    """pairs：(見せる差, 本当の差, 日)。向きの食い違い。"""
    print(f"\n**{title}**（{len(pairs)} 組）\n\n| 線 | 食い違い | うち逆向き | " + " | ".join(SEASONS) + " |\n|---|---|---|---|---|---|---|")
    for L in Ls:
        bad = [p for p in pairs if cls(p[0], L) != cls(p[1], L)]
        inv = [p for p in pairs if cls(p[0], L) * cls(p[1], L) < 0]
        by = [pct(sum(season(p[2]) == s for p in bad), sum(season(p[2]) == s for p in pairs)) for s in SEASONS]
        print(f"| {L}℃ | {pct(len(bad), len(pairs))} | {pct(len(inv), len(pairs))} | " + " | ".join(by) + " |")


def given(pairs, title):
    print(f"\n**{title}：見せた差ごとに、実際はどうだったか**\n\n| 見せた差 | 件数 | 実際も同じ向き（0 より大きい） | 実際も同じ向きに 1℃ 以上 | 実際は逆向きに 1℃ 以上 | 実際の差の中央値 |\n|---|---|---|---|---|---|")
    g = defaultdict(list)
    for d, t, _ in pairs:
        k = rj(d) if abs(d) < 6 else (6 if d > 0 else -6)
        g[k].append(t)
    for k in sorted(g):
        x, s = sorted(g[k]), (k > 0) - (k < 0)
        lab = f"{k:+d}℃" + ("" if abs(k) < 6 else " とその先") if k else "0℃"
        if s:
            print(f"| {lab} | {len(x)} | {pct(sum(s * t > 0 for t in x), len(x))} | {pct(sum(s * t >= 1 for t in x), len(x))} | {pct(sum(s * t <= -1 for t in x), len(x))} | {x[len(x) // 2]:+.1f} |")
        else:
            print(f"| {lab} | {len(x)} | ±1℃ 未満 {pct(sum(abs(t) < 1 for t in x), len(x))} | 上へ 1℃ 以上 {pct(sum(t >= 1 for t in x), len(x))} | 下へ 1℃ 以上 {pct(sum(t <= -1 for t in x), len(x))} | {x[len(x) // 2]:+.1f} |")


def state(a, b, c):
    if c == 0: return "横ばい"
    if b == 0: return "動き出す"
    if b == c: return "続く"
    return "繰り返す" if a == c else "変わる"


if __name__ == "__main__":
    FC = load_fc(sys.argv[1])
    P0, P1 = date(2021, 11, 1), date(2026, 11, 30)
    NAME = {"max": "最高", "min": "最低"}
    print("## 2a 丸めだけ（予報が毎日完全に当たったと仮定）")
    for k in ("max", "min"):
        v = OBS[k]
        for lab, a, b in (("2010-12〜2026-11", date(2010, 12, 2), P1), ("外部レビューと同じ 2021-11〜2026-10", P0 + D1, date(2026, 10, 31))):
            ds = [d for d in v if a <= d <= b and d - D1 in v]
            compare([(rj(v[d]) - rj(v[d - D1]), r1(v[d] - v[d - D1]), d) for d in ds], f"{NAME[k]}・{lab}・R1 両側を整数に丸める（昨日の観測→今日の予報、今日→明日の予報どうしも同じ計算）")
            compare([(r1(rj(v[d]) - v[d - D1]), r1(v[d] - v[d - D1]), d) for d in ds], f"{NAME[k]}・{lab}・R2 観測は丸めない")
    print("\n## 2b 時間帯")
    AT = {date.fromisoformat(r["date"]): r for r in csv.DictReader(open(os.path.join(HERE, "data/kochi_47893_maxmin_2010-12_2026-11.csv")))}
    inside = {"max": lambda t: 540 <= t <= 1080, "min": lambda t: t <= 540}
    H = {date.fromisoformat(r["date"]): r for r in csv.DictReader(open(os.path.join(HERE, "data/kochi_47893_hourly_outside_2024-12_2026-11.csv")))}
    print("\n| 時間帯の外に出た日（2010-12〜2026-11） | " + " | ".join(SEASONS + ["全部", "端の時刻ちょうど"]) + " |\n|---|---|---|---|---|---|---|")
    for k, w, e in (("max", "最高が 9〜18 時の外", (540, 1080)), ("min", "最低が 0〜9 時の外", (540,))):
        t = {d: mins(r[k + "_at"]) for d, r in AT.items() if d in OBS[k]}
        c = [pct(sum(not inside[k](x) for d, x in t.items() if s in ("全部", season(d))), sum(s in ("全部", season(d)) for d in t)) for s in SEASONS + ["全部"]]
        print(f"| {w} | " + " | ".join(c) + f" | {sum(x in e for x in t.values())} 日 |")
    for k, hrs in (("max", range(9, 19)), ("min", range(1, 10))):
        v = OBS[k]
        win, gap = {}, defaultdict(list)
        for d in v:
            if d < date(2024, 12, 1): continue
            if inside[k](mins(AT[d][k + "_at"])):
                win[d] = v[d]
            else:
                x = [float(H[d][str(h)]) for h in hrs if H[d][str(h)]]
                win[d] = max(x) if k == "max" else min(x)
                gap[season(d)].append(r1(abs(v[d] - win[d])))
        g = sorted(sum(gap.values(), []))
        print(f"\n{NAME[k]}：外の日 {len(g)}（2024-12〜2026-11 の {len(win)} 日中）。日の値と時間帯の値の差（本当の差の上の端）：中央 {g[len(g) // 2]}・90% 点 {g[round((len(g) - 1) * .9)]}・最大 {g[-1]}℃。1℃ 以上 {sum(x >= 1 for x in g)} 日、季節ごと " + "・".join(f"{s}{sum(x >= 1 for x in gap[s])}" for s in SEASONS))
        ds = [d for d in win if d - D1 in win]
        t = lambda d: r1(v[d] - v[d - D1])
        compare([(r1(win[d] - v[d - D1]), t(d), d) for d in ds], f"{NAME[k]}・時間帯だけの違い（昨日は日の値、今日は時間帯の値、丸めなし）")
        compare([(rj(win[d]) - rj(v[d - D1]), t(d), d) for d in ds], f"{NAME[k]}・時間帯と丸め（R1、完全に当たる予報）")
        compare([(r1(win[d] - win[d - D1]), t(d), d) for d in ds], f"{NAME[k]}・両側を時間帯の値にそろえても、日の値の向きとは")
        if k == "min":
            compare([(rj(win[d]) - rj(win[d - D1]), r1(win[d] - win[d - D1]), d) for d in ds], "最低・朝の最低どうしにそろえたとき（本当の向きも朝の最低、R1 の丸めだけが残る）")
            compare([(r1(rj(win[d]) - win[d - D1]), r1(win[d] - win[d - D1]), d) for d in ds], "最低・朝の最低どうし、観測は丸めない（R2）")
    print("\n## 2c 本物の予報")
    days = [P0 + i * D1 for i in range((P1 - P0).days + 1)]
    f = lambda a, h, b, k: FC.get((a, h, b), {}).get(k)
    v, m = OBS["max"], OBS["min"]
    A = [(rj(f(d, 5, d, "max")) - rj(v[d - D1]), r1(v[d] - v[d - D1]), d) for d in days[1:] if f(d, 5, d, "max") is not None and d in v and d - D1 in v]
    A2 = [(r1(f(d, 5, d, "max") - v[d - D1]), r1(v[d] - v[d - D1]), d) for d in days[1:] if f(d, 5, d, "max") is not None and d in v and d - D1 in v]
    B = [(f(d, 5, d + D1, "max") - f(d, 5, d, "max"), r1(v[d + D1] - v[d]), d + D1) for d in days if None not in (f(d, 5, d + D1, "max"), f(d, 5, d, "max")) and d in v and d + D1 in v]
    C = [(f(d, 17, d + D1, "min") - rj(m[d]), r1(m[d + D1] - m[d]), d + D1) for d in days if f(d, 17, d + D1, "min") is not None and d in m and d + D1 in m]
    C2 = [(r1(f(d, 17, d + D1, "min") - m[d]), r1(m[d + D1] - m[d]), d + D1) for d in days if f(d, 17, d + D1, "min") is not None and d in m and d + D1 in m]
    for p, t in ((A, "最高・昨日の観測 → 今日の予報（5 時）R1"), (A2, "同じ、R2 観測は丸めない"), (B, "最高・今日 → 明日（同じ 5 時の発表の予報どうし）"), (C, "最低・今日の日の最低 → 明日の予報（17 時）R1"), (C2, "同じ、R2 観測は丸めない")):
        compare(p, t)
    for p, t in ((A, "最高・昨日 → 今日"), (B, "最高・今日 → 明日"), (C, "最低・今日 → 明日")):
        given(p, t)
    print("\n**向きの 3×3（線 1℃、行＝見せた向き、列＝本当の向き）**")
    for p, t in ((A, "最高・昨日 → 今日"), (B, "最高・今日 → 明日"), (C, "最低・今日 → 明日")):
        n = Counter((cls(x, 1), cls(y, 1)) for x, y, _ in p)
        print(f"\n| {t} | 上 | ほぼ同じ | 下 |\n|---|---|---|---|")
        for i in (1, 0, -1):
            print(f"| {W[i]} | " + " | ".join(str(n[i, j]) for j in (1, 0, -1)) + " |")
    print("\n## 2d 記録との比べ\n")
    n = Counter()
    for d in days:
        t = d + D1
        x = f(d, 17, t, "min")
        s0 = date(t.year - (t.month < 3), 12, 1)
        if season(t) != "冬" or (t - s0).days < 14 or x is None or t not in m: continue
        rec = min(m[s0 + i * D1] for i in range((t - s0).days))
        n["日"] += 1
        n["予報が下回る", m[t] < rec] += x < rec
        n["予報が 1℃ 以上下回る", m[t] < rec] += rec - x >= 1
        n["本当に下回った", x < rec] += m[t] < rec
    print(f"- 今冬のいちばん低い最低（12/15〜2 月、{n['日']} 日）：予報が下回ると出た {n['予報が下回る', True] + n['予報が下回る', False]} 日のうち、本当に下回った {n['予報が下回る', True]} 日。1℃ 以上下回ると出た {n['予報が 1℃ 以上下回る', True] + n['予報が 1℃ 以上下回る', False]} 日のうち {n['予報が 1℃ 以上下回る', True]} 日。本当に下回った {n['本当に下回った', True] + n['本当に下回った', False]} 日のうち、予報が下回ると出ていた {n['本当に下回った', True]} 日")
    n = Counter()
    for d in days:
        x = f(d, 5, d, "max")
        if x is None or d not in v or (d.month, d.day) == (2, 29): continue
        c = d.replace(year=d.year - 1)
        w = [v.get(c + i * D1) for i in range(-15, 16)]
        if None in w: continue
        n["日"] += 1
        for q in (0.1, 1):
            n["予", q, v[d] > max(w)] += r1(x - max(w)) >= q
        n["実", x > max(w)] += v[d] > max(w)
    print(f"- 去年の前後 15 日のいちばん高い最高（{n['日']} 日）：予報が上回ると出た {n['予', .1, True] + n['予', .1, False]} 日のうち、本当に上回った {n['予', .1, True]} 日。1℃ 以上上回ると出た {n['予', 1, True] + n['予', 1, False]} 日のうち {n['予', 1, True]} 日。本当に上回った {n['実', True] + n['実', False]} 日のうち、予報が上回ると出ていた {n['実', True]} 日")
    print("\n## 2e 発表の更新で向きが変わる割合\n\n| 線 | 昨日の観測→今日（5 時と 11 時） | 今日→明日（5 時と 11 時） |\n|---|---|---|")
    U = [(rj(f(d, 5, d, "max")) - rj(v[d - D1]), rj(f(d, 11, d, "max")) - rj(v[d - D1])) for d in days[1:] if None not in (f(d, 5, d, "max"), f(d, 11, d, "max")) and d - D1 in v]
    V = [tuple(f(d, h, d + D1, "max") - f(d, h, d, "max") for h in (5, 11)) for d in days if None not in [f(d, h, x, "max") for h in (5, 11) for x in (d, d + D1)]]
    for L in (0, 1, 2):
        print(f"| {L}℃ | " + " | ".join(pct(sum(cls(a, L) != cls(b, L) for a, b in z), len(z)) for z in (U, V)) + " |")
    print(f"\n5 時と 11 時で、今日の最高の予報の数が変わった日：{pct(sum(f(d, 5, d, 'max') != f(d, 11, d, 'max') for d in days if None not in (f(d, 5, d, 'max'), f(d, 11, d, 'max'))), len(U))}")
    print("\n## 状態の割合（観測だけ、2010-12〜2026-11）\n\n| | 線 | 続く | 変わる | 繰り返す | 動き出す | 横ばい |\n|---|---|---|---|---|---|---|")
    for k in ("max", "min"):
        o = OBS[k]
        for L in (0, 1, 2):
            c = Counter(state(*[cls(r1(o[d - i * D1] - o[d - (i + 1) * D1]), L) for i in (2, 1, 0)]) for d in o if all(d - i * D1 in o for i in range(4)))
            t = sum(c.values())
            print(f"| {NAME[k]} | {L}℃ | " + " | ".join(f"{100 * c[s] / t:.0f}%" for s in ("続く", "変わる", "繰り返す", "動き出す", "横ばい")) + " |")
