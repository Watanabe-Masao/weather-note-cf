# research/windshield-frost 第4版（12/2 0:17 渡辺さん「凍る手前の結露の方が重要」）
#  - まず結露を当てる：ガラスの外側の面が露点（0℃以下なら霜点）を下回るか、何時から下回るか。凍るかはその次。
#  - ガラスを外側の面と内側の面の2つに分け、間に合わせガラスの熱伝導（ガラス2枚＋PVB の膜）を入れる。
#  - 車内＝気温、日射なし（第3版と同じ）。夜は屋根なし。
# 係数は文献の値。5日の記録に合わせて選んではいない。
#   PYTHONDONTWRITEBYTECODE=1 python3 frost5.py data/kochi_hourly_2026-11-20_30.csv > out/result5.md
import sys, copy, datetime as dt
import frost

# 合わせガラス（外側のガラス 2.1mm ＋ PVB 0.76mm ＋ 内側のガラス 2.1mm）
K_GLASS = 1.0      # W/mK ソーダ石灰ガラス（建築ガラスの計算で使う値。原典は未確認）
K_PVB = 0.20       # W/mK Saflex Clear（Eastman の資料、ASTM F433、65℃、0.76mm）
RHO_G, CP_G = 2500.0, 840.0
RHO_P, CP_P = 1070.0, 1980.0   # Saflex Clear の比重 1.07、比熱 1980 J/kgK（同じ資料）
H_IN = 1 / 0.13    # 内側の面と車内（ISO 6946 の Rsi 0.13）

def layers(d_out=2.1e-3, d_in=2.1e-3, d_pvb=0.76e-3, k_pvb=K_PVB):
    """面と面の間の熱の通りやすさ K（W/m²K）と、外側・内側の面の熱容量（J/m²K）。
    熱容量は各ガラス＋PVB の半分をそれぞれの面に寄せる（面の温度＝そのガラスの温度とみなす）。"""
    K = 1 / (d_out / K_GLASS + d_pvb / k_pvb + d_in / K_GLASS)
    c_pvb = RHO_P * CP_P * d_pvb / 2
    return K, RHO_G * CP_G * d_out + c_pvb, RHO_G * CP_G * d_in + c_pvb

def es_surface(T):
    return frost.ew(T) if T > 0 else frost.ei(T)

def run(rows, morning, model="Prata", fu=0.5, hc=(2.8, 3.0), h_in=H_IN, cloud_scale=1.0, dt_s=30, glass=None, cloud_shift=0, cabin_off=0.0):
    # cabin_off：車内の空気が外の気温より何℃ 低いか（12/30 外部レビュー R1。0 なら第4版と同じ「車内＝気温」）
    K, Co, Ci = layers(**(glass or {}))
    t0 = dt.datetime(morning.year, morning.month, morning.day) - dt.timedelta(hours=12)   # 前の日の 12時から（車内＝気温なので、宵までに落ち着く）
    t1 = dt.datetime(morning.year, morning.month, morning.day) + dt.timedelta(hours=9)
    byt = {r["t"]: r for r in rows}
    To = Ti = byt[t0]["Ta"]; M = 0.0; out = []; t = t0
    while t < t1:
        a = byt[t.replace(minute=0, second=0)]; b = byt[t.replace(minute=0, second=0) + dt.timedelta(hours=1)]
        f = (t.minute * 60 + t.second) / 3600
        Ta = a["Ta"] + (b["Ta"] - a["Ta"]) * f; Td = a["Td"] + (b["Td"] - a["Td"]) * f
        u = (a["u"] + (b["u"] - a["u"]) * f) * fu
        cb = byt.get(b["t"] - dt.timedelta(hours=cloud_shift), b)   # 雲量だけ時刻をずらす（正＝天気の変わり目を遅らせる側）
        c = min(1.0, cb["c"] * cloud_scale)
        e = frost.e_from_td(Td); TaK = Ta + 273.15
        Ld = frost.L_down(TaK, e, c, model)
        h = hc[0] + hc[1] * u
        Rn = frost.EPS_G * (frost.F_SKY * Ld + (1 - frost.F_SKY) * frost.SIGMA * TaK ** 4 - frost.SIGMA * (To + 273.15) ** 4)
        E = h * 0.622 / (1005 * frost.P) * (e - es_surface(To))   # 正＝外側の面に水・霜が付く
        if E < 0 and M <= 0: E = 0.0
        M = max(0.0, M + E * dt_s * 1000)
        Lh = frost.L_S if To <= 0 else frost.L_V
        q = K * (Ti - To)                                          # 内側→外側の面へ通る熱
        To += (Rn + h * (Ta - To) + q + Lh * E) / Co * dt_s
        Ti += (h_in * (Ta - cabin_off - Ti) - q) / Ci * dt_s       # 車内＝気温 − cabin_off
        t += dt.timedelta(seconds=dt_s)
        out.append(dict(t=t, Ta=Ta, Td=Td, To=To, Ti=Ti, M=M, c=c, u=u, cond=e > es_surface(To)))
    return out

