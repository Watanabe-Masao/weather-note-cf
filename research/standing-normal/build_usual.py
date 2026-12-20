# 「ふつう」の物差しの表を作る（2026-12-20 渡辺さん：「ふつう」は平年を通さず、いまの気候でこの時季に実際によく出る範囲）。
# 作り方と、案を比べた結果は usual.md（比べの元 compare_usual.py）。
#
# 中心：最近 5 年の実際の値で、日ごとに前後 15 日（31 日の幅、年をまたいでつなぐ）の真ん中を取り、それをさらに前後 15 日でならした線（案 B）。
#       平年値は使わない。
# 境目：日ごとに、前後 15 日の窓に入る日の「実際の値 − その日の中心」の 2.5・10・25・75・90・97.5% 点を取り、前後 15 日でならして中心に足す。
#       25〜75% が「ふつう」（真ん中の半分）、10〜90% が「やや」、2.5〜97.5% が「高め・低め」、その外が「かなり」。
# 入力（data/）：fs08_obs_47893_early.csv・fs03_obs_47893.csv（気象庁 過去の気象データ 高知 47893、日最高・日最低、2021-11-01〜2026-10-31）。
#   平均気温は実績が 2 年分しか無いので作らない（12/20 渡辺さん：5 年そろうまで段を出さない）。
# 出力：../../shared/usualRange.ts（366 日 × 最高・最低 × 7 つの点、℃、小数 1 桁）。
# 作り直し：年に 1 回ほど、data/ の実績を足し、いちばん新しい 5 年にそろえてから `python3 research/standing-normal/build_usual.py`。
import csv, datetime as dt, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
OUT = os.path.join(HERE, "..", "..", "shared", "usualRange.ts")
HALF = 15
QS = (0.025, 0.1, 0.25, 0.75, 0.9, 0.975)


def r1(x):
    return math.floor(x * 10 + 0.5) / 10


def num(s):
    s = (s or "").split("#")[0].replace(")", "").strip()
    if not s or "]" in s:  # 資料不足・疑問値は使わない（DS-10）
        return None
    return float(s)


obs = {"max": {}, "min": {}}
for name in ("fs08_obs_47893_early.csv", "fs03_obs_47893.csv"):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        for r in csv.DictReader(f, fieldnames=["date", "max", "min"]):
            if r["date"] in (None, "date"):
                continue
            d = dt.date.fromisoformat(r["date"].strip())
            for k in ("max", "min"):
                v = num(r[k])
                if v is not None:
                    obs[k][d] = v

MDS = [(dt.date(2024, 1, 1) + dt.timedelta(days=i)).strftime("%m-%d") for i in range(366)]
POS = {md: i for i, md in enumerate(MDS)}
pos = lambda d: POS[d.strftime("%m-%d")]
near = lambda p, i: min((p - i) % 366, (i - p) % 366) <= HALF


def quant(xs, p):
    xs = sorted(xs)
    k = (len(xs) - 1) * p
    f, c = math.floor(k), math.ceil(k)
    return xs[f] + (xs[c] - xs[f]) * (k - f)


def ring_mean(xs):
    return [sum(xs[(i + t) % 366] for t in range(-HALF, HALF + 1)) / (2 * HALF + 1) for i in range(366)]


table, counts, spans = {}, {}, {}
for k, series in obs.items():
    by = [[] for _ in range(366)]
    for d, v in series.items():
        by[pos(d)].append(v)
    win = [[v for p in range(366) if near(p, i) for v in by[p]] for i in range(366)]
    center = ring_mean([quant(w, 0.5) for w in win])
    res = [[] for _ in range(366)]
    for d, v in series.items():
        res[pos(d)].append(v - center[pos(d)])
    rwin = [[r for p in range(366) if near(p, i) for r in res[p]] for i in range(366)]
    qs = [ring_mean([quant(w, q) for w in rwin]) for q in QS]
    rows = []
    for i in range(366):
        c = center[i]
        lo95, lo80, lo50, hi50, hi80, hi95 = (c + qs[j][i] for j in range(6))
        rows.append([r1(lo95), r1(lo80), r1(lo50), r1(c), r1(hi50), r1(hi80), r1(hi95)])
    table[k] = rows
    counts[k] = (min(len(w) for w in win), max(len(w) for w in win))
    ds = sorted(series)
    spans[k] = (ds[0].isoformat(), ds[-1].isoformat(), len(ds))

with open(OUT, "w", encoding="utf-8") as f:
    f.write("// 自動で作った表（research/standing-normal/build_usual.py）。手で直さない。\n")
    f.write("// 「ふつう」の物差し（2026-12-20 渡辺さん）：最近 5 年の実際の値だけで作る（平年値は使わない）。作り方と案の比べは research/standing-normal/usual.md。\n")
    for k in ("max", "min"):
        a, b, n = spans[k]
        f.write(f"//   {k}：実績 {a}〜{b}（{n}日）、窓 1 つあたり {counts[k][0]}〜{counts[k][1]}個から\n")
    f.write("// 出典：気象庁 過去の気象データ（高知 47893、日別値）。平均気温は実績が 2 年分しか無いので持たない。\n\n")
    f.write("/** 1 日の物差し（℃）：[2.5%, 10%, 25%, 中心, 75%, 90%, 97.5%]。25〜75% が「ふつう」。 */\n")
    f.write("export type UsualBand = readonly [number, number, number, number, number, number, number];\n\n")
    f.write("export interface UsualRange {\n  station: string;\n  /** 実績の期間（ⓘ に書く）。 */\n  period: Record<\"max\" | \"min\", string>;\n")
    f.write("  /** 暦の日（\"01-01\"〜\"12-31\"、2/29 を含む 366 日）の順。 */\n  p: Record<\"max\" | \"min\", readonly UsualBand[]>;\n}\n\n")
    f.write("export const USUAL_RANGE: readonly UsualRange[] = [\n  {\n    station: \"47893\",\n    period: {\n")
    for k in ("max", "min"):
        a, b, _ = spans[k]
        f.write(f"      {k}: \"{a[:7]}〜{b[:7]}\",\n")
    f.write("    },\n    p: {\n")
    for k in ("max", "min"):
        f.write(f"      {k}: [\n")
        for i in range(0, 366, 3):
            f.write("        " + " ".join("[" + ", ".join(str(x) for x in q) + "]," for q in table[k][i : i + 3]) + "\n")
        f.write("      ],\n")
    f.write("    },\n  },\n];\n")
print("wrote", OUT, counts, spans)
