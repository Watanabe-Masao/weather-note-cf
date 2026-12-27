"""予報士の見方 V-10・14・15・16・25・26・27 を、高知の記録で数える。決め方は kimekata.md（値を見る前に書いた）。

    python3 count.py <obs-hourly の CSV> <geppo.py の CSV>

どちらも git に入れない。取り出し方は README.md。
"""
import sys

import numpy as np
import pandas as pd

SOUTH = {"南東", "南南東", "南", "南南西", "南西"}
CLEAR = {"晴れ", "快晴"}
CLOUDY = {"曇", "雨", "雷電", "みぞれ", "雪"}
SEASON = {12: "冬", 1: "冬", 2: "冬", 3: "春", 4: "春", 5: "春", 6: "夏", 7: "夏", 8: "夏", 9: "秋", 10: "秋", 11: "秋"}
HOURLY = (("前半", "2016-01-01", "2020-12-31"), ("後半", "2021-01-01", "2026-11-30"))
WEATHER = (("前半", "2020-03-01", "2023-02-28"), ("後半", "2023-03-02", "2026-11-30"))
GEPPO = (("前半", "2022-04-01", "2024-07-31"), ("後半", "2024-08-01", "2026-11-30"))
NEED = 30


def tables(path: str) -> dict[str, pd.DataFrame]:
    """欄ごとに、日付×時刻（1〜24）の表。"""
    h = pd.read_csv(path, dtype={"weather": str, "direction": str})
    t = {k: h.pivot(index="date", columns="time", values=k) for k in ("temp", "dew", "rain", "wind", "direction", "sun", "weather")}
    # 日照の空欄は夜。日中の欠けは marks に残るので、日中（9〜15時）がそろう日だけを使う
    return t


def verdict(first: bool | None, second: bool | None) -> str:
    if first is None or second is None:
        return "まだ言えない（日数が足りない）"
    return "確かめた" if first and second else "合わなかった" if not first and not second else "まだ言えない（片方の期間だけ）"


def weighted(hit: pd.Series, other: pd.Series, by, how) -> tuple[float, float]:
    """当てはまる日の値と、組（季節など）の数をそろえた相手の値。"""
    rest = other.groupby(by(other.index)).agg(how)
    n = pd.Series(by(hit.index)).value_counts()
    n = n[n.index.isin(rest.index)]
    return hit.agg(how), float((rest[n.index] * n).sum() / n.sum())


season = lambda index: [SEASON[int(d[5:7])] for d in index]
rate_ok = lambda a, b: bool(a >= 1.5 * b and a - b >= 0.10)
between = lambda x, a, b: x[(x.index >= a) & (x.index <= b)]


def south_start(row: pd.Series) -> float:
    """6〜8時が南寄りでなく、9〜16時に南寄りが2時間以上続きはじめた時刻。無ければ NaN。"""
    if any(row[h] in SOUTH for h in (6, 7, 8)):
        return np.nan
    return next((h for h in range(9, 16) if row[h] in SOUTH and row[h + 1] in SOUTH), np.nan)


