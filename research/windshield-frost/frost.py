# research/windshield-frost：フロントガラスの夜の温度と、水・霜の付き方の計算（理論の式）。
# 入力：data/kochi_hourly_2026-11-20_30.csv（気象庁「過去の気象データ」高知 1時間ごとの値）
#   python3 frost.py data/kochi_hourly_2026-11-20_30.csv > out/result.md
import csv, math, sys, collections, datetime as dt

SIGMA = 5.670374e-8
EPS_G = 0.90      # ガラスの長波の放射率（ソーダ石灰ガラス 0.84〜0.92 の中ほど。推測で置く）
F_SKY = 0.90      # 空が見える割合（傾き約30°のガラス：(1+cos30°)/2≈0.93、車体の陰を少し引く）
C_G = 2500 * 840 * 0.005  # ガラスの熱容量 J/m²K（密度×比熱×厚さ5mm＝10.5 kJ/m²K）
P = 1013.0        # hPa
L_V, L_S = 2.50e6, 2.834e6  # 凝結熱・昇華熱 J/kg

def ew(t):  # 水の飽和水蒸気圧 hPa（WMO CIMO Guide, Annex 4.B）
    return 6.112 * math.exp(17.62 * t / (243.12 + t))
def ei(t):  # 氷
    return 6.112 * math.exp(22.46 * t / (272.62 + t))
def e_from_td(td):
    return ew(td)

# 晴れた空の放射率（Ta: K、e: hPa）
def eps_prata(Ta, e):
    w = 46.5 * e / Ta
    return 1 - (1 + w) * math.exp(-math.sqrt(1.2 + 3 * w))
def eps_brutsaert(Ta, e):
    return 1.24 * (e / Ta) ** (1 / 7)
def L_dilley(Ta, e):  # W/m² を直接
    w = 4650 * (e / 10) / Ta  # e: kPa、w: cm
    return 59.38 + 113.7 * (Ta / 273.16) ** 6 + 96.96 * math.sqrt(w / 25)
def L_down(Ta, e, c, model):
    if model == "Dilley":
        Lc = L_dilley(Ta, e); ec = Lc / (SIGMA * Ta ** 4)
    else:
        ec = eps_prata(Ta, e) if model == "Prata" else eps_brutsaert(Ta, e)
    ea = (1 - 0.84 * c) * ec + 0.84 * c   # Unsworth & Monteith (1975) の雲の補正
    return ea * SIGMA * Ta ** 4

CLOUD = {"快晴": 0.0, "晴れ": 0.3, "薄曇": 0.8, "曇": 1.0, "雨": 1.0, "霧雨": 1.0, "雪": 1.0, "霧": 1.0}

def load(path):
    rows = []
    for r in csv.DictReader(open(path, encoding="utf-8")):
        d = dt.date.fromisoformat(r["date"]); h = int(r["hour"])
        t = dt.datetime(d.year, d.month, d.day) + dt.timedelta(hours=h)
        wind = None if r["wind"] in ("", "×") else float(r["wind"])
        rain = 0.0 if r["rain"] in ("", "--") else float(r["rain"])
        # 気象台の「0.0」は 0.5mm に足りない降水があった（「--」は降水なし）。気象庁「値欄の記号の説明」
        rained = r["rain"] not in ("", "--")
        rows.append(dict(t=t, Ta=float(r["temp"]), Td=float(r["dew"]), u=wind, c=CLOUD.get(r["weather"], 1.0), wx=r["weather"], rain=rain, rained=rained))
    # 欠けた風速は前後の平均
    for i, r in enumerate(rows):
        if r["u"] is None: r["u"] = (rows[i - 1]["u"] + rows[i + 1]["u"]) / 2
    return rows

