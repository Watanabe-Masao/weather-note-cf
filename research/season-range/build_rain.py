# 雨の、前後 30 日の幅の表を作る（道B 季節の物差し 順2、2026-12-26）。作り方と比べた結果は rain.md。
#
# 暦の日ごとに、最近 5 年の同じ月日の前後 30 日を集めて、日数・雨の日（1mm 以上）の日数と、雨の日だけの日降水量の 25・50・75・90% 点・いちばん多い量を出す。
# 入力：倉庫の棚から取り出した 1 時間ごとの観測（リポジトリには入れない）。
#   npm run shelf -- csv obs-hourly --from 2021-11-01 --to 2026-10-31 --out /tmp/h.csv
#   python3 -I research/season-range/build_rain.py /tmp/h.csv shared/rainRange.ts
# 作り直し：年に 1 回ほど、気温の表（research/standing-normal/build_usual.py）と同じ 5 年にそろえる。
import collections, csv, datetime as dt, math, sys

HALF, WET, QS = 30, 1.0, (0.25, 0.5, 0.75, 0.9)
src, out = sys.argv[1:3]

hours = collections.defaultdict(list)
with open(src, encoding="utf-8") as f:
    for r in csv.DictReader(f):
        hours[r["date"]].append(r["rain"])
# 24 時間のうち 1 つでも欠けた日は使わない
day = {d: round(sum(map(float, v)), 1) for d, v in hours.items() if len(v) == 24 and "" not in v}

MDS = [(dt.date(2024, 1, 1) + dt.timedelta(days=i)).strftime("%m-%d") for i in range(366)]
by = {md: [] for md in MDS}
for d, v in day.items():
    by[d[5:]].append(v)


def quant(xs, p):
    k = (len(xs) - 1) * p
    f, c = math.floor(k), math.ceil(k)
    return round(xs[f] + (xs[c] - xs[f]) * (k - f), 2)


rows = []
for i in range(366):
    win = [v for t in range(-HALF, HALF + 1) for v in by[MDS[(i + t) % 366]]]
    wet = sorted(v for v in win if v >= WET)
    rows.append([len(win), len(wet), *(quant(wet, q) for q in QS), wet[-1]])

first, last = min(hours), max(hours)
with open(out, "w", encoding="utf-8") as f:
    f.write("// 自動で作った表（research/season-range/build_rain.py）。手で直さない。\n")
    f.write(f"// 雨の、前後 30 日の幅：{first}〜{last}（使えた日 {len(day)}・欠けのある日 {len(hours) - len(day)}）の日降水量（1 時間ごとの値の合計）から。\n")
    f.write("// 出典：気象庁 過去の気象データ（高知 47893、1 時間ごとの値）を加工。\n\n")
    f.write("/** 暦の日の前後 30 日：[日数, 雨の日（1mm 以上）の日数, 雨の日の量の 25%, 50%, 75%, 90%, いちばん多い量]（mm）。 */\n")
    f.write("export type RainBand = readonly [number, number, number, number, number, number, number];\n\n")
    f.write("export interface RainRange {\n  station: string;\n  /** 元の値の期間。この中の日は、自分や後の日が混ざるので、この表と比べない。 */\n  from: string;\n  to: string;\n")
    f.write("  /** 暦の日（\"01-01\"〜\"12-31\"、うるう日を含む 366 日）の順。 */\n  p: readonly RainBand[];\n}\n\n")
    f.write(f'export const RAIN_RANGE: readonly RainRange[] = [\n  {{\n    station: "47893",\n    from: "{first}",\n    to: "{last}",\n    p: [\n')
    for i in range(0, 366, 3):
        f.write("      " + " ".join("[" + ", ".join(f"{x:g}" for x in q) + "]," for q in rows[i : i + 3]) + "\n")
    f.write("    ],\n  },\n];\n")
print("wrote", out, first, last, len(day))