def judge(out, m):
    eve = dt.datetime(m.year, m.month, m.day) - dt.timedelta(hours=6)   # 前の日の 18時から
    night = [x for x in out if x["t"] > eve]
    am = [x for x in night if x["t"].date() == m and 4 <= x["t"].hour < 8]
    onset = next((x["t"] for x in night if x["cond"]), None)
    low = min(am, key=lambda x: x["To"] - x["Td"])            # 外側の面がいちばん露点に近づいた（下回った）時刻
    frozen = next((x["t"] for x in am if x["To"] <= 0 and x["cond"]), None)
    return dict(onset=onset, gap=low["To"] - low["Td"], gap_at=low["t"], To=low["To"], dio=low["Ti"] - low["To"],
                Tmin=min(x["To"] for x in am), cond_am=any(x["cond"] for x in am), frozen=frozen,
                hours=sum(x["cond"] for x in night) * 30 / 3600)

def shifted(rows, d, dew="keep"):
    rr = copy.deepcopy(rows)
    for x in rr:
        x["Ta"] -= d
        x["Td"] = min(x["Td"], x["Ta"]) if dew == "keep" else x["Td"] - d
    return rr

def need(rows, m, what="frozen", dew="keep", step=0.1, top=8.0, **kw):
    k = 0
    while k * step <= top + 1e-9:
        d = round(k * step, 1); j = judge(run(shifted(rows, d, dew), m, **kw), m)
        if (j["frozen"] if what == "frozen" else j["cond_am"]): return d
        k += 1
    return None

YES = ("2026-11-29", "2026-11-30"); NO = ("2026-11-22", "2026-11-23", "2026-11-25")
DAYS = ("2026-11-22", "2026-11-23", "2026-11-25", "2026-11-29", "2026-11-30")
REC = {**{d: "凍っていた" for d in YES}, **{d: "凍っていなかった" for d in NO}}
def when(t, m):
    if t is None: return "付かない"
    return ("前日 " if t.date() < m else "") + t.strftime("%H:%M")