def night(rows, morning, model="Prata", fu=0.5, hc=(2.8, 3.0), cloud_scale=1.0, dt_s=60):
    """morning の前日 18:00 から morning 9:00 まで。ガラス温度 Ts（℃）と水分 M（g/m²、正＝付いた水か氷）。"""
    t0 = dt.datetime(morning.year, morning.month, morning.day) - dt.timedelta(hours=6)
    t1 = dt.datetime(morning.year, morning.month, morning.day) + dt.timedelta(hours=9)
    byt = {r["t"]: r for r in rows}
    if t0 not in byt: return None
    Ts = byt[t0]["Ta"]; M = 0.0; ice = 0.0; out = []
    t = t0
    while t < t1:
        a = byt.get(t.replace(minute=0)); b = byt.get(t.replace(minute=0) + dt.timedelta(hours=1))
        if a is None or b is None: break
        f = t.minute / 60
        Ta = a["Ta"] + (b["Ta"] - a["Ta"]) * f; Td = a["Td"] + (b["Td"] - a["Td"]) * f
        u = (a["u"] + (b["u"] - a["u"]) * f) * fu; c = min(1.0, b["c"] * cloud_scale)   # 雲・天気はその時間の値（n−1〜n 時）
        wet = b["rain"] > 0
        e = e_from_td(Td); TaK = Ta + 273.15; TsK = Ts + 273.15
        Ld = L_down(TaK, e, c, model)
        h = hc[0] + hc[1] * u
        Rn = EPS_G * (F_SKY * Ld + (1 - F_SKY) * SIGMA * TaK ** 4 - SIGMA * TsK ** 4)   # 正＝ガラスが受け取る
        H = h * (Ta - Ts)
        es = ew(Ts) if Ts > 0 else ei(Ts)
        # 水蒸気のやりとり（ルイスの関係で h から物質の移る係数を作る）：kg/m²/s
        E = h * 0.622 / (1005 * P) * (e - es)    # e・es は hPa、P も hPa なので比で効く
        if E < 0 and M <= 0 and not wet: E = 0.0   # 乾いたガラスからは蒸発しない
        Lh = L_S if Ts <= 0 else L_V
        if wet: M = max(M, 50.0)  # 雨で濡れている
        M = max(0.0, M + E * dt_s * 1000)
        # 付いた水が 0℃以下で凍る（凍った量の割合を記録）
        if Ts <= 0 and M > 0: ice = M
        elif Ts > 0.5: ice = 0.0
        Ts += (Rn + H + Lh * E) / C_G * dt_s
        t += dt.timedelta(seconds=dt_s)
        out.append((t, Ta, Ts, M, ice, Td, u, c))
    return out

def morning_summary(out):
    am = [x for x in out if 4 <= x[0].hour <= 8]
    tmin = min(am, key=lambda x: x[2])
    frozen = [x for x in am if x[2] <= 0 and x[3] > 0]
    wet = any(x[3] > 0 for x in am)
    state = "凍る" if frozen else ("濡れる" if wet else "乾く")
    return dict(Tsmin=tmin[2], Ta_at=tmin[1], at=tmin[0].strftime("%H:%M"), state=state, Mmax=max(x[3] for x in am))

def reference(rows, morning, A=4.0, B=0.5, tau=0.5, dt_h=1 / 6):
    """渡辺さんの参考の式（A・B・τ）。雲量は入らない。"""
    t0 = dt.datetime(morning.year, morning.month, morning.day) - dt.timedelta(hours=6)
    byt = {r["t"]: r for r in rows}
    Ts = byt[t0]["Ta"]; M = 0.0; t = t0; res = []
    while t < dt.datetime(morning.year, morning.month, morning.day, 9):
        a = byt[t.replace(minute=0)]; b = byt[t.replace(minute=0) + dt.timedelta(hours=1)]; f = t.minute / 60
        Ta = a["Ta"] + (b["Ta"] - a["Ta"]) * f; Td = a["Td"] + (b["Td"] - a["Td"]) * f; u = a["u"] + (b["u"] - a["u"]) * f
        Tst = Ta - A / (1 + B * u)
        Ts = Tst + (Ts - Tst) * math.exp(-dt_h / tau)
        e = ew(Td); es = ew(Ts) if Ts > 0 else ei(Ts)
        M = max(0.0, M + (e - es) * dt_h)
        t += dt.timedelta(hours=dt_h); res.append((t, Ts, M))
    am = [x for x in res if 4 <= x[0].hour <= 8]
    frozen = any(x[1] <= 0 and x[2] > 0 for x in am)
    return min(x[1] for x in am), ("凍る" if frozen else ("濡れる" if any(x[2] > 0 for x in am) else "乾く"))

