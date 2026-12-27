"""段1：決め方は kimekata.md。
使い方：python3 dan1.py <材料のフォルダ> [--check]
材料：spread/（棚 ensemble-spread）・past/（棚 forecast-past）・fc/（控え forecast）・model/（棚 model-prev と model-days）・obs.csv（棚 obs-daily の csv）・jma12.html（気象庁の12月の頁）
--check：そろっている日の数と、2つの出どころの照らし合わせだけを出す（突き合わせた値は出さない）。"""
import csv, glob, gzip, io, json, re, sys
from datetime import date, datetime, timedelta

D1 = timedelta(days=1)
FIRST, LAST = date(2026, 9, 26), date(2026, 12, 26)
DAYS = [FIRST + D1 * i for i in range((LAST - FIRST).days + 1)]
ENS = {"ecmwf": "ecmwf_ifs025_ensemble_mean", "gefs": "ncep_gefs025_ensemble_mean", "icon": "dwd_icon_eps_ensemble_mean_seamless"}
MODELS = ["jma_gsm", "ecmwf_ifs025", "gfs_global", "icon_global"]
HOURS = {"max": range(11, 16), "min": range(3, 9)}
SHIFTS = range(14, 79)


def mean(xs):
    return sum(xs) / len(xs)


def ranks(xs):
    """同じ値は真ん中の順位（0〜1）。"""
    return [(sum(y < x for y in xs) + (sum(y == x for y in xs) - 1) / 2) / (len(xs) - 1) for x in xs]


def local(v, half=15):
    """前後 half 日の中での順位（0〜1）。無い日は None。"""
    out = []
    for i, x in enumerate(v):
        near = [y for y in v[max(0, i - half) : i + half + 1] if y is not None]
        out.append(None if x is None else (sum(y < x for y in near) + (sum(y == x for y in near) - 1) / 2) / (len(near) - 1))
    return out


def spearman(a, b):
    p = [(x, y) for x, y in zip(a, b) if x is not None and y is not None]
    x, y = ranks([q[0] for q in p]), ranks([q[1] for q in p])
    mx, my = mean(x), mean(y)
    sxy = sum((i - mx) * (j - my) for i, j in zip(x, y))
    return sxy / (sum((i - mx) ** 2 for i in x) * sum((j - my) ** 2 for j in y)) ** 0.5


def judge(split, out, adjust=True):
    """split：割れ、out：外れか動き（どちらも日の並び、無い日は None）。"""
    both = [a is not None and b is not None for a, b in zip(split, out)]
    s = [a if k else None for a, k in zip(split, both)]
    o = [b if k else None for b, k in zip(out, both)]
    r = local(s) if adjust else local(s, len(s))
    ro = local(o) if adjust else o
    hi = [x for x, k in zip(o, r) if k is not None and k >= 2 / 3]
    lo = [x for x, k in zip(o, r) if k is not None and k <= 1 / 3]
    rho = spearman(r, ro)
    over = sum(spearman(r[k:] + r[:k], ro) >= rho for k in SHIFTS)
    diff = mean(hi) - mean(lo)
    return {"n": sum(both), "hi": mean(hi), "lo": mean(lo), "nhi": len(hi), "nlo": len(lo), "diff": diff, "rho": rho, "place": over + 1,
            "two": (sum(x >= 2 for x in hi), sum(x >= 2 for x in lo)), "ok": diff >= 0.5 and over + 1 <= 3}


def jsons(pattern):
    for p in sorted(glob.glob(pattern, recursive=True)):
        yield p, json.loads(gzip.open(p).read())["hourly"]


def spreads(root):
    """(モデル, 何日前, 日時) → 気温の広がり。"""
    out = {}
    for name, model in ENS.items():
        for p, h in jsons(f"{root}/spread/**/{model}.json.gz"):
            day = re.search(r"\d{4}-\d\d-\d\d", p)[0]
            for L in range(1, 8):
                line = h[f"temperature_2m_spread_previous_day{L}"]
                if len(line) != len(h["time"]) or len(set(h["time"])) != len(h["time"]): raise ValueError(f"{p}：時刻と値の数が違うか、同じ時刻が2つある")
                for t, v in zip(h["time"], line):
                    if v is not None and t[:10] == day: out[name, L, t] = v
    return out


