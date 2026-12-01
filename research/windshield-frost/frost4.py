# research/windshield-frost 第3版（12/2 0:12 渡辺さんの答えを受けて）：車内の昼の暖まりを外す。
#  - 11/29 の朝は「白い霜が固まって氷になっていた」（霜の道。雨で濡れた水が凍ったのではない）。
#  - 車内は、結露が出る時刻には外の気温に近い前提でよい（日なた・日陰は関係ない）→ 車内＝気温、日射は入れない。
#  - 夜は屋根なし（空が見える割合 F_SKY は第1版のまま）。
# 係数は第1・2版の文献の値のまま。5日の記録に合わせて選んではいない。
#   PYTHONDONTWRITEBYTECODE=1 python3 frost4.py data/kochi_hourly_2026-11-20_30.csv > out/result4.md
import sys, copy, datetime as dt
import frost, frost2

YES = ("2026-11-29", "2026-11-30"); NO = ("2026-11-22", "2026-11-23", "2026-11-25")
DAYS = ("2026-11-22", "2026-11-23", "2026-11-25", "2026-11-29", "2026-11-30")
REC = {**{d: "凍っていた" for d in YES}, **{d: "凍っていなかった" for d in NO}}
NO_SUN = {}  # 日射なし（車内・ガラスとも）

def run(rows, m, **kw):
    kw.setdefault("cabin", False)          # 車内＝気温
    return frost2.run(rows, NO_SUN, m, **kw)

def judge(out, m):
    """4〜8時に、ガラスが 0℃ 以下で、しかも空気の水蒸気がガラスに霜として付く（e > 氷の飽和 e_i(Ts)）時刻があれば「霜」。"""
    am = [x for x in out if x[0].date() == m and 4 <= x[0].hour <= 8]
    low = min(am, key=lambda x: x[2])
    first = next((x for x in am if x[2] <= 0 and frost.e_from_td(x[5]) > frost.ei(x[2])), None)
    if first: state = "霜"
    elif low[2] <= 0: state = "0℃以下・乾く"
    elif any(frost.e_from_td(x[5]) > frost.ew(x[2]) for x in am): state = "露"
    else: state = "乾く"
    return dict(Ts=low[2], at=low[0].strftime("%H:%M"), state=state, first=first[0].strftime("%H:%M") if first else None,
                gap=low[5] - low[2])

def shifted(rows, d, dew="keep"):
    rr = copy.deepcopy(rows)
    for x in rr:
        x["Ta"] -= d
        x["Td"] = min(x["Td"], x["Ta"]) if dew == "keep" else x["Td"] - d
    return rr

def need(rows, m, dew="keep", step=0.1, top=8.0, **kw):
    """薊野が気象台より一律 δ℃ 冷えていたら霜になる、いちばん小さい δ（step きざみ）。"""
    k = 0
    while k * step <= top + 1e-9:
        d = round(k * step, 1)
        if judge(run(shifted(rows, d, dew), m, **kw), m)["state"] == "霜": return d
        k += 1
    return None