if __name__ == "__main__":
    rows = load(sys.argv[1])
    days = sorted({r["t"].date() for r in rows})
    mornings = [d for d in days if (dt.datetime(d.year, d.month, d.day) - dt.timedelta(hours=6)) in {r["t"] for r in rows} and d > days[0] and dt.datetime(d.year, d.month, d.day, 9) in {r['t'] for r in rows}]
    TRUTH = {"2026-11-28": "凍っていた（渡辺さん）", "2026-11-30": "凍っていた（渡辺さん）"}
    print("## 朝ごとの計算（標準：Prata＋Unsworth & Monteith、h＝2.8＋3.0u、車の高さの風＝観測の 0.5 倍、天気から雲量）\n")
    print("| 朝 | 観測 4〜8時の気温の最低／露点 | 天気（0〜8時） | 計算のガラスの最低（時刻） | 計算の状態 | 参考の式のガラスの最低・状態 | 渡辺さんの記録 |")
    print("|---|---|---|---|---|---|---|")
    byt = {r["t"]: r for r in rows}
    for m in mornings:
        out = night(rows, m); s = morning_summary(out)
        obs = [byt[dt.datetime(m.year, m.month, m.day, h)] for h in range(4, 9)]
        wx = collections.Counter(byt[dt.datetime(m.year, m.month, m.day, h)]["wx"] for h in range(1, 9))
        rt, rs = reference(rows, m)
        print(f"| {m.month}/{m.day} | {min(o['Ta'] for o in obs):.1f}℃／{min(o['Td'] for o in obs):.1f}℃ | {'・'.join(f'{k}{v}' for k, v in wx.most_common())} | {s['Tsmin']:+.1f}℃（{s['at']}） | {s['state']} | {rt:+.1f}℃・{rs} | {TRUTH.get(m.isoformat(), '—')} |")
    print("\n## 感度（朝ごとのガラスの最低 ℃。状態が「凍る」なら ＊）\n")
    variants = [("標準", {}), ("空の式 Brutsaert", {"model": "Brutsaert"}), ("空の式 Dilley", {"model": "Dilley"}),
                ("風 ×0.3", {"fu": 0.3}), ("風 ×0.8", {"fu": 0.8}), ("対流 5.7＋3.8u（McAdams）", {"hc": (5.7, 3.8)}),
                ("雲量を全部 0（快晴とみなす）", {"cloud_scale": 0.0}), ("雲量を全部 1（曇り）", {"cloud_scale": 99})]
    print("| 変え方 | " + " | ".join(f"{m.month}/{m.day}" for m in mornings) + " |")
    print("|---|" + "---|" * len(mornings))
    for name, kw in variants:
        cells = []
        for m in mornings:
            s = morning_summary(night(rows, m, **kw))
            cells.append(f"{s['Tsmin']:+.1f}{'＊' if s['state'] == '凍る' else ''}")
        print(f"| {name} | " + " | ".join(cells) + " |")
    # 11/30 の夜の流れ
    print("\n## 11/29 夜〜11/30 朝の流れ（標準、1時間ごと）\n")
    print("| 時刻 | 気温 | 露点 | 車の高さの風 | 雲量 | ガラス | 水分 g/m² |"); print("|---|---|---|---|---|---|---|")
    for x in night(rows, dt.date(2026, 11, 30)):
        if x[0].minute == 0: print(f"| {x[0].strftime('%m/%d %H:%M')} | {x[1]:.1f} | {x[5]:.1f} | {x[6]:.1f} | {x[7]:.1f} | {x[2]:+.1f} | {x[3]:.0f} |")