def main(obs: str, geppo: str) -> None:
    t = tables(obs)
    temp, dew, rain, wind, way, sun, sky = (t[k] for k in ("temp", "dew", "rain", "wind", "direction", "sun", "weather"))
    day_sun = sun.sum(axis=1).where(sun[list(range(9, 16))].notna().all(axis=1))
    day_rain = rain.sum(axis=1).where(rain.notna().all(axis=1))
    fine = (day_sun >= 6) & (day_rain == 0)
    print("観測の日数", len(temp), " 日照か雨が欠けて使わない日", int((day_sun.isna() | day_rain.isna()).sum()))
    words = pd.read_csv(geppo).set_index("date")["overview"]
    print("概況の日数", len(words))
    noon_dew = dew[[12, 13, 14, 15]].mean(axis=1, skipna=False)

    # ── V-10
    print("\nV-10 冬型の日、高知は晴れて乾きやすい")
    out = []
    cold = words[[int(d[5:7]) in (11, 12, 1, 2, 3) for d in words.index]]
    table = pd.DataFrame({"w": cold, "sun": day_sun, "dew": noon_dew}).dropna()
    for name, a, b in GEPPO:
        x = between(table, a, b)
        hit = x[x.w.str.contains("冬型")]
        other = x[~x.w.str.contains("冬型|高気圧に覆われる")]
        r = ((hit.sun >= 6).mean(), (other.sun >= 6).mean())
        d = (hit.dew.median(), other.dew.median())
        ok = rate_ok(*r) and d[0] - d[1] <= -3
        out.append(ok if min(len(hit), len(other)) >= NEED else None)
        high = x[x.w.str.startswith("高気圧に覆われる。")]
        print(f"  {name} 冬型 {len(hit)}日・相手 {len(other)}日  日照6時間以上 {r[0]:.0%}／{r[1]:.0%}  昼の露点 {d[0]:.1f}／{d[1]:.1f}℃  （参考：高気圧に覆われた {len(high)}日は {(high.sun >= 6).mean():.0%}・{high.dew.median():.1f}℃）")
    print("  →", verdict(*out))

    # ── V-14
    print("\nV-14 海風が入る時刻は夏に早く冬に遅い")
    usable = way[[*range(6, 17)]].notna().all(axis=1) & fine
    start = way[usable].apply(south_start, axis=1).astype(float)
    came = start.dropna()
    out = []
    for name, a, b in HOURLY:
        x = between(came, a, b)
        s = pd.Series(season(x.index), index=x.index)
        summer, winter = x[s == "夏"], x[s == "冬"]
        out.append(bool(winter.median() - summer.median() >= 1) if min(len(summer), len(winter)) >= NEED else None)
        months = x.groupby([int(d[5:7]) for d in x.index]).agg(["median", "count"])
        everyone = between(start, a, b)
        print(f"  {name} 夏 {len(summer)}日の中央値 {summer.median():.0f}時・冬 {len(winter)}日 {winter.median():.0f}時  月ごと " + " ".join(f"{m}月{int(r['median'])}時({int(r['count'])})" for m, r in months.iterrows()) + f"  晴れた日 {len(everyone)}日のうち海風と読めた日 {len(x)}日")
    print("  →", verdict(*out))

    # ── V-15
    print("\nV-15 海風が入ると気温の上がりが鈍り、露点が上がる")
    calm = way[usable][~way[usable].apply(lambda r: any(r[h] in SOUTH and r[h + 1] in SOUTH for h in range(9, 16)), axis=1)].index
    out = []
    for name, a, b in HOURLY:
        got = {}
        for key, v in (("temp", temp), ("dew", dew)):
            rows, base = [], {}
            for h in range(10, 15):
                change = v[h + 1] - v[h - 1]
                hits = came.index[(came == h) & (came.index >= a) & (came.index <= b)]
                rows += [(int(d[5:7]), h, change[d]) for d in hits if pd.notna(change[d])]
                c = change[[d for d in calm if a <= d <= b]].dropna()
                for m, g in c.groupby([int(d[5:7]) for d in c.index]):
                    if len(g) >= 5:
                        base[(m, h)] = (g.median(), len(g))
            f = pd.DataFrame(rows, columns=["m", "h", "x"])
            f = f[[(m, h) in base for m, h in zip(f.m, f.h)]]
            got[key] = (f.x.median(), float(np.mean([base[(m, h)][0] for m, h in zip(f.m, f.h)])), len(f))
        (ta, tb, n), (da, db, _) = got["temp"], got["dew"]
        n_other = len([d for d in calm if a <= d <= b])
        out.append(bool(tb - ta >= 0.5 and da - db >= 0.5) if min(n, n_other) >= NEED else None)
        print(f"  {name} {n}日・相手 {n_other}日  2時間の気温の上がり {ta:+.1f}／{tb:+.1f}℃  露点の変わり {da:+.1f}／{db:+.1f}℃")
    print("  →", verdict(*out))

    # ── V-16
    print("\nV-16 高気圧のへりでは、雲より先に露点が上がる")
    out = []
    rise = (dew[18] - dew[12]).dropna()
    for name, a, b in GEPPO:
        x = between(pd.DataFrame({"w": words, "rise": rise}).dropna(), a, b)
        hit = x[x.w.str.startswith("高気圧に覆われる") & x.w.str.contains("湿った空気")]
        other = x[x.w == "高気圧に覆われる。"]
        r = weighted((hit.rise >= 3).astype(float), (other.rise >= 3).astype(float), season, "mean")
        first, late, none = 0, 0, 0
        for d in hit.index:
            wet = next((h for h in range(13, 25) if pd.notna(dew.at[d, h]) and dew.at[d, h] - dew.at[d, 12] >= 2), None)
            cloud = next((h for h in range(13, 24) if sky.at[d, h] in CLOUDY and sky.at[d, h + 1] in CLOUDY), None)
            if wet is None or cloud is None:
                none += 1
            elif wet < cloud:
                first += 1
            else:
                late += 1
        lead = first / (first + late) if first + late else 0
        enough = min(len(hit), len(other), first + late) >= NEED
        out.append((rate_ok(*r) and lead >= 0.6) if enough else None)
        print(f"  {name} {len(hit)}日・相手 {len(other)}日  露点が3℃以上上がった {r[0]:.0%}／{r[1]:.0%}  露点が先 {first}日・雲が先か同じ {late}日・どちらかが無い {none}日（先の割合 {lead:.0%}）")
    print("  →", verdict(*out))

    # ── V-25
    print("\nV-25 雨の間は、昼でも気温が上がらない")
    begin = {}
    for d, r in rain.iterrows():
        h = next((h for h in range(9, 15) if r[h] >= 0.5 and (r[[h - 3, h - 2, h - 1]] == 0).all()), None)
        if h:
            begin[d] = h
    dry = day_rain.index[day_rain == 0]
    out = []
    for name, a, b in HOURLY:
        base, rows = {}, []
        for h in range(9, 15):
            change = temp[h + 1] - temp[h - 1]
            c = change[[d for d in dry if a <= d <= b]].dropna()
            for m, g in c.groupby([int(d[5:7]) for d in c.index]):
                base[(m, h)] = g.median()
            rows += [(int(d[5:7]), h, change[d]) for d, s in begin.items() if s == h and a <= d <= b and pd.notna(change[d])]
        mine = float(np.median([x for *_, x in rows]))
        other = float(np.mean([base[(m, h)] for m, h, _ in rows]))
        up = np.mean([x > 0 for *_, x in rows])
        out.append(bool(mine - other <= -1 and mine <= 0) if len(rows) >= NEED else None)
        print(f"  {name} {len(rows)}日  2時間の気温の変わり {mine:+.1f}℃・雨の無い日 {other:+.1f}℃  それでも上がった日 {up:.0%}")
    print("  →", verdict(*out))

    # ── V-26・V-27：夜（21〜24時と次の日の1〜6時）
    order = list(temp.index)
    nights = []
    for d, n in zip(order, order[1:]):
        w = [sky.at[d, h] for h in (21, 22, 23, 24)] + [sky.at[n, h] for h in range(1, 7)]
        v = [wind.at[d, h] for h in (21, 22, 23, 24)] + [wind.at[n, h] for h in range(1, 7)]
        low = temp.loc[n, list(range(1, 9))]
        if any(pd.isna(x) for x in [*w, *v, *low, temp.at[d, 18], dew.at[d, 18]]):
            continue
        nights.append((d, sum(x in CLEAR for x in w), sum(x in CLOUDY for x in w), np.mean(v), low.min() - dew.at[d, 18], temp.at[d, 18] - temp.at[n, 6]))
    nt = pd.DataFrame(nights, columns=["date", "clear", "cloudy", "wind", "below", "drop"]).set_index("date")
    print("\nV-26 夜の冷えは、夕方の露点のあたりで鈍る／V-27 晴れと弱い風の、どちらも効く")
    a26, sky27, wind27 = [], [], []
    for name, a, b in WEATHER:
        x = between(nt, a, b).copy()
        x["s"] = season(x.index)
        x["calm"] = x.wind <= x.groupby("s").wind.transform("median")
        clear, cloudy = x[x.clear >= 8], x[x.cloudy >= 8]
        cc = clear[clear.calm]
        share = (cc.below <= -2).mean()
        a26.append(bool(share <= 0.20) if len(cc) >= NEED else None)
        p = weighted(cc["drop"], cloudy[cloudy.calm]["drop"], season, "median")
        q = weighted(cc["drop"], clear[~clear.calm]["drop"], season, "median")
        sky27.append(bool(p[0] - p[1] >= 2) if min(len(cc), int(cloudy.calm.sum())) >= NEED else None)
        wind27.append(bool(q[0] - q[1] >= 1) if min(len(cc), int((~clear.calm).sum())) >= NEED else None)
        print(f"  {name} 晴れて風の弱い夜 {len(cc)}・曇って弱い {int(cloudy.calm.sum())}・晴れて強い {int((~clear.calm).sum())}")
        print(f"     V-26 最低が18時の露点より2℃以上低い夜 {share:.0%}（最低−露点の中央値 {cc.below.median():+.1f}℃、曇りの夜は {cloudy.below.median():+.1f}℃）")
        print(f"     V-27 18時から6時の下がり  晴れて弱い {p[0]:.1f}℃・曇って弱い {p[1]:.1f}℃・晴れて強い {q[1]:.1f}℃")
    print("  → V-26", verdict(*a26))
    print("  → V-27 晴れ", verdict(*sky27), "／風", verdict(*wind27))


if __name__ == "__main__":
    main(*sys.argv[1:3])
