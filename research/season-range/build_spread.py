# 寒暖差・日照・露点の「この時季の幅」の表を作る（道B 季節の物差し 順2、2026-12-26）。作り方と比べた結果は spread.md。
#
# 暦の日ごとに、最近 5 年の同じ月日の前後 15 日を集めて、日数・いちばん小さい値・10・25・75・90% 点・いちばん大きい値を出す。
#   寒暖差：日最高 − 日最低（research/standing-normal/data。資料不足の日は使わない）
#   日照：1 時間ごとの日照時間の合計。0 時間の日の日数も数える（9〜15 時のどこかが欠けた日は使わない。朝と夜の空欄は、日が出ていない時間）
#   露点：1 時間ごとの露点 24 個の平均（1 つでも欠けた日は使わない）
# 入力：npm run shelf -- csv obs-hourly --from 2021-11-01 --to 2026-10-31 --out /tmp/h.csv（リポジトリには入れない）
#   python3 -I research/season-range/build_spread.py /tmp/h.csv shared/seasonSpread.ts shared/recentDays.ts
# 3 つ目は、何番目か・上位の日付・図の元に使う日ごとの値（shared/claims/recentRank.ts）。雨（1 時間ごとの値の合計。1 つでも欠けた日は使わない）もここに入れる。
# 作り直し：年に 1 回ほど、気温の表（research/standing-normal/build_usual.py）と同じ 5 年にそろえる。
import collections, csv, datetime as dt, math, os, sys

HALF, QS = 15, (0.1, 0.25, 0.75, 0.9)
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "standing-normal", "data")
src, out, out_days = sys.argv[1:4]


def num(s):
    s = (s or "").split("#")[0].replace(")", "").strip()
    return None if not s or "]" in s else float(s)


def r1(x):
    return math.floor(x * 10 + 0.5) / 10


day = {"range": {}, "sun": {}, "dew": {}}
for name in ("fs08_obs_47893_early.csv", "fs03_obs_47893.csv"):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        for r in csv.DictReader(f, fieldnames=["date", "max", "min"]):
            hi, lo = (num(r["max"]), num(r["min"])) if r["date"] not in (None, "date") else (None, None)
            if hi is not None and lo is not None:
                day["range"][r["date"].strip()] = round(hi - lo, 1)
hours = collections.defaultdict(list)
with open(src, encoding="utf-8") as f:
    for r in csv.DictReader(f):
        hours[r["date"]].append(r)
rain = {}
for d, rows in hours.items():
    if len(rows) != 24:
        continue
    if all(r["rain"] != "" for r in rows):
        rain[d] = round(sum(float(r["rain"]) for r in rows), 1)
    if all(r["sun"] != "" for r in rows if 9 <= int(r["time"]) <= 15):
        day["sun"][d] = round(sum(float(r["sun"]) for r in rows if r["sun"]), 1)
    if all(r["dew"] != "" for r in rows):
        # 0.1℃ の刻みの整数で足す（小数の誤差で、ちょうど半分の丸めが変わらないように。shared/claims/seasonSpread.ts の dewMeanOf と同じ）
        day["dew"][d] = r1(sum(round(float(r["dew"]) * 10) for r in rows) / 240)

first, last = min(hours), max(hours)
MDS = [(dt.date(2024, 1, 1) + dt.timedelta(days=i)).strftime("%m-%d") for i in range(366)]


def quant(xs, p):
    k = (len(xs) - 1) * p
    f, c = math.floor(k), math.ceil(k)
    return round(xs[f] + (xs[c] - xs[f]) * (k - f), 2)


table = {}
for item, series in day.items():
    by = collections.defaultdict(list)
    for d, v in series.items():
        if first <= d <= last:
            by[d[5:]].append(v)
    table[item] = []
    for i in range(366):
        win = sorted(v for t in range(-HALF, HALF + 1) for v in by[MDS[(i + t) % 366]])
        table[item].append([len(win), win.count(0) if item == "sun" else 0, win[0], *(quant(win, q) for q in QS), win[-1]])