def split_of(S, day, item, L, names=tuple(ENS), hours=None):
    v = [S.get((m, L, f"{day}T{h:02d}:00")) for m in names for h in hours or HOURS[item]]
    return None if None in v else mean(v)


def past(root):
    """(対象日, 何日前) → {max, min}。棚 forecast-past の週間予報。"""
    out = {}
    for p in sorted(glob.glob(f"{root}/past/**/2026-*.csv.gz", recursive=True)):
        for r in csv.DictReader(io.StringIO(gzip.open(p).read().decode("utf-8-sig"))):
            if r["areaCode"] not in ("74181", "74182"): continue
            put(out, r["reportDatetime"], r["timeDefine"][:10], "max", r.get("tempsMax") or r.get("tempMax"))
            put(out, r["reportDatetime"], r["timeDefine"][:10], "min", r.get("tempsMin") or r.get("tempMin"))
    return out


def put(out, rep, day, item, v):
    t = date.fromisoformat(day)
    L = (t - date.fromisoformat(rep[:10])).days
    if v in (None, "") or not 2 <= L <= 7: return
    cell = out.setdefault((t, L), {})
    if item in cell and cell[item][0] == rep and cell[item][1] != float(v): raise ValueError(f"{rep} の発表の {day} {item} に、違う値が2つある")
    if item not in cell or cell[item][0] <= rep: cell[item] = (rep, float(v))


def telegrams(root):
    """控えの週間天気予報（VPFW50）。"""
    out = {}
    for p in sorted(glob.glob(f"{root}/fc/**/*VPFW50*", recursive=True)):
        x = gzip.open(p).read().decode()
        rep = re.search(r"<ReportDateTime>(.*?)<", x)[1]
        for block in re.findall(r"<TimeSeriesInfo>.*?</TimeSeriesInfo>", x, re.S):
            if 'type="最高気温"' not in block: continue
            if re.findall(r"<Station>.*?<Code[^>]*>(\d+)<", block, re.S) != ["74182"]: raise ValueError(f"{p}：気温の地点が高知（74182）だけではない")
            when = dict(re.findall(r'<TimeDefine timeId="(\d+)">\s*<DateTime>(\d{4}-\d\d-\d\d)', block))
            for item, word in (("max", "最高気温"), ("min", "最低気温")):
                for i, v in re.findall(rf'<jmx_eb:Temperature type="{word}" unit="度" refID="(\d+)"[^>/]*>(-?\d+)<', block): put(out, rep, when[i], item, v)
    return out


