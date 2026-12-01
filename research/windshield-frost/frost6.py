# research/windshield-frost 第4版の続き（12/2 0:20 渡辺さん「急激な温度差の方が影響を受けやすいのでは」）
#  - 5日それぞれの、晴れ始め・風の止み・雨の止みの時刻と、そのときの湿り（気温 − 露点、外側の面 − 露点）。
#  - 外側の面の下がり方（℃/時）と、露点との差が縮む速さ。結露・霜が「冷えの深さ」より「冷えの速さ×湿り」で分かれるかを見る。
#  - 雲量は1時間ごとの天気からの粗い置き方なので、天気の変わり目を ±1〜2 時間ずらしたときに結論が変わるか。
# 式と係数は frost5.py（第4版）の標準のまま。5日の記録に合わせて選んではいない。
#   PYTHONDONTWRITEBYTECODE=1 python3 frost6.py data/kochi_hourly_2026-11-20_30.csv > out/result6.md
import sys, datetime as dt
import frost, frost5
from frost5 import DAYS, REC, when, judge, run, need

WIND_DROP = 1.5   # m/s：2時間で風がこれ以上弱まったら「風の止み」とする（目安として置いた値。記録には合わせていない）

def events(rows, m):
    byt = {r["t"]: r for r in rows}
    base = dt.datetime(m.year, m.month, m.day)
    hrs = [base + dt.timedelta(hours=h) for h in range(-6, 9)]   # 前日 18時〜8時
    ev = []
    for a, b in zip(hrs, hrs[1:]):
        if byt[a]["c"] >= 0.8 and byt[b]["c"] < 0.8: ev.append(("晴れ始め", b))
    rained = [h for h in hrs if byt[h]["rained"]]
    if rained: ev.append(("雨の止み", rained[-1]))
    best = None
    for a, b in zip(hrs, hrs[2:]):
        drop = byt[a]["u"] - byt[b]["u"]
        if drop >= WIND_DROP and (best is None or drop > best[0]): best = (drop, b, byt[a]["u"], byt[b]["u"])
    if best: ev.append((f"風の止み（{best[2]:.1f}→{best[3]:.1f} m/s）", best[1]))
    return ev, byt

def rates(out, m):
    """1時間ごとの差で：外側の面の最大の下がり方、露点との差が縮む最大の速さ（前日 18時〜8時）。"""
    eve = dt.datetime(m.year, m.month, m.day) - dt.timedelta(hours=6)
    xs = [x for x in out if eve <= x["t"] <= eve + dt.timedelta(hours=14)]
    step = 120   # 30秒 × 120 ＝ 1時間
    cool = max(((xs[i]["To"] - xs[i + step]["To"], xs[i + step]["t"]) for i in range(len(xs) - step)), key=lambda v: v[0])
    close = max((((xs[i]["To"] - xs[i]["Td"]) - (xs[i + step]["To"] - xs[i + step]["Td"]), xs[i + step]["t"], xs[i]["To"] - xs[i]["Td"])
                 for i in range(len(xs) - step)), key=lambda v: v[0])
    onset = next((i for i, x in enumerate(xs) if x["cond"]), None)
    before = None
    if onset is not None and onset >= step:
        a, b = xs[onset - step], xs[onset]
        before = (a["To"] - b["To"], (a["To"] - a["Td"]) - (b["To"] - b["Td"]), a["Ta"] - a["Td"])
    return cool, close, before

def at(out, t):
    return min(out, key=lambda x: abs((x["t"] - t).total_seconds()))