used = "・".join(f"{n} {sum(first <= d <= last for d in day[k])} 日" for k, n in (("range", "寒暖差"), ("sun", "日照"), ("dew", "露点")))
with open(out, "w", encoding="utf-8") as f:
    f.write("// 自動で作った表（research/season-range/build_spread.py）。手で直さない。\n")
    f.write(f"// 寒暖差・日照・露点の「この時季の幅」：{first}〜{last}（使えた日：{used}）から。\n")
    f.write("// 出典：気象庁 過去の気象データ（高知 47893、日別値と 1 時間ごとの値）を加工。\n\n")
    f.write("/** 暦の日の前後 15 日：[日数, 0 時間の日数（日照だけ。ほかは 0）, いちばん小さい値, 10%, 25%, 75%, 90%, いちばん大きい値]。 */\n")
    f.write("export type SpreadBand = readonly [number, number, number, number, number, number, number, number];\n")
    f.write("/** range：寒暖差（℃）。sun：日照時間（時間）。dew：露点の一日の平均（℃）。 */\nexport type SpreadItem = \"range\" | \"sun\" | \"dew\";\n\n")
    f.write("export interface SeasonSpread {\n  station: string;\n  /** 元の値の期間。この中の日は、自分や後の日が混ざるので、この表と比べない。 */\n  from: string;\n  to: string;\n")
    f.write("  /** 暦の日（\"01-01\"〜\"12-31\"、うるう日を含む 366 日）の順。 */\n  p: Record<SpreadItem, readonly SpreadBand[]>;\n}\n\n")
    f.write(f'export const SEASON_SPREAD: readonly SeasonSpread[] = [\n  {{\n    station: "47893",\n    from: "{first}",\n    to: "{last}",\n    p: {{\n')
    for item, rows in table.items():
        f.write(f"      {item}: [\n")
        for i in range(0, 366, 3):
            f.write("        " + " ".join("[" + ", ".join(f"{x:g}" for x in q) + "]," for q in rows[i : i + 3]) + "\n")
        f.write("      ],\n")
    f.write("    },\n  },\n];\n")
print("wrote", out, used)

dates = [(dt.date.fromisoformat(first) + dt.timedelta(days=i)).isoformat() for i in range((dt.date.fromisoformat(last) - dt.date.fromisoformat(first)).days + 1)]
with open(out_days, "w", encoding="utf-8") as f:
    f.write("// 自動で作った表（research/season-range/build_spread.py）。手で直さない。\n")
    f.write(f"// 「この時季の幅」の表（shared/rainRange.ts・shared/seasonSpread.ts）の元の、日ごとの値：{first}〜{last}。何番目か・上位の日付・図の元に使う（shared/claims/recentRank.ts）。\n")
    f.write("// 出典：気象庁 過去の気象データ（高知 47893、日別値と 1 時間ごとの値）を加工。\n")
    f.write("import type { SpreadItem } from \"./seasonSpread\";\n\n")
    f.write("export interface RecentDays {\n  station: string;\n  from: string;\n  to: string;\n  /** from の日から 1 日ずつ。使えない日は null。rain：降水量（mm）。 */\n  v: Record<SpreadItem | \"rain\", readonly (number | null)[]>;\n}\n\n")
    f.write(f'export const RECENT_DAYS: readonly RecentDays[] = [\n  {{\n    station: "47893",\n    from: "{first}",\n    to: "{last}",\n    v: {{\n')
    for item, series in (("rain", rain), *day.items()):
        f.write(f"      {item}: [\n")
        for i in range(0, len(dates), 31):
            f.write("        " + ", ".join("null" if d not in series else f"{series[d]:g}" for d in dates[i : i + 31]) + ",\n")
        f.write("      ],\n")
    f.write("    },\n  },\n];\n")
