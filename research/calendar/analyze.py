# 暦の決まり（2/29）の数え 1〜5。決めた線と候補は README.md（数える前に書いた）。
#   python3 research/calendar/analyze.py research/calendar/data/kochi_47893_daily_1977-01_2026-11.csv > research/calendar/out/report.md
import csv, math, statistics as st, sys, datetime as dt
from collections import defaultdict

OK = {"normal", "partial", "none"}  # 正常・準正常・現象なし（雨の "--" は 0）。資料不足・欠測は外す
ITEMS = ["temp", "max", "min", "rain", "sun"]


def load(path):
    d = {}
    with open(path, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            row = {}
            for k in ITEMS:
                if r[f"q_{k}"] in OK and r[k] != "":
                    row[k] = float(r[k])
            d[r["date"]] = row
    return d


D = load(sys.argv[1])
leap = lambda y: (y % 4 == 0 and y % 100 != 0) or y % 400 == 0
YEARS = range(1978, 2026)


def days_of(y, m=None):
    a = dt.date(y, m or 1, 1)
    b = dt.date(y + (1 if (m in (None, 12)) else 0), 1 if m in (None, 12) else m + 1, 1)
    return [(a + dt.timedelta(i)).isoformat() for i in range((b - a).days)]


# 期間の値：合計・日数は「全部の日に値がある」ときだけ（欠けがあれば None）。平均は値のある日。
def period(days, k, kind):
    vals = [D.get(x, {}).get(k) for x in days]
    if kind == "mean":
        v = [x for x in vals if x is not None]
        return st.mean(v) if len(v) >= 0.9 * len(days) else None
    if any(x is None for x in vals):
        return None
    if kind == "sum":
        return sum(vals)
    return sum(1 for x in vals if kind(x))


MEASURES = {
    "降水量の合計": ("rain", "sum"),
    "日照の合計": ("sun", "sum"),
    "雨の日（1mm 以上）": ("rain", lambda x: x >= 1),
    "夏日": ("max", lambda x: x >= 25),
    "真夏日": ("max", lambda x: x >= 30),
    "冬日": ("min", lambda x: x < 0),
    "平均気温": ("temp", "mean"),
}
SUN_BREAK = lambda y0, y1: (y0 <= 1990 <= y1) or (y0 <= 2023 <= y1)  # 区切りをまたぐ組（1990 以前の型の変更は日付が未確認なので 1990 までを外す）
MAXMIN_BREAK = lambda y0, y1: y0 <= 2003 <= y1

out = []
P = out.append

# ---------- 数え 1 ----------
P("## 数え 1：1 日ぶんの見込み ÷ 前年差の標準偏差（r）\n")
P("線：r < 0.1 → 暦まるごと＋日数を添える。r ≥ 0.1 → 1 日あたりも並べる。候補 0.05・0.1・0.2。\n")
P("| 期間 | 項目 | 組の数 | 1 日ぶん | 前年差の標準偏差 | r | 0.05 | 0.1 | 0.2 |")
P("|---|---|---|---|---|---|---|---|---|")
for label, month in (("年", None), ("2 月", 2)):
    for name, (k, kind) in MEASURES.items():
        for excl in ([False, True] if k in ("sun", "max", "min") else [False]):
            vals, perday, n = [], [], 0
            for y in YEARS:
                if y == 1978:
                    continue
                if excl and ((k == "sun" and SUN_BREAK(y - 1, y)) or (k in ("max", "min") and MAXMIN_BREAK(y - 1, y))):
                    continue
                a, b = period(days_of(y, month), k, kind), period(days_of(y - 1, month), k, kind)
                if a is None or b is None:
                    continue
                vals.append(a - b)
                perday.append(a / len(days_of(y, month)))
            if len(vals) < 5:
                continue
            sd = st.stdev(vals)
            one = st.mean(perday)
            r = one / sd if sd > 0 and kind != "mean" else float("nan")
            mark = lambda t: "—" if kind == "mean" else ("1 日あたり" if r >= t else "まるごと")
            nm = name + ("（区切りの組を外す）" if excl else "")
            P(f"| {label} | {nm} | {len(vals)} | {'—' if kind == 'mean' else f'{one:.2f}'} | {sd:.2f} | {'—' if kind == 'mean' else f'{r:.3f}'} | {mark(0.05)} | {mark(0.1)} | {mark(0.2)} |")
P("")

# ---------- 数え 2 ----------
P("## 数え 2：2/29 が前年差の向きと言葉を変えた回数\n")
WB = {"year": dict(t=0.3, mm=30, share=0.1, more=1.05, less=0.95), "month": dict(t=0.5, mm=5, share=0.15, more=1.1, less=0.9)}


def r1(x, d):
    q = 10 ** d
    return math.floor(abs(x) * q + 0.5) / q * (1 if x >= 0 else -1)


def word(k, a, b, kind):
    w = WB[kind]
    if k == "temp":
        a, b = r1(a, 1), r1(b, 1)
        d = r1(a - b, 1)
        return "並み" if abs(d) < w["t"] else ("暖" if d > 0 else "涼")
    a, b = r1(a, 0), r1(b, 0)
    if k == "rain":
        d = a - b
        return "同じ" if abs(d) < max(w["mm"], b * w["share"]) else ("多" if d > 0 else "少")
    if b <= 0:
        return "?"
    return "多" if a / b > w["more"] else ("少" if a / b < w["less"] else "同じ")


P("比べ：B＝暦まるごと、M＝2/29 を外した同じ日付どうし。うるう年 Y と前年 Y−1（2/29 は Y の側）、うるう年の翌年 Y+1 と Y（2/29 は前年の側）。\n")
P("| 期間 | 項目 | 側 | 組 | 向きが変わった | 言葉が変わった | 変わった組 |")
P("|---|---|---|---|---|---|---|")
LEAPS = [y for y in range(1980, 2025) if leap(y)]
for label, month, kind in (("年", None, "year"), ("2 月", 2, "month")):
    for k, agg in (("rain", "sum"), ("sun", "sum"), ("temp", "mean")):
        for side in ("今年が うるう年", "前年が うるう年"):
            n = flips = wflips = 0
            which = []
            for L in LEAPS:
                y, p = (L, L - 1) if side.startswith("今年") else (L + 1, L)
                if y > 2025:
                    continue
                if k == "sun" and SUN_BREAK(p, y):
                    continue
                dy, dp = days_of(y, month), days_of(p, month)
                B = (period(dy, k, agg), period(dp, k, agg))
                strip = lambda ds: [x for x in ds if x[5:] != "02-29"]
                M = (period(strip(dy), k, agg), period(strip(dp), k, agg))
                if None in B or None in M:
                    continue
                n += 1
                sb, sm = B[0] - B[1], M[0] - M[1]
                f = (sb > 0) != (sm > 0) and sb != 0 and sm != 0
                wb, wm = word(k, *B, kind), word(k, *M, kind)
                flips += f
                wflips += wb != wm
                if f or wb != wm:
                    which.append(f"{y}（B {sb:+.1f} {wb}／M {sm:+.1f} {wm}）")
            P(f"| {label} | {k} | {side} | {n} | {flips} | {wflips} | {'、'.join(which) or '—'} |")
P("")
v29 = [(y, D.get(f"{y}-02-29", {})) for y in LEAPS]
P("2/29 の実測：" + "、".join(f"{y} 雨 {r.get('rain', '欠')}・日照 {r.get('sun', '欠')}・平均 {r.get('temp', '欠')}" for y, r in v29) + "\n")


# ---------- 季節の線 ----------
def md_index(md):  # 366 日の表の位置（2024 年で数える）
    return (dt.date(2024, int(md[:2]), int(md[3:])) - dt.date(2024, 1, 1)).days


def season_line(k, skip_year=None):
    acc = defaultdict(list)
    for x, r in D.items():
        y = int(x[:4])
        if y < 1978 or y > 2025 or y == skip_year or k not in r or x[5:] == "02-29":
            continue
        acc[x[5:]].append(r[k])
    mds = sorted(acc, key=md_index)
    raw = [st.mean(acc[m]) for m in mds]
    n = len(raw)
    sm = [st.mean(raw[(i + j) % n] for j in range(-15, 16)) for i in range(n)]
    line = dict(zip(mds, sm))
    line["02-29"] = (line["02-28"] + line["03-01"]) / 2
    return line


# ---------- 数え 5 ----------
P("## 数え 5：日々のばらつき（季節の線からのずれの標準偏差、℃）\n")
lines = {k: season_line(k) for k in ("temp", "max", "min", "sun", "rain")}
P("| 項目 | " + " | ".join(f"{m}月" for m in range(1, 13)) + " | 通年 |")
P("|---|" + "---|" * 13)
spread = {}
for k in ("temp", "max", "min"):
    by = defaultdict(list)
    for x, r in D.items():
        y = int(x[:4])
        if 1978 <= y <= 2025 and k in r:
            by[int(x[5:7])].append(r[k] - lines[k][x[5:]])
    spread[k] = {m: st.pstdev(v) for m, v in by.items()}
    allv = [v for m in by for v in by[m]]
    P(f"| {k} | " + " | ".join(f"{spread[k][m]:.2f}" for m in range(1, 13)) + f" | {st.pstdev(allv):.2f} |")
P("")
P("季節の傾き（線の 1 日あたりの変化、℃/日、月の中央）と、窓 ±h 日で幅が太る割合の見込み（傾き×h/2 ÷ ばらつき、平均気温）：\n")
P("| 月 | 傾き | ±3 日 | ±7 日 |")
P("|---|---|---|---|")
for m in range(1, 13):
    md = f"{m:02d}-15"
    i = md_index(md)
    keys = sorted(lines["temp"], key=md_index)
    keys = [x for x in keys if x != "02-29"]
    j = keys.index(md)
    slope = (lines["temp"][keys[(j + 1) % len(keys)]] - lines["temp"][keys[j - 1]]) / 2
    s = spread["temp"][m]
    P(f"| {m} | {slope:+.3f} | {abs(slope) * 3 / 2 / s * 100:.1f}% | {abs(slope) * 7 / 2 / s * 100:.1f}% |")
P("")

# ---------- 数え 3 ----------
P("## 数え 3：物差しの窓の幅（翌年の値が物差しに入る割合）\n")
P("物差し：T−5〜T−1 の 5 年、中心の月日の前後 (幅−1)/2 日。10〜90% 点は名目 80%、最小〜最大は名目なし。梅雨＝6/1〜7/31。\n")


def q(vs, p):
    vs = sorted(vs)
    if len(vs) == 1:
        return vs[0]
    x = p * (len(vs) - 1)
    i = int(x)
    return vs[i] + (vs[min(i + 1, len(vs) - 1)] - vs[i]) * (x - i)


WIDTHS = [1, 3, 5, 7, 11, 15]
loo = {}
P("| 項目 | ずれに直す | 幅 | 10〜90% 入る（梅雨） | （梅雨以外） | 最小〜最大 入る（梅雨） | （梅雨以外） | 2/29 中心 10〜90% |")
P("|---|---|---|---|---|---|---|---|")
for k in ("temp", "max", "min", "sun", "rain"):
    for anom in (False, True):
        for w in WIDTHS:
            h = (w - 1) // 2
            cnt = defaultdict(lambda: [0, 0])
            for T in range(1983, 2026):
                if anom and (k, T) not in loo:
                    loo[(k, T)] = season_line(k, skip_year=T)
                ln = loo.get((k, T))
                for x in days_of(T):
                    v = D.get(x, {}).get(k)
                    if v is None:
                        continue
                    c = dt.date.fromisoformat(x)
                    ref = []
                    for yy in range(T - 5, T):
                        try:
                            cc = c.replace(year=yy)
                        except ValueError:
                            cc = dt.date(yy, 2, 28)  # 2/29 の中心：前の年に 2/29 が無ければ 2/28 を中心に（窓が前後を拾う）
                        for o in range(-h, h + 1):
                            z = (cc + dt.timedelta(o)).isoformat()
                            rv = D.get(z, {}).get(k)
                            if rv is not None:
                                ref.append(rv - ln[z[5:]] if anom else rv)
                    if len(ref) < 3:
                        continue
                    vv = v - ln[x[5:]] if anom else v
                    tsu = "06-01" <= x[5:] <= "07-31"
                    g = "梅雨" if tsu else "他"
                    inq = q(ref, 0.1) <= vv <= q(ref, 0.9)
                    inm = min(ref) <= vv <= max(ref)
                    for key, val in ((("q", g), inq), (("m", g), inm)):
                        cnt[key][0] += val
                        cnt[key][1] += 1
                    if x[5:] == "02-29":
                        cnt["leap"][0] += inq
                        cnt["leap"][1] += 1
            pct = lambda key: f"{100 * cnt[key][0] / cnt[key][1]:.1f}%" if cnt[key][1] else "—"
            lp = f"{cnt['leap'][0]}/{cnt['leap'][1]}" if cnt["leap"][1] else "—"
            P(f"| {k} | {'直す' if anom else '直さない'} | {w} | {pct(('q', '梅雨'))} | {pct(('q', '他'))} | {pct(('m', '梅雨'))} | {pct(('m', '他'))} | {lp} |")
P("")

# ---------- 数え 4 ----------
P("## 数え 4：季節の軸で、判定日の早い・遅いが入れ替わる年\n")
YEAR_LEN = 365.2422
EPOCH = dt.datetime(2000, 1, 1, 12)  # 太陽年の端数の起点（どこでもよい。位置の差だけを見る）


def pos(x, axis):
    c = dt.date.fromisoformat(x)
    y = c.year
    if axis == "a":  # 月日合わせ：平年の通し日、2/29 は 59.5
        if x[5:] == "02-29":
            return 59.5
        n = (c - dt.date(y, 1, 1)).days + 1
        return n - 1 if leap(y) and c.month > 2 else n
    if axis == "b":  # 年の中の割合 × 365
        return ((c - dt.date(y, 1, 1)).days + 0.5) / (366 if leap(y) else 365) * 365
    t = (dt.datetime(c.year, c.month, c.day, 12) - EPOCH).total_seconds() / 86400
    return (t / YEAR_LEN % 1) * YEAR_LEN


def first(y, k, f, last=False, start="01-01", end="12-31"):
    ds = [x for x in days_of(y) if start <= x[5:] <= end and k in D.get(x, {}) and f(D[x][k])]
    return (ds[-1] if last else ds[0]) if ds else None


EVENTS = {
    "夏日の初日": lambda y: first(y, "max", lambda v: v >= 25),
    "真夏日の初日": lambda y: first(y, "max", lambda v: v >= 30),
    "冬日の終日（春）": lambda y: first(y, "min", lambda v: v < 0, last=True, end="06-30"),
}
P("| 判定 | 年の数 | 軸 a と b の差（中央／最大、日） | a と c の差（中央／最大） | 中央より早い・遅いが入れ替わる年（a↔b） | （a↔c） |")
P("|---|---|---|---|---|---|")
for name, f in EVENTS.items():
    rows = [(y, f(y)) for y in YEARS]
    rows = [(y, x) for y, x in rows if x]
    P_ = {ax: [pos(x, ax) for _, x in rows] for ax in "abc"}
    # c は起点がずれているので、a と中央をそろえてから比べる（位置の差だけを見る）
    shift = st.median([c - a for a, c in zip(P_["a"], P_["c"])])
    P_["c"] = [c - shift for c in P_["c"]]
    def swaps(ax):
        ma, mx = st.median(P_["a"]), st.median(P_[ax])
        return [rows[i][0] for i in range(len(rows)) if (P_["a"][i] < ma) != (P_[ax][i] < mx) or (P_["a"][i] == ma) != (P_[ax][i] == mx)]
    dab = [abs(a - b) for a, b in zip(P_["a"], P_["b"])]
    dac = [abs(a - c) for a, c in zip(P_["a"], P_["c"])]
    sb, sc = swaps("b"), swaps("c")
    P(f"| {name} | {len(rows)} | {st.median(dab):.2f}／{max(dab):.2f} | {st.median(dac):.2f}／{max(dac):.2f} | {len(sb)}（{'、'.join(map(str, sb)) or '—'}） | {len(sc)}（{'、'.join(map(str, sc)) or '—'}） |")
P("")
print("# 暦の決まり（2/29）の数え：結果\n")
print(f"材料：{sys.argv[1]}（{len(D)} 日）。線と候補は README.md（数える前に決めた）。\n")
print("\n".join(out))

# ---------- 追加の数え（結果を見たあとに足した。README の「変えた記録」）：数え 3 を月ごとに ----------
# 審査 L-14 の 1：前は別のスクリプトで出して消していた。ここから出るようにした。
def by_month():
    res = {}
    for k in ("temp", "sun"):
        for w in (1, 5, 7, 11, 15):
            h = (w - 1) // 2
            cnt, bias = defaultdict(lambda: [0, 0]), defaultdict(list)
            for T in range(1983, 2026):
                for x in days_of(T):
                    v = D.get(x, {}).get(k)
                    if v is None:
                        continue
                    c = dt.date.fromisoformat(x)
                    ref = []
                    for yy in range(T - 5, T):
                        try:
                            cc = c.replace(year=yy)
                        except ValueError:
                            cc = dt.date(yy, 2, 28)
                        for o in range(-h, h + 1):
                            rv = D.get((cc + dt.timedelta(o)).isoformat(), {}).get(k)
                            if rv is not None:
                                ref.append(rv)
                    if len(ref) < 3:
                        continue
                    cnt[c.month][0] += q(ref, 0.1) <= v <= q(ref, 0.9)
                    cnt[c.month][1] += 1
                    bias[c.month].append(v - st.median(ref))
            res[(k, w)] = ({m: 100 * a / b for m, (a, b) in cnt.items()}, {m: st.mean(b) for m, b in bias.items()})
    lines = ["\n## 追加の数え（結果を見たあとに足した）：数え 3 を月ごとに\n", "物差しは直さない（季節の線からのずれに直さない）。上段：10〜90% に入る割合。下段：翌年の値 − 物差しの中央 の平均（窓で季節がずれると、春は＋、秋は−に出る）。\n"]
    for k in ("temp", "sun"):
        lines.append(f"\n**{k}**\n\n| 幅 | " + " | ".join(f"{m}月" for m in range(1, 13)) + " |\n|---|" + "---|" * 12)
        for w in (1, 5, 7, 11, 15):
            inc, b = res[(k, w)]
            lines.append(f"| {w}（入る） | " + " | ".join(f"{inc[m]:.0f}" for m in range(1, 13)) + " |")
            lines.append(f"| {w}（ずれ） | " + " | ".join(f"{b[m]:+.2f}" for m in range(1, 13)) + " |")
    print("\n".join(lines))


by_month()
