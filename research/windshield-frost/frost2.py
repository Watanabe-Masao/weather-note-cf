# research/windshield-frost 第2版：ガラスを「車内の空気」と「夜空・外の空気」の間に置く（渡辺さん 12/1 23:28 の見立て）。
# 係数は文献の値から置き、5日の記録には合わせない（選び方は README 7章）。
#   python3 frost2.py data/kochi_hourly_2026-11-20_30.csv data/kochi_radiation_2026-11-20_30.csv > out/result2.md
import csv, math, sys, collections, datetime as dt
import frost  # 第1版の式（飽和水蒸気圧・空の長波・データの読み込み）を使う

# 車内（Gaspar ほか 2024, Heliyon 10:e26966 の駐車中の車の1点の熱のモデル：mC·dT/dt = G − H·(T − Ta)）
H_CAB = 60.0          # W/K（熱の逃げ方）
MC_CAB = 125 * 3600   # J/K（125 Wh/K）→ 時定数 mC/H ≈ 2.1 時間
G_PER_GHI = 2.5       # m²（日射の取り込み：水平面の日射の約 2.5 倍の W）
# ガラスの内側（ISO 6946 の室内側の表面の熱抵抗 Rsi：上向き 0.10、水平 0.13、下向き 0.17 m²K/W）
H_IN = 1 / 0.13       # W/m²K
ALPHA_G = 0.10        # ガラスが日射を吸う割合（合わせガラスの目安、推測）

def load_rad(path):
    out = {}
    for r in csv.DictReader(open(path, encoding="utf-8")):
        d = dt.date.fromisoformat(r["date"]); h = int(r["hour"])
        out[dt.datetime(d.year, d.month, d.day) + dt.timedelta(hours=h)] = float(r["ghi_mj"]) * 1e6 / 3600 if r["ghi_mj"] else 0.0
    return out

def run(rows, rad, morning, model="Prata", fu=0.5, hc=(2.8, 3.0), h_in=H_IN, tau_cab_h=None, cloud_scale=1.0, cabin=True, dt_s=60, rain_path=False, store_mm=0.25, trace_mm=0.25):
    mc = MC_CAB if tau_cab_h is None else H_CAB * tau_cab_h * 3600
    t0 = dt.datetime(morning.year, morning.month, morning.day) - dt.timedelta(hours=23)   # 前の日の 1時から（車内も気温と同じから始める）
    t1 = dt.datetime(morning.year, morning.month, morning.day) + dt.timedelta(hours=9)
    byt = {r["t"]: r for r in rows}
    if t0 not in byt: return None
    Ts = Tc = byt[t0]["Ta"]; M = 0.0; out = []; t = t0
    while t < t1:
        a = byt.get(t.replace(minute=0)); b = byt.get(t.replace(minute=0) + dt.timedelta(hours=1))
        f = t.minute / 60
        Ta = a["Ta"] + (b["Ta"] - a["Ta"]) * f; Td = a["Td"] + (b["Td"] - a["Td"]) * f
        u = (a["u"] + (b["u"] - a["u"]) * f) * fu; c = min(1.0, b["c"] * cloud_scale)
        ghi = rad.get(t.replace(minute=0) + dt.timedelta(hours=1), 0.0)   # その時間（n−1〜n 時）の平均
        wet = b["rain"] > 0
        if rain_path:
            # 雨の経路（12/2）：降った分をガラスの水分に足す。ガラスに残るのは「たまる量」まで（流れ落ちる分は捨てる）。
            # 「0.0」（0.5mm 未満の降水あり）は trace_mm 降ったとみなす。乾くのは下の蒸発の式（E）で。
            wet = False
            if b["rained"]:
                mm = b["rain"] if b["rain"] > 0 else trace_mm
                M = min(max(M, 0.0) + mm * 1000 * dt_s / 3600, store_mm * 1000)
        # 車内
        if cabin:
            Tc += (G_PER_GHI * ghi - H_CAB * (Tc - Ta)) / mc * dt_s
        else:
            Tc = Ta
        # ガラス
        e = frost.e_from_td(Td); TaK = Ta + 273.15; TsK = Ts + 273.15
        Ld = frost.L_down(TaK, e, c, model)
        h = hc[0] + hc[1] * u
        Rn = frost.EPS_G * (frost.F_SKY * Ld + (1 - frost.F_SKY) * frost.SIGMA * TaK ** 4 - frost.SIGMA * TsK ** 4)
        es = frost.ew(Ts) if Ts > 0 else frost.ei(Ts)
        E = h * 0.622 / (1005 * frost.P) * (e - es)
        if E < 0 and M <= 0 and not wet: E = 0.0
        if wet: M = max(M, 50.0)
        M = max(0.0, M + E * dt_s * 1000)
        Lh = frost.L_S if Ts <= 0 else frost.L_V
        Ts += (Rn + h * (Ta - Ts) + h_in * (Tc - Ts) + ALPHA_G * ghi + Lh * E) / frost.C_G * dt_s
        t += dt.timedelta(seconds=dt_s)
        out.append((t, Ta, Ts, M, Tc, Td, u, c))
    return out

def summary(out):
    am = [x for x in out if x[0].date() == out[-1][0].date() and 4 <= x[0].hour <= 8]
    tmin = min(am, key=lambda x: x[2])
    frozen = any(x[2] <= 0 and x[3] > 0 for x in am)
    eve = [x for x in out if x[0].hour == 18 and x[0].minute == 0]
    return dict(Ts=tmin[2], at=tmin[0].strftime("%H:%M"), Tc_eve=eve[0][4] - eve[0][1] if eve else None, Tc_am=tmin[4] - tmin[1],
                state="凍る" if frozen else ("濡れる" if any(x[3] > 0 for x in am) else "乾く"))

