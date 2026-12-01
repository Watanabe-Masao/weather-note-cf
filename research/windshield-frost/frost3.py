# research/windshield-frost 第2版＋雨の経路（12/2）。記録：凍った 11/29・11/30、凍らなかった 11/22・11/23・11/25。
# 係数は文献の値のまま。記録に合わせて選んではいない。
#   python3 frost3.py data/kochi_hourly_2026-11-20_30.csv data/kochi_radiation_2026-11-20_30.csv > out/result3.md
import sys, copy, datetime as dt
import frost, frost2

YES = ("2026-11-29", "2026-11-30"); NO = ("2026-11-22", "2026-11-23", "2026-11-25")
REC = {**{d: "凍っていた" for d in YES}, **{d: "凍っていなかった" for d in NO}}

def score(res):
    y = sum(res[d]["state"] == "凍る" for d in YES); n = sum(res[d]["state"] == "凍る" for d in NO)
    return f"凍った日 {y}/2、空振り {n}/3"

rows = frost.load(sys.argv[1]); rad = frost2.load_rad(sys.argv[2])
mornings = [dt.date(2026, 11, d) for d in range(21, 31)]
def table(kw):
    return {m.isoformat(): frost2.summary(frost2.run(rows, rad, m, **kw)) for m in mornings}

print("## 雨の経路を足したときの朝ごとの計算（第2版の係数のまま。雨のたまる量 0.25mm、「0.0」は 0.25mm とみなす）\n")
print("| 朝 | 0〜8時の降水 | ガラスの最低（時刻） | 計算（雨の経路あり） | 計算（第2版） | 記録 |"); print("|---|---|---|---|---|---|")
byt = {r["t"]: r for r in rows}
A = table({"rain_path": True}); B = table({})
for m in mornings:
    rn = [f"{h}時{'0.0' if byt[dt.datetime(m.year, m.month, m.day, h)]['rain'] == 0 else byt[dt.datetime(m.year, m.month, m.day, h)]['rain']}"
          for h in range(1, 9) if byt[dt.datetime(m.year, m.month, m.day, h)]["rained"]]
    prev = [f"前日{h}時" for h in range(18, 25) if byt[dt.datetime(m.year, m.month, m.day) - dt.timedelta(hours=24 - h)]["rained"]]
    a = A[m.isoformat()]; b = B[m.isoformat()]
    print(f"| {m.month}/{m.day} | {'・'.join(prev + rn) or 'なし'} | {a['Ts']:+.1f}（{a['at']}） | {a['state']} | {b['Ts']:+.1f}・{b['state']} | {REC.get(m.isoformat(), '—')} |")

print("\n## 感度（文献の幅で動かす。＊は凍る）\n")
variants = [("第2版（雨の経路なし）", {}), ("雨の経路（たまる量 0.25mm：傾いた屋根のくぼみの貯留）", {"rain_path": True}),
            ("雨の経路（たまる量 1mm：TEB の屋根・道路の上限）", {"rain_path": True, "store_mm": 1.0}),
            ("雨の経路（たまる量 0.05mm、推測の下限）", {"rain_path": True, "store_mm": 0.05}),
            ("雨の経路＋車内の時定数 0.7 時間", {"rain_path": True, "tau_cab_h": 0.7}),
            ("雨の経路＋内側 Rsi 0.17", {"rain_path": True, "h_in": 1 / 0.17}),
            ("雨の経路＋風 ×0.3", {"rain_path": True, "fu": 0.3}),
            ("雨の経路＋雲量を全部 0", {"rain_path": True, "cloud_scale": 0.0}),
            ("雨の経路＋雲量 0・風 ×0.3・Rsi 0.17（いちばん冷える組）", {"rain_path": True, "cloud_scale": 0.0, "fu": 0.3, "h_in": 1 / 0.17})]
print("| 変え方 | " + " | ".join(f"{m.month}/{m.day}" for m in mornings) + " | 分かれ方 |"); print("|---|" + "---|" * len(mornings) + "---|")
for name, kw in variants:
    r = table(kw)
    print(f"| {name} | " + " | ".join(f"{r[m.isoformat()]['Ts']:+.1f}{'＊' if r[m.isoformat()]['state'] == '凍る' else ''}" for m in mornings) + f" | {score(r)} |")

print("\n## 診断：薊野の気温が気象台より δ℃ 低かったら（雨の経路あり、露点はそのまま。係数には使わない）\n")
print("| δ | " + " | ".join(f"{m.month}/{m.day}" for m in mornings) + " | 分かれ方 |"); print("|---|" + "---|" * len(mornings) + "---|")
for d in (0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5):
    rr = copy.deepcopy(rows)
    for x in rr: x["Ta"] -= d; x["Td"] = min(x["Td"], x["Ta"])
    r = {m.isoformat(): frost2.summary(frost2.run(rr, rad, m, rain_path=True)) for m in mornings}
    print(f"| {d:.1f} | " + " | ".join({"凍る": "凍", "濡れる": "濡", "乾く": "乾"}[r[m.isoformat()]['state']] + f"{r[m.isoformat()]['Ts']:+.1f}" for m in mornings) + f" | {score(r)} |")

print("\n## 11/28 夜〜11/29 朝の流れ（雨の経路あり、1時間ごと）\n")
print("| 時刻 | 気温 | 露点 | 降水 | 車内 | ガラス | 水分 g/m² |"); print("|---|---|---|---|---|---|---|")
for x in frost2.run(rows, rad, dt.date(2026, 11, 29), rain_path=True):
    if x[0].minute == 0 and (x[0].hour >= 18 or x[0].date() == dt.date(2026, 11, 29)):
        b = byt.get(x[0]); rn = ("0.0" if b["rain"] == 0 else b["rain"]) if b and b["rained"] else "--"
        print(f"| {x[0].strftime('%m/%d %H:%M')} | {x[1]:.1f} | {x[5]:.1f} | {rn} | {x[4]:.1f} | {x[2]:+.1f} | {x[3]:.0f} |")