if __name__ == "__main__":
    rows = frost.load(sys.argv[1])
    ms = {d: dt.date.fromisoformat(d) for d in DAYS}
    rad = frost2.load_rad(sys.argv[2]) if len(sys.argv) > 2 else None

    print("## 第3版（車内＝気温、日射なし、霜の道）の朝ごとの計算：標準の係数\n")
    print("| 朝 | ガラスの最低（時刻） | 露点 − ガラス | 計算 | 第2版（車内が昼に暖まる） | 記録 |")
    print("|---|---|---|---|---|---|")
    for d, m in ms.items():
        s = judge(run(rows, m), m)
        b = frost2.summary(frost2.run(rows, rad, m)) if rad else None
        old = "—" if b is None else "{:+.1f}".format(b["Ts"])
        print(f"| {m.month}/{m.day} | {s['Ts']:+.1f}（{s['at']}） | {s['gap']:+.1f} | {s['state']} | {old} | {REC[d]} |")

    print("\n## 薊野が気象台より何℃ 冷えていれば霜になるか（一律の差 δ。係数には使わない診断）\n")
    print("- 「露点そのまま」：冷えても空気の水蒸気は同じ（雨のあとの湿りが残る側）。露点は気温を超えない。")
    print("- 「露点も同じだけ下げる」：冷えて、そのぶん水蒸気も少ない（乾いた側）。\n")
    print("| 朝 | δ（露点そのまま） | 霜が付き始める時刻 | δ（露点も下げる） | 記録 |")
    print("|---|---|---|---|---|")
    for d, m in ms.items():
        a = need(rows, m); b = need(rows, m, dew="move")
        t = judge(run(shifted(rows, a), m), m)["first"] if a is not None else "—"
        print(f"| {m.month}/{m.day} | {a if a is not None else '8℃ でも付かない'} | {t} | {b if b is not None else '8℃ でも付かない'} | {REC[d]} |")

    print("\n## 感度：係数を文献の幅で動かしたとき（露点そのまま。δ は霜になるのに要る差、小さいほど凍りやすい）\n")
    variants = [("標準（車内＝気温、Rsi 0.13、風 ×0.5、Prata、雲は天気から）", {}),
                ("内側 Rsi 0.10（上向き）", {"h_in": 10.0}), ("内側 Rsi 0.17（下向き）", {"h_in": 1 / 0.17}),
                ("車の高さの風 ×0.3", {"fu": 0.3}), ("車の高さの風 ×0.8", {"fu": 0.8}),
                ("空の式 Brutsaert", {"model": "Brutsaert"}), ("雲量を全部 0（快晴とみなす）", {"cloud_scale": 0.0}),
                ("雲量 0・風 ×0.3・Rsi 0.17（いちばん冷える組）", {"cloud_scale": 0.0, "fu": 0.3, "h_in": 1 / 0.17}),
                ("比べ：車内が気温から遅れて下がる（時定数 2.1 時間、日射なし）", {"cabin": True}),
                ("比べ：雨の経路あり（第2版 8章）", {"rain_path": True})]
    print("| 変え方 | " + " | ".join(f"{ms[d].month}/{ms[d].day}" for d in DAYS) + " | δ=0 の分かれ方 |")
    print("|---|" + "---|" * len(DAYS) + "---|")
    for name, kw in variants:
        cells, y, n = [], 0, 0
        for d in DAYS:
            s = judge(run(rows, ms[d], **kw), ms[d]); dd = need(rows, ms[d], **kw)
            cells.append(f"{s['Ts']:+.1f}{'＊' if s['state'] == '霜' else ''}（δ {dd if dd is not None else '>8'}）")
            y += d in YES and s["state"] == "霜"; n += d in NO and s["state"] == "霜"
        print(f"| {name} | " + " | ".join(cells) + f" | 凍った日 {y}/2、空振り {n}/3 |")

    a = need(rows, ms["2026-11-29"])
    print(f"\n## 11/28 夜〜11/29 朝の流れ（標準、薊野が {a}℃ 冷えていたとき。1時間ごと）\n")
    print("| 時刻 | 気温 | 露点 | ガラス | 氷の飽和に対して |"); print("|---|---|---|---|---|")
    for x in run(shifted(rows, a), ms["2026-11-29"]):
        if x[0].minute == 0 and (x[0].hour >= 18 or x[0].date() == ms["2026-11-29"]):
            dep = "付く" if x[2] <= 0 and frost.e_from_td(x[5]) > frost.ei(x[2]) else ("露" if frost.e_from_td(x[5]) > frost.ew(x[2]) and x[2] > 0 else "—")
            print(f"| {x[0].strftime('%m/%d %H:%M')} | {x[1]:.1f} | {x[5]:.1f} | {x[2]:+.1f} | {dep} |")