if __name__ == "__main__":
    rows = frost.load(sys.argv[1]); rad = load_rad(sys.argv[2])
    mornings = [dt.date(2026, 11, d) for d in range(21, 31)]
    REC = {"2026-11-22": "凍っていなかった", "2026-11-23": "凍っていなかった", "2026-11-25": "凍っていなかった",
           "2026-11-28": "凍っていた（日付は確かめ待ち）", "2026-11-30": "凍っていた"}
    print("## 第2版（車内つき）の朝ごとの計算：標準の係数\n")
    print("| 朝 | 前の日の日射（MJ/m²） | 車内−気温（18時） | 車内−気温（最低の時刻） | ガラスの最低（時刻） | 計算 | 第1版（車内なし） | 記録 |")
    print("|---|---|---|---|---|---|---|---|")
    for m in mornings:
        s = summary(run(rows, rad, m)); s1 = summary(run(rows, rad, m, cabin=False, h_in=0.0))
        prev = m - dt.timedelta(days=1)
        ghi_day = sum(v for k, v in rad.items() if k.date() == prev) * 3600 / 1e6
        print(f"| {m.month}/{m.day} | {ghi_day:.1f} | {s['Tc_eve']:+.1f} | {s['Tc_am']:+.1f} | {s['Ts']:+.1f}（{s['at']}） | {s['state']} | {s1['Ts']:+.1f}・{s1['state']} | {REC.get(m.isoformat(), '—')} |")
    print("\n## 感度（ガラスの最低 ℃、＊は凍る）。係数は文献の幅の中で動かした（記録に合わせて選んではいない）\n")
    variants = [("標準", {}), ("車内の時定数 0.7 時間（Horak ほか 2017 の、半分まで約 30 分）", {"tau_cab_h": 0.7}),
                ("内側 Rsi 0.10（上向き）", {"h_in": 10.0}), ("内側 Rsi 0.17（下向き）", {"h_in": 1 / 0.17}),
                ("車の高さの風 ×0.3", {"fu": 0.3}), ("車の高さの風 ×0.8", {"fu": 0.8}),
                ("空の式 Brutsaert", {"model": "Brutsaert"}), ("雲量を全部 0（快晴とみなす）", {"cloud_scale": 0.0}),
                ("雲量を全部 0 ＋ 風 ×0.3", {"cloud_scale": 0.0, "fu": 0.3})]
    print("| 変え方 | " + " | ".join(f"{m.month}/{m.day}" for m in mornings) + " | 凍った 2 日と、凍らなかった 3 日を分けたか |")
    print("|---|" + "---|" * len(mornings) + "---|")
    for name, kw in variants:
        res = {m.isoformat(): summary(run(rows, rad, m, **kw)) for m in mornings}
        cells = [f"{res[m.isoformat()]['Ts']:+.1f}{'＊' if res[m.isoformat()]['state'] == '凍る' else ''}" for m in mornings]
        yes = [d for d in ("2026-11-28", "2026-11-30") if res[d]["state"] == "凍る"]
        no = [d for d in ("2026-11-22", "2026-11-23", "2026-11-25") if res[d]["state"] == "凍る"]
        verdict = f"凍った日を {len(yes)}/2、空振り {len(no)}/3"
        print(f"| {name} | " + " | ".join(cells) + f" | {verdict} |")
    print("\n## ガラスが 0℃ まで下がるのに、気温があと何℃ 低ければよかったか（標準、4〜8時の最低で）\n")
    print("| 朝 | ガラスの最低 | 露点 − ガラス（付く側なら正） | 記録 |"); print("|---|---|---|---|")
    for m in mornings:
        out = run(rows, rad, m); am = [x for x in out if x[0].date() == m and 4 <= x[0].hour <= 8]
        x = min(am, key=lambda x: x[2])
        print(f"| {m.month}/{m.day} | {x[2]:+.1f} | {x[5] - x[2]:+.1f} | {REC.get(m.isoformat(), '—')} |")

def scan_offset(rows, rad, mornings, deltas):
    """診断：薊野の気温が気象台より δ℃ 低かったら（露点はそのまま、気温を超えない）、どの朝が凍るか。係数には使わない。"""
    import copy
    res = {}
    for d in deltas:
        rr = copy.deepcopy(rows)
        for r in rr:
            r["Ta"] -= d; r["Td"] = min(r["Td"], r["Ta"])
        res[d] = {m.isoformat(): summary(run(rr, rad, m))["state"] for m in mornings}
    return res

if __name__ == "__main__":
    print("\n## 診断：薊野の気温が気象台より δ℃ 低かったら（露点はそのまま。係数には使わない）\n")
    ds = [0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0]
    res = scan_offset(rows, rad, mornings, ds)
    print("| δ | " + " | ".join(f"{m.month}/{m.day}" for m in mornings) + " | 記録の5日と合う数 |")
    print("|---|" + "---|" * len(mornings) + "---|")
    for d in ds:
        ok = sum((res[d][k] == "凍る") == v for k, v in {"2026-11-22": False, "2026-11-23": False, "2026-11-25": False, "2026-11-28": True, "2026-11-30": True}.items())
        print(f"| {d:.1f} | " + " | ".join("凍" if res[d][m.isoformat()] == "凍る" else ("濡" if res[d][m.isoformat()] == "濡れる" else "乾") for m in mornings) + f" | {ok}/5 |")
