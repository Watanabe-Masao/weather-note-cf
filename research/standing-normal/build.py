# 気温の立ち位置の「ふつう〜かなり」の境目の表を作る（inbox-1・Q17、2026-12-01 渡辺さん。判断材料は R16、#601）。
#
# 境目：その日の前後15日（31日の幅、年をまたいでつなぐ）に入る日の「平年との差の大きさ」|実績 − その日の平年値| の
#        50%・80%・95% 点。50% までが「ふつう」、80% までが「やや」、95% までが「高め・低め」、その先が「かなり」。
# 入力（data/）：
#   - fs03_obs_47893.csv・fs08_obs_47893_early.csv：気象庁 過去の気象データ 高知（47893）日最高・日最低、2021-11-01〜2026-10-31
#     （research/forecast-source から写した。R16 の A と同じ）
#   - kochi_daily_2024-12_2026-11.csv：同じ表の日平均・最高・最低、2024-12-01〜2026-11-29（R15、R16 の B。平均はこれだけ）
#   - kochi_normals_1991-2020.csv：気象庁 平年値（日ごとの値）1991〜2020年 高知（R16）
# 出力：../../shared/normalSpread.ts（366日 × 平均・最高・最低 × 3つの点）。
# 作り直し：年に1回ほど、data/ の実績を足してから `python3 research/standing-normal/build.py`。
# 値の比べは表示の桁（DS-08）：実績も平年値も小数1桁、差も小数1桁に丸めてから。
import csv, datetime as dt, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
OUT = os.path.join(HERE, "..", "..", "shared", "normalSpread.ts")
HALF = 15
PS = (0.5, 0.8, 0.95)


def r1(x):
    return math.floor(x * 10 + 0.5) / 10


def rows(path, fields=None):
    with open(os.path.join(DATA, path), encoding="utf-8") as f:
        for r in csv.DictReader(f, fieldnames=fields):
            if r.get("date") in (None, "date"):
                continue
            yield r


def num(s):
    s = (s or "").split("#")[0].replace(")", "").strip()
    if not s or "]" in s:  # 資料不足は使わない（DS-10）
        return None
    return float(s)


normal = {}
with open(os.path.join(DATA, "kochi_normals_1991-2020.csv"), encoding="utf-8") as f:
    for r in csv.DictReader(f):
        normal[r["md"]] = {"temp": float(r["mean"]), "max": float(r["max"]), "min": float(r["min"])}
assert len(normal) == 366, len(normal)

obs = {"max": {}, "min": {}, "temp": {}}
for name in ("fs08_obs_47893_early.csv", "fs03_obs_47893.csv"):
    for r in rows(name, ["date", "max", "min"]):
        d = dt.date.fromisoformat(r["date"].strip())
        for k in ("max", "min"):
            v = num(r[k])
            if v is not None:
                obs[k][d] = v
for r in rows("kochi_daily_2024-12_2026-11.csv"):
    d = dt.date.fromisoformat(r["date"])
    v = num(r["mean"])
    if v is not None:
        obs["temp"][d] = v

# 暦の上の位置（うるう年の 2024 年で数える：2/29 も1日として持つ）
MDS = [(dt.date(2024, 1, 1) + dt.timedelta(days=i)).strftime("%m-%d") for i in range(366)]
POS = {md: i for i, md in enumerate(MDS)}


def pos(d):
    return POS[d.strftime("%m-%d")]


def quant(xs, p):
    xs = sorted(xs)
    k = (len(xs) - 1) * p
    f, c = math.floor(k), math.ceil(k)
    return xs[f] + (xs[c] - xs[f]) * (k - f)


table = {}
counts = {}
spans = {}
for k, series in obs.items():
    gaps = [(pos(d), abs(r1(v - normal[d.strftime("%m-%d")][k]))) for d, v in series.items()]
    out = []
    ns = []
    for i in range(366):
        xs = [g for p, g in gaps if min((p - i) % 366, (i - p) % 366) <= HALF]
        ns.append(len(xs))
        out.append([r1(quant(xs, p)) for p in PS])
    table[k] = out
    counts[k] = (min(ns), max(ns))
    ds = sorted(series)
    spans[k] = (ds[0].isoformat(), ds[-1].isoformat(), len(ds))

# 年ごとの「平年との差」の平均（ⓘ のグラフ、ui-10）：1年の 9割以上の日がそろう年と、いちばん新しい年（途中まで）だけ。
yearly = []
for y in sorted({d.year for d in obs["max"]}):
    row = {"year": y}
    for k in ("max", "min"):
        gs = [r1(v - normal[d.strftime("%m-%d")][k]) for d, v in obs[k].items() if d.year == y]
        row[k] = r1(sum(gs) / len(gs)) if gs else None
        row["n"] = len(gs)
    last = max(d for d in obs["max"] if d.year == y)
    row["to"] = last.month
    yearly.append(row)
newest = yearly[-1]["year"]
yearly = [r for r in yearly if r["n"] >= 329 or r["year"] == newest]

with open(OUT, "w", encoding="utf-8") as f:
    f.write("// 自動で作った表（research/standing-normal/build.py）。手で直さない。\n")
    f.write("// 気温の立ち位置の「ふつう〜かなり」の境目（inbox-1・Q17、2026-12-01）：その日の前後15日に入る日の\n")
    f.write("// 「平年との差の大きさ」|実績 − 平年値| の 50%・80%・95% 点（℃）。平年値は気象庁 1991〜2020年。\n")
    for k in ("max", "min", "temp"):
        a, b, n = spans[k]
        f.write(f"//   {k}：実績 {a}〜{b}（{n}日）、1日あたり {counts[k][0]}〜{counts[k][1]}個から\n")
    f.write("// 出典：気象庁 過去の気象データ（高知 47893、日別値・平年値）。\n\n")
    f.write("export interface NormalSpread {\n  station: string;\n  /** 実績の期間（ⓘ に書く）。 */\n  period: Record<\"max\" | \"min\" | \"temp\", string>;\n")
    f.write("  /** 暦の日（\"01-01\"〜\"12-31\"、2/29 を含む 366 日）の順。[50%, 80%, 95%]。 */\n  p: Record<\"max\" | \"min\" | \"temp\", readonly (readonly [number, number, number])[]>;\n")
    f.write("  /** 年ごとの「平年との差」の平均（℃、最高・最低）。to はその年のいちばん新しい月（途中の年は 12 より小さい）。 */\n  yearly: readonly { year: number; to: number; max: number; min: number }[];\n}\n\n")
    f.write("export const NORMAL_SPREAD: readonly NormalSpread[] = [\n  {\n    station: \"47893\",\n    period: {\n")
    for k in ("max", "min", "temp"):
        a, b, _ = spans[k]
        f.write(f"      {k}: \"{a[:7]}〜{b[:7]}\",\n")
    f.write("    },\n    p: {\n")
    for k in ("max", "min", "temp"):
        f.write(f"      {k}: [\n")
        for i in range(0, 366, 6):
            f.write("        " + " ".join(f"[{q[0]}, {q[1]}, {q[2]}]," for q in table[k][i : i + 6]) + "\n")
        f.write("      ],\n")
    f.write("    },\n    yearly: [\n")
    for r in yearly:
        f.write(f"      {{ year: {r['year']}, to: {r['to']}, max: {r['max']}, min: {r['min']} }},\n")
    f.write("    ],\n  },\n];\n")
print("wrote", OUT, counts, spans)