if __name__ == "__main__":
    rows = frost.load(sys.argv[1])
    ms = {d: dt.date.fromisoformat(d) for d in DAYS}

    print("## 夜の変わり目（気象台の 1時間ごとの値、前日 18時〜8時）と、そのときの湿り\n")
    print(f"- 晴れ始め：天気が 曇・雨など（雲量 0.8 以上と置いた）から 晴れ（0.3）に変わった時刻。")
    print(f"- 雨の止み：降水（0.0 を含む）があった最後の時刻（その時刻までの1時間に降った）。")
    print(f"- 風の止み：2時間で風速が {WIND_DROP} m/s 以上弱まったうちで、いちばん大きく弱まった時刻（目安の値）。\n")
    print("| 朝 | 変わり目（時刻） | 気温 − 露点（気象台） | 外側の面 − 露点（計算） | 結露が始まる時刻 | 記録 |")
    print("|---|---|---|---|---|---|")
    for d, m in ms.items():
        ev, byt = events(rows, m); out = run(rows, m); j = judge(out, m)
        if not ev:
            print(f"| {m.month}/{m.day} | 変わり目なし（宵から晴れ、風も大きく変わらない） | — | — | {when(j['onset'], m)} | {REC[d]} |"); continue
        for k, (name, t) in enumerate(ev):
            x = at(out, t)
            print(f"| {f'{m.month}/{m.day}' if k == 0 else ''} | {name}（{when(t, m)}） | {byt[t]['Ta'] - byt[t]['Td']:.1f} | {x['To'] - x['Td']:+.1f} | {when(j['onset'], m) if k == 0 else ''} | {REC[d] if k == 0 else ''} |")

    print("\n## 冷えの速さと深さ（標準、気象台の観測のまま）\n")
    print("- 下がり方・縮む速さ：前日 18時〜8時で、1時間あたりいちばん大きかった値と、その1時間の終わりの時刻。")
    print("- 結露の前の1時間：結露が始まる直前の1時間に、外側の面が何℃ 下がり、露点との差が何℃ 縮んだか。そのときの 気温 − 露点。\n")
    print("| 朝 | 外側の面の最大の下がり方 | 露点との差が縮む最大の速さ（そのときの差） | 結露の前の1時間（面の下がり／差の縮み／気温−露点） | 深さ：明け方の 外側の面 − 露点 | 外側の面の最低 | 記録 |")
    print("|---|---|---|---|---|---|---|")
    for d, m in ms.items():
        out = run(rows, m); j = judge(out, m); cool, close, before = rates(out, m)
        b = "結露しない" if before is None else f"{before[0]:.1f}／{before[1]:.1f}／{before[2]:.1f}"
        print(f"| {m.month}/{m.day} | {cool[0]:.1f} ℃/時（{when(cool[1], m)}） | {close[0]:.1f} ℃/時（{when(close[1], m)}、始め {close[2]:+.1f}） | {b} | {j['gap']:+.1f} | {j['Tmin']:+.1f} | {REC[d]} |")

    print("\n## 雲量の時刻をずらしたとき（天気の変わり目を遅らせる＝正。結露の時刻／明け方の 外側の面 − 露点、＊は霜）\n")
    shifts = (-2, -1, 0, 1, 2)
    print("| ずらし | " + " | ".join(f"{ms[d].month}/{ms[d].day}" for d in DAYS) + " | 11/29 に霜が付く δ |")
    print("|---|" + "---|" * len(DAYS) + "---|")
    for s in shifts:
        cells = []
        for d in DAYS:
            j = judge(run(rows, ms[d], cloud_shift=s), ms[d])
            cells.append(f"{when(j['onset'], ms[d])}／{j['gap']:+.1f}{'＊' if j['frozen'] else ''}")
        dd = need(rows, ms["2026-11-29"], cloud_shift=s)
        print(f"| {s:+d} 時間 | " + " | ".join(cells) + f" | {dd if dd is not None else '>8'} |")

    print("\n## 11/29：雨のあと晴れた時刻だけを動かしたとき（ほかの朝は動かない。天気が 晴れ になる時刻を、気象台の 2時から前後に）\n")
    print("| 晴れ始め | 結露が始まる時刻 | 明け方の 外側の面 − 露点 | 外側の面の最低 | 霜が付く δ（露点そのまま） |"); print("|---|---|---|---|---|")
    m = ms["2026-11-29"]; base = dt.datetime(m.year, m.month, m.day)
    for clear_h in (-2, -1, 0, 1, 2, 3, 4):     # 11/29 の 0時を 0 とした、晴れ始めの時刻
        rr = [dict(r) for r in rows]
        for r in rr:
            if base - dt.timedelta(hours=6) < r["t"] <= base + dt.timedelta(hours=8):
                r["c"] = 0.3 if r["t"] >= base + dt.timedelta(hours=clear_h) else 1.0
        j = judge(run(rr, m), m); dd = need(rr, m)
        print(f"| {when(base + dt.timedelta(hours=clear_h), m)} | {when(j['onset'], m)} | {j['gap']:+.1f} | {j['Tmin']:+.1f} | {dd if dd is not None else '>8'} |")
