"""FM-01：予報がこの先動きそうかの手がかりを数え、重ねる。決め方と読み方は README.md。
使い方：python3 fm01.py <shiromatz の forecast の ZIP のフォルダ> <モデルの json のフォルダ> [--dump 書き出す json]
モデルの json：Open-Meteo Previous Runs を 1 モデル 1 回だけ読んで保存した物（temperature_2m_previous_day1〜7、Asia/Tokyo、高知）。
--dump：手がかりの計算の入力と答えを書き出す（shared/claims/forecastMove.ts と照らすため）。"""
import csv, io, json, math, os, statistics, sys
from collections import defaultdict
from datetime import date, timedelta
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "forecast-source")
sys.path.insert(0, SRC)
from fs03 import find_csv

F, MODEL_DIR = sys.argv[1], sys.argv[2]
DUMP = sys.argv[sys.argv.index("--dump") + 1] if "--dump" in sys.argv else None
D1 = timedelta(days=1)
MODELS = ["jma_gsm", "ecmwf_ifs025", "gfs_global", "icon_global"]
PERIODS = {"作る": (date(2024, 4, 1), date(2025, 10, 31)), "確かめる": (date(2025, 11, 1), date(2026, 10, 31))}
GAP, STEP, POP, BIAS_DAYS, BIAS_MIN, BIG = 1, 2, 50, 60, 40, 2


def issues():
    """(対象日, 何日前) → その日のいちばん遅い発表の max・min・pop（前日は府県、2 日前からは週間）。"""
    per = defaultdict(lambda: defaultdict(lambda: {"pop6": {}}))
    for fn in sorted(os.listdir(F)):
        raw = find_csv(open(os.path.join(F, fn), "rb").read(), f"forecast_{fn[9:15]}_390000.csv")
        for r in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))) if raw else []:
            g = lambda *k: next((r[x] for x in k if r.get(x)), "")
            rep, td = r["reportDatetime"], r["timeDefine"]
            s = per[rep][date.fromisoformat(td[:10])]
            if r["areaCode"] in ("74181", "74182"):  # 高知。2023-03 に番号が変わった
                for k, c in (("max", "Max"), ("min", "Min")):
                    if v := g(f"temps{c}", f"temp{c}"): s["wk_" + k] = float(v)
                t = g("temps", "temp")
                if t and td[11:13] == "09": s["short_max"] = float(t)
                if t and td[11:13] == "00" and td[:10] > rep[:10]: s["short_min"] = float(t)  # 当日の 00 時は最高の写し
            elif r["areaCode"] == "390000" and (p := g("pops", "pop")): s["popw"] = int(p)
    out = {}
    for rep in sorted(per):
        for t, s in per[rep].items():
            L = (t - date.fromisoformat(rep[:10])).days
            if not 1 <= L <= 7: continue
            v = out.setdefault((t, L), {})
            for k in ("max", "min"):
                x = s.get(("short_" if L == 1 else "wk_") + k)
                if x is not None: v[k] = x
            if L >= 2 and "popw" in s: v["pop"] = s["popw"]
    return out


def observed():
    out = {}
    for fn in ("fs08_obs_47893_early.csv", "fs03_obs_47893.csv"):
        for r in csv.reader(l for l in open(os.path.join(SRC, fn), encoding="utf-8") if l[0].isdigit()):
            for c, v in zip(("max", "min"), r[1:]):
                try: out.setdefault(date.fromisoformat(r[0]), {})[c] = float(v)
                except ValueError: pass
    for r in csv.DictReader(open(os.path.join(HERE, "../one-degree/data/kochi_47893_maxmin_2010-12_2026-11.csv"))):
        for k in ("max", "min"):
            if r[k] and not r["q_" + k]: out.setdefault(date.fromisoformat(r["date"]), {}).setdefault(k, float(r[k]))
    return out


def model_days():
    """(モデル, 何日前, 対象日) → 1〜24 時の 24 時間分（0 時は前の日の 24 時）。24 時間そろう日だけ。"""
    out = {}
    for m in MODELS:
        h = json.load(open(os.path.join(MODEL_DIR, m + ".json")))["hourly"]
        for L in range(1, 8):
            d = defaultdict(list)
            for x, v in zip(h["time"], h[f"temperature_2m_previous_day{L}"]):
                if v is not None: d[date.fromisoformat(x[:10]) - (D1 if x[11:13] == "00" else 0 * D1)].append(v)
            out.update({(m, L, t): v for t, v in d.items() if len(v) == 24})
    return out