if __name__ == "__main__":
    rows = frost.load(sys.argv[1])
    ms = {d: dt.date.fromisoformat(d) for d in DAYS}
    K, Co, Ci = layers()
    print(f"合わせガラス：外 2.1mm・PVB 0.76mm・内 2.1mm、面と面の間 K = {K:.0f} W/m²K、熱容量 外 {Co/1000:.1f}・内 {Ci/1000:.1f} kJ/m²K\n")

    print("## 第4版（2層のガラス、車内＝気温、日射なし）：結露が始まる時刻と、明け方の外側の面と露点の差（標準の係数）\n")
    print("- 結露が始まる時刻：前の日の 18時から、外側の面が露点（0℃以下なら霜点）を初めて下回った時刻。")
    print("- 明け方の差：4〜8時で、外側の面 − 露点 がいちばん小さい時刻の値（負＝露点を下回って結露している）。\n")
    print("| 朝 | 結露が始まる時刻 | 18時〜9時で結露していた時間 | 明け方の 外側の面 − 露点（時刻） | 外側の面の最低 | 内側 − 外側の面 | 凍る（0℃以下で付く）時刻 | 記録 |")
    print("|---|---|---|---|---|---|---|---|")
    for d, m in ms.items():
        j = judge(run(rows, m), m)
        print(f"| {m.month}/{m.day} | {when(j['onset'], m)} | {j['hours']:.1f} 時間 | {j['gap']:+.1f}（{j['gap_at'].strftime('%H:%M')}） | {j['Tmin']:+.1f} | {j['dio']:+.2f} | {when(j['frozen'], m) if j['frozen'] else '凍らない'} | {REC[d]} |")

    print("\n## 薊野が気象台より何℃ 冷えていれば、明け方に結露するか・霜が付くか（一律の差 δ。係数には使わない診断）\n")
    print("| 朝 | 明け方に結露する δ | 霜が付く δ（露点そのまま） | 霜が付き始める時刻 | 霜が付く δ（露点も下げる） | 記録 |")
    print("|---|---|---|---|---|---|")
    for d, m in ms.items():
        c = need(rows, m, "cond"); a = need(rows, m); b = need(rows, m, dew="move")
        t = judge(run(shifted(rows, a), m), m)["frozen"] if a is not None else None
        f = lambda v: "8℃ でも付かない" if v is None else f"{v}"
        print(f"| {m.month}/{m.day} | {f(c)} | {f(a)} | {when(t, m) if t else '—'} | {f(b)} | {REC[d]} |")

    print("\n## 感度：係数を文献の幅で動かしたとき（標準以外は1つずつ変える）\n")
    print("各欄：結露が始まる時刻／明け方の 外側の面 − 露点／11/29 に霜が付く δ は右端。\n")
    variants = [("標準", {}),
                ("ガラス 外 2.5mm・内 2.1mm", {"glass": {"d_out": 2.5e-3}}),
                ("PVB の熱伝導率 0.18（Saflex Solar、抜粋）", {"glass": {"k_pvb": 0.18}}),
                ("比べ：PVB の膜の抵抗なし（ガラス 2 枚だけ）", {"glass": {"d_pvb": 1e-6}, "dt_s": 10}),
                ("内側 Rsi 0.10", {"h_in": 10.0}), ("内側 Rsi 0.17", {"h_in": 1 / 0.17}),
                ("風 ×0.3", {"fu": 0.3}), ("風 ×0.8", {"fu": 0.8}),
                ("空の式 Brutsaert", {"model": "Brutsaert"}), ("雲量を全部 0", {"cloud_scale": 0.0})]
    print("| 変え方 | " + " | ".join(f"{ms[d].month}/{ms[d].day}" for d in DAYS) + " | 11/29 に霜が付く δ |")
    print("|---|" + "---|" * len(DAYS) + "---|")
    for name, kw in variants:
        cells = []
        for d in DAYS:
            j = judge(run(rows, ms[d], **kw), ms[d])
            cells.append(f"{when(j['onset'], ms[d])}／{j['gap']:+.1f}")
        dd = need(rows, ms["2026-11-29"], **kw)
        print(f"| {name} | " + " | ".join(cells) + f" | {dd if dd is not None else '>8'} |")

    a = need(rows, ms["2026-11-29"])
    for label, rr in (("気象台の観測のまま", rows), (f"薊野が {a}℃ 冷えていたとき（露点そのまま）", shifted(rows, a))):
        print(f"\n## 11/28 夜〜11/29 朝の流れ（標準、{label}。1時間ごと）\n")
        print("| 時刻 | 気温 | 露点 | 外側の面 | 内側の面 | 外側の面 − 露点 | 結露 |"); print("|---|---|---|---|---|---|---|")
        for x in run(rr, ms["2026-11-29"]):
            if x["t"].minute == 0 and x["t"].second == 0 and (x["t"].hour >= 18 or x["t"].date() == ms["2026-11-29"]):
                print(f"| {x['t'].strftime('%m/%d %H:%M')} | {x['Ta']:.1f} | {x['Td']:.1f} | {x['To']:+.1f} | {x['Ti']:+.1f} | {x['To'] - x['Td']:+.1f} | {('霜' if x['To'] <= 0 else '露') if x['cond'] else '—'} |")