def observed(root):
    out = {}
    for r in csv.DictReader(open(f"{root}/obs.csv")):
        if re.search(r"(^|;)(max|min)=", r["marks"]): raise ValueError(f"{r['date']} の最高か最低に、品質の印がある")
        out[date.fromisoformat(r["date"])] = {k: float(r[k]) for k in ("max", "min")}
    for row in re.findall(r'<tr class="mtx"[^>]*>(.*?)</tr>', open(f"{root}/jma12.html").read(), re.S):
        c = [re.sub("<[^>]+>", "", x).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
        # 品質の印が付いた値は float にならず、ここで止まる
        if c and c[0].isdigit() and c[7]: out[date(2026, 12, int(c[0]))] = {"max": float(c[7]), "min": float(c[8])}
    return out


def widths(root, obs):
    """(日, 項目) → 4つのモデルの幅（3日前、直前60日のずれを引いてから）。"""
    V = {}
    for m in MODELS:
        H = {}
        for p, h in jsons(f"{root}/model/**/{m}.json.gz"):
            H.update({t: v for t, v in zip(h["time"], h["temperature_2m_previous_day3"]) if v is not None})
        for d in [DAYS[0] - D1 * i for i in range(70, 0, -1)] + DAYS:
            v = [H.get((datetime(d.year, d.month, d.day) + timedelta(hours=k)).isoformat(timespec="minutes")) for k in range(1, 25)]
            if None not in v: V[m, d] = {"max": max(v), "min": min(v)}
    out = {}
    for d in DAYS:
        for item in HOURS:
            fixed = []
            for m in MODELS:
                gap = [V[m, e][item] - obs[e][item] for e in (d - D1 * k for k in range(4, 64)) if (m, e) in V and e in obs]
                if (m, d) in V and len(gap) >= 40: fixed.append(V[m, d][item] - mean(gap))
            out[d, item] = max(fixed) - min(fixed) if len(fixed) == len(MODELS) else None
    return out


def main(root, check):
    S, P, T, O = spreads(root), past(root), telegrams(root), observed(root)
    pairs = [(P[k][i][1], T[k][i][1]) for k in P if k in T for i in ("max", "min") if i in P[k] and i in T[k] and P[k][i][0] == T[k][i][0]]
    print(f"2つの出どころの照らし合わせ：同じ発表 {len(pairs)} 件、違い {sum(a != b for a, b in pairs)} 件")
    if any(a != b for a, b in pairs): raise ValueError("同じ発表の値が、2つの出どころで違う")
    F = {k: {i: max(c[i] for c in (P.get(k, {}), T.get(k, {})) if i in c) for i in ("max", "min") if any(i in c for c in (P.get(k, {}), T.get(k, {})))} for k in {**P, **T}}
    fc = lambda d, L, i: F.get((d, L), {}).get(i, (None, None))[1]
    gap = lambda a, b: None if a is None or b is None else abs(a - b)
    miss = lambda i, L: [gap(fc(d, L, i), O.get(d, {}).get(i)) for d in DAYS]
    move = lambda i, L: [gap(fc(d, L, i), fc(d, 2, i)) for d in DAYS]
    sp = lambda i, L, **k: [split_of(S, d, i, L, **k) for d in DAYS]
    W = widths(root, O)
    wide = lambda i: [W[d, i] for d in DAYS]
    if check:
        have = lambda v: sum(x is not None for x in v)
        for i in HOURS:
            print(i, "割れ", {L: have(sp(i, L)) for L in (3, 4, 5, 6)}, "予報", {L: sum(fc(d, L, i) is not None for d in DAYS) for L in (2, 3, 5)}, "実際", sum(d in O for d in DAYS), "4つの幅", have(wide(i)))
        return
    jp = {"max": "最高", "min": "最低"}
    def show(name, r, judged=False):
        print(f"{name}｜{r['n']}日｜割れた日 {r['hi']:.2f}℃（{r['nhi']}日）そろった日 {r['lo']:.2f}℃（{r['nlo']}日）差 {r['diff']:+.2f}｜関係 {r['rho']:+.2f} {r['place']}番/66｜2℃以上 {r['two'][0]}・{r['two'][1]}日" + ("｜" + ("見込みあり" if r["ok"] else "決められない") if judged else ""))
        return r["ok"]
    cases = [("外れ", i, L, miss(i, L)) for i in HOURS for L in (3, 5)] + [("動き", i, 5, move(i, 5)) for i in HOURS]
    print("## 判定する6組")
    ok = sum(show(f"{k} {jp[i]} {L}日前", judge(sp(i, L + 1), v), True) for k, i, L, v in cases)
    print(f"全体：6組のうち {ok} 組 → {'見込みあり' if ok >= 3 else '決められない'}")
    print("## モデルどうしの割れと同じ物か（3日前）")
    for i in HOURS:
        rho = spearman(local(sp(i, 3)), local(wide(i)))
        print(f"{jp[i]}：順位相関 {rho:+.2f} → {'ほぼ同じ物を見ている' if rho >= 0.7 else '違う物も見ている'}")
    print("## 参考（判定に使わない）")
    for k, i, L, v in cases:
        n = f"{k} {jp[i]} {L}日前"
        for m in ENS: show(f"{n}・{m} だけ", judge(sp(i, L + 1, names=(m,)), v))
        show(f"{n}・0〜23時の平均", judge(sp(i, L + 1, hours=range(24)), v))
        show(f"{n}・1日新しい計算", judge(sp(i, L), v))
        show(f"{n}・季節を除かない", judge(sp(i, L + 1), v, adjust=False))
    for i in HOURS:
        show(f"動き {jp[i]} 3日前", judge(sp(i, 4), move(i, 3)))
        show(f"外れ {jp[i]} 3日前・4つのモデルの幅", judge(wide(i), miss(i, 3)))


if __name__ == "__main__":
    main(sys.argv[1], "--check" in sys.argv)