FC, OBS, RAW = issues(), observed(), model_days()
f = lambda t, L, k: FC.get((t, L), {}).get(k)
PICK = {"max": max, "min": min}


def errors(m, L, t, k):
    """予報を出した日の前日から 60 日さかのぼった、予報 − 実測（比べられない日は None）。"""
    out = []
    for i in range(1, BIAS_DAYS + 1):
        u = t - L * D1 - i * D1
        a, b = RAW.get((m, L, u)), OBS.get(u, {}).get(k)
        out.append(None if a is None or b is None else PICK[k](a) - b)
    return out


def middle(L, t, k):
    v = []
    for m in MODELS:
        x, e = RAW.get((m, L, t)), [a for a in errors(m, L, t, k) if a is not None]
        if x is None or len(e) < BIAS_MIN: return None
        v.append(PICK[k](x) - sum(e) / len(e))
    return statistics.median(v)


def clues(t, L, k):
    mid, a, b, p = middle(L, t, k), f(t, L, k), f(t, L + 1, k), f(t, L, "pop")
    if mid is None or a is None or b is None or (k == "max" and p is None): return None
    return [abs(mid - a) >= GAP, abs(a - b) >= STEP] + ([p >= POP] if k == "max" else [])


def moved(t, L, k):
    a, b = f(t, L, k), f(t, 1, k)
    return None if a is None or b is None else abs(b - a) >= BIG


def days(p):
    d = p[0]
    while d <= p[1]:
        yield d
        d += D1


def boot(rows, g, base, n_=2000, block=7):
    """割合の差（g − base）の 95% の幅。日付順の 7 日ブロック。"""
    n = len(rows)
    idx = (np.random.default_rng(1).integers(0, n - block + 1, (n_, math.ceil(n / block)))[:, :, None] + np.arange(block)).reshape(n_, -1)
    def rate(c):
        N = np.array([float(bool(r and r[0] == c and r[1])) for r in rows]); D = np.array([float(bool(r and r[0] == c)) for r in rows])
        with np.errstate(all="ignore"): return N[idx].sum(1) / D[idx].sum(1)
    return np.nanpercentile(rate(g) - rate(base), [2.5, 97.5])


def table(title, cls, L, k, groups):
    for nm, p in PERIODS.items():
        rows = [None if (c := cls(t)) is None or (y := moved(t, L, k)) is None else (c, y) for t in days(p)]
        out = []
        for g in groups:
            q = [r[1] for r in rows if r and r[0] == g]
            if len(q) < 20: out.append(f"{g} {len(q)}日 不足"); continue
            ci = "" if g == groups[0] else "[{:+.0f},{:+.0f}]".format(*(100 * boot(rows, g, groups[0])))
            out.append(f"{g} {len(q)}日 {100 * sum(q) / len(q):.0f}%{ci}")
        print(title, nm, " | ".join(out))


for k in ("max", "min"):
    for L in (5, 3):
        print(f"\n## {k} {L}日前")
        table("モデルとの離れ", lambda t: None if (m := middle(L, t, k)) is None or f(t, L, k) is None else "離れる" if abs(m - f(t, L, k)) >= GAP else "近い", L, k, ["近い", "離れる"])
        table("手がかりの数", lambda t: None if (c := clues(t, L, k)) is None else str(min(sum(c), 2)), L, k, ["0", "1", "2"])
        for nm, p in PERIODS.items():
            r = [(any(c), y) for t in days(p) if (c := clues(t, L, k)) is not None and (y := moved(t, L, k)) is not None]
            hit = [c for c, y in r if y]
            print(f"手がかりのある日 {nm} {100 * sum(c for c, _ in r) / len(r):.0f}%、動いた日のうち前もって手がかりがあった {100 * sum(hit) / len(hit):.0f}%（{len(hit)}日）")

if DUMP:
    o = []
    for t in days((PERIODS["作る"][0], date(2026, 11, 30))):
        for k in ("max", "min"):
            for L in (5, 3):
                o.append(dict(target=str(t), item=k, lead=L, issue=f(t, L, k), before=f(t, L + 1, k), pop=f(t, L, "pop"), last=f(t, 1, k), moved=moved(t, L, k),
                              models={m: dict(hours=RAW.get((m, L, t)), errors=errors(m, L, t, k)) for m in MODELS}, clues=clues(t, L, k)))
    json.dump(o, open(DUMP, "w"))
    print("書き出し", len(o))
