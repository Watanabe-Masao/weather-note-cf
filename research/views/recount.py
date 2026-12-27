"""見方7つの数え直し。決め方は minaoshi.md（値を見る前に書いた）。元の数え方は count.py のまま残す。

    python3 recount.py <obs-hourly の CSV> <geppo.py の CSV>
"""
import sys

import numpy as np
import pandas as pd

from count import CLEAR, CLOUDY, GEPPO, HOURLY, NEED, SOUTH, WEATHER, between, rate_ok, season, south_start, tables, verdict

GAUGE = (("移設前", "2016-01-01", "2023-02-28"), ("移設後", "2023-03-03", "2026-11-30"))
month = lambda d: int(d[5:7])


def spread(hits: list, controls: dict) -> dict:
    """hits: (日, 組, 値)。controls: 組 → 日ごとの値。相手の無い組は両方から外す。"""
    used = [(d, k, x) for d, k, x in hits if len(controls.get(k, ()))]
    days = set().union(*(controls[k].index for _, k, _ in used)) if used else set()
    mids = np.array([controls[k].median() for _, k, _ in used])
    xs = np.array([x for *_, x in used])
    v = np.concatenate([controls[k].to_numpy() for _, k, _ in used])
    w = np.concatenate([np.full(len(controls[k]), 1 / len(controls[k])) for _, k, _ in used])
    i = np.argsort(v, kind="stable")
    middle = v[i][np.searchsorted(np.cumsum(w[i]) / w.sum(), 0.5 - 1e-12)]
    return {
        "n": len(used), "out": len(hits) - len(used), "days": len(days), "least": min(len(controls[k]) for _, k, _ in used),
        "mine": float(np.median(xs)), "a": float(mids.mean()), "b": float(middle), "c": float(np.median(xs - mids)),
        "up": int((xs > 0).sum()), "same": int((xs == 0).sum()), "down": int((xs < 0).sum()),
    }


def cells(change: dict, days, a: str, b: str) -> dict:
    """組（月・時刻）→ 相手の日ごとの値。"""
    got = {}
    for h, c in change.items():
        c = c[[d for d in days if a <= d <= b]].dropna()
        for m, g in c.groupby([month(d) for d in c.index]):
            got[(m, h)] = g
    return got


def even(hit: pd.Series, other: pd.Series, key, how) -> tuple[float, float, int, dict]:
    """組の数でそろえる。相手の無い組は、当てはまる日の側からも外す。"""
    k, o = pd.Series(key(hit.index), hit.index), pd.Series(key(other.index), other.index)
    keep = hit[k.isin(set(o))]
    rest = other.groupby(o).agg(how)
    count = {s: (int((k == s).sum()), int((o == s).sum())) for s in sorted(set(k))}
    return keep.agg(how), float(np.mean([rest[s] for s in k[keep.index]])), len(hit) - len(keep), count


def main(obs: str, geppo: str) -> None:
    raw = pd.read_csv(obs, dtype=str)
    t = tables(obs)
    temp, dew, rain, wind, way, sun, sky = (t[k] for k in ("temp", "dew", "rain", "wind", "direction", "sun", "weather"))
    want = [str(d.date()) for d in pd.date_range("2016-01-01", "2026-11-30")]
    print("── 材料")
    print("  あるはずの日", len(want), " ある日", len(temp), " 抜けた日", len(set(want) - set(temp.index)), " 余分な日", len(set(temp.index) - set(want)))
    print("  同じ日と時刻の重なり", int(raw.duplicated(["date", "time"]).sum()), " 24時間そろわない日", int((raw.groupby("date").time.nunique() != 24).sum()))
    marks = raw.marks.fillna("")
    for k in ("temp", "dew", "rain", "wind", "direction", "sun", "weather"):
        m = marks.str.extract(rf"(?:^|\s|;|,){k}=(\S+?)(?:;|,|$|\s)")[0].dropna()
        m = m[m != "--"]
        print(f"  {k} の印 {len(m)}個（{raw.date[m.index].nunique()}日）：×{int((m == '×').sum())}・準正常 {int(m.str.endswith(')').sum())}・資料不足 {int(m.str.endswith(']').sum())}")
    words = pd.read_csv(geppo).set_index("date")["overview"]
    want = [str(d.date()) for d in pd.date_range("2022-04-01", "2026-11-30")]
    print("  月報の日", len(words), " 抜けた日", len(set(want) - set(words.index)), " 重なり", int(words.index.duplicated().sum()))

    # 日照：昼の欠け（×・資料不足）が1つでもある日は使わない
    lost = raw[marks.str.contains(r"sun=(?:×|\S*\])", regex=True)].date.unique()
    day_sun = sun.sum(axis=1).where(sun[list(range(9, 16))].notna().all(axis=1))
    print("  日照に欠けか資料不足がある日", len(lost), " うち元の数え方で使っていた日", int(day_sun[list(lost)].notna().sum()))
    day_sun[list(lost)] = np.nan
    day_rain = rain.sum(axis=1).where(rain.notna().all(axis=1))
    fine = (day_sun >= 6) & (day_rain == 0)

    print("\n── V-10（日照の欠けを外し、相手を月ごとの数でそろえる）")
    noon = dew[[12, 13, 14, 15]].mean(axis=1, skipna=False)
    x0 = pd.DataFrame({"w": words[[month(d) in (11, 12, 1, 2, 3) for d in words.index]], "sun": day_sun, "dew": noon}).dropna()
    months = lambda index: [month(d) for d in index]
    for label, drop in (("「冬型」の日の全部", "　"), ("ゆるむ・弱まる・次第に、の付く日を外す", "緩|弱ま|次第に")):
        out = []
        print(" ", label)
        for name, a, b in GEPPO:
            x = between(x0, a, b)
            hit = x[x.w.str.contains("冬型") & ~x.w.str.contains(drop)]
            other = x[~x.w.str.contains("冬型|高気圧に覆われる")]
            r = even((hit.sun >= 6).astype(float), (other.sun >= 6).astype(float), months, "mean")
            d = even(hit.dew, other.dew, months, "median")
            out.append(rate_ok(r[0], r[1]) and d[0] - d[1] <= -3 if min(len(hit), len(other)) >= NEED else None)
            print(f"    {name} {len(hit)}日・相手 {len(other)}日  6時間以上 {r[0]:.0%}／{r[1]:.0%}  昼の露点 {d[0]:.1f}／{d[1]:.1f}℃  相手の無い月で外した {r[2]}日  月ごと（当てはまる・相手） {r[3]}")
        print("    →", verdict(*out))

    usable = way[[*range(6, 17)]].notna().all(axis=1) & fine
    start = way[usable].apply(south_start, axis=1).astype(float)
    came = start.dropna()
    print("\n── V-14（風の高さが変わった日で分ける）")
    out = []
    for name, a, b in GAUGE:
        x = between(came, a, b)
        s = pd.Series(season(x.index), index=x.index)
        su, wi = x[s == "夏"], x[s == "冬"]
        out.append(bool(wi.median() - su.median() >= 1) if min(len(su), len(wi)) >= NEED else None)
        print(f"  {name} 夏 {len(su)}日 {su.median():.1f}時・冬 {len(wi)}日 {wi.median():.1f}時")
    print("  →", verdict(*out))

    print("\n── V-15（気温と露点の両方がそろう日と相手だけ。別々に見る）")
    calm = way[usable][~way[usable].apply(lambda r: any(r[h] in SOUTH and r[h + 1] in SOUTH for h in range(9, 16)), axis=1)].index
    dt = {h: (temp[h + 1] - temp[h - 1]).round(1) for h in range(10, 15)}
    dd = {h: (dew[h + 1] - dew[h - 1]).round(1) for h in range(10, 15)}
    both = {h: dt[h].notna() & dd[h].notna() for h in dt}
    out = {"気温": [], "露点": []}
    for name, a, b in HOURLY:
        for label, change, ok in (("気温", dt, lambda r, k: r["mine"] - r[k] <= -0.5), ("露点", dd, lambda r, k: r["mine"] - r[k] >= 0.5)):
            ch = {h: change[h].where(both[h]) for h in change}
            hits = [(d, (month(d), int(h)), ch[h][d]) for d, h in between(came, a, b).items() if 10 <= h <= 14 and pd.notna(ch[h][d])]
            r = spread(hits, cells(ch, calm, a, b))
            out[label].append(ok(r, "a") and ok(r, "b") if min(r["n"], r["days"]) >= NEED else None)
            print(f"  {name} {label} {r['n']}日（相手なしで外した {r['out']}）・相手 {r['days']}日（いちばん少ない組 {r['least']}日）  {r['mine']:+.1f}℃・相手 {r['a']:+.1f}（分布でそろえると {r['b']:+.1f}）℃  1日ごとの差 {r['c']:+.1f}℃")
    for k, v in out.items():
        print(f"  → {k}", verdict(*v))

    print("\n── V-16（相手の無い季節を両方から外す）")
    rise = (dew[18] - dew[12]).dropna().round(1)
    for name, a, b in GEPPO:
        x = between(pd.DataFrame({"w": words, "rise": rise}).dropna(), a, b)
        hit, other = x[x.w.str.startswith("高気圧に覆われる") & x.w.str.contains("湿った空気")], x[x.w == "高気圧に覆われる。"]
        r = even((hit.rise >= 3).astype(float), (other.rise >= 3).astype(float), season, "mean")
        same = {"露点だけ": 0, "雲だけ": 0, "どちらも無い": 0, "露点が先": 0, "同じ時刻": 0, "雲が先": 0, "値の欠け": 0}
        for d in hit.index:
            if dew.loc[d, list(range(12, 25))].isna().any() or sky.loc[d, list(range(13, 25))].isna().any():
                same["値の欠け"] += 1
                continue
            wet = next((h for h in range(13, 25) if dew.at[d, h] - dew.at[d, 12] >= 2), None)
            cloud = next((h for h in range(13, 24) if sky.at[d, h] in CLOUDY and sky.at[d, h + 1] in CLOUDY), None)
            same["どちらも無い" if wet is None and cloud is None else "雲だけ" if wet is None else "露点だけ" if cloud is None else "露点が先" if wet < cloud else "同じ時刻" if wet == cloud else "雲が先"] += 1
        print(f"  {name} {r[0]:.0%}／{r[1]:.0%}  線に{'届く' if rate_ok(r[0], r[1]) else '届かない'}  相手の無い季節で外した {r[2]}日  季節ごと {r[3]}  順番 {same}")

    print("\n── V-25（相手の日数と、相手の値の作り方）")
    begin = {}
    for d, r in rain.iterrows():
        h = next((h for h in range(9, 15) if r[h] >= 0.5 and (r[[h - 3, h - 2, h - 1]] == 0).all()), None)
        if h and r[list(range(6, h + 1))].notna().all():
            begin[d] = h
    dry = day_rain.index[day_rain == 0]
    change = {h: (temp[h + 1] - temp[h - 1]).round(1) for h in range(9, 15)}
    whole = temp.dropna()
    # 一日の最高が出た、いちばん遅い時刻
    last = whole.apply(lambda r: max(h for h in range(1, 25) if r[h] == r.max()), axis=1)
    before = {h: (last < h).astype(float) for h in range(9, 15)}
    out, top = [], []
    for name, a, b in HOURLY:
        inside = {d: h for d, h in begin.items() if a <= d <= b}
        r = spread([(d, (month(d), h), change[h][d]) for d, h in inside.items() if pd.notna(change[h][d])], cells(change, dry, a, b))
        out.append(all(r["mine"] - r[k] <= -1 for k in "ab") and r["c"] <= -1 and r["mine"] <= 0 if min(r["n"], r["days"]) >= NEED else None)
        print(f"  {name} {r['n']}日（相手なしで外した {r['out']}）・相手 {r['days']}日（いちばん少ない組 {r['least']}日）  {r['mine']:+.1f}℃・相手 {r['a']:+.1f}（分布でそろえると {r['b']:+.1f}）℃  1日ごとの差 {r['c']:+.1f}℃  上がった {r['up']}・同じ {r['same']}・下がった {r['down']}")
        c = cells({h: before[h].reindex(temp.index) for h in before}, dry, a, b)
        hits = [(d, (month(d), h)) for d, h in inside.items() if d in last.index and (month(d), h) in c]
        mine = np.mean([last[d] < k[1] for d, k in hits])
        other = np.mean([c[k].mean() for _, k in hits])
        top.append(bool(mine >= 0.6 and rate_ok(mine, other)) if len(hits) >= NEED else None)
        print(f"     V-25b 最高が降りだす前だけに出た日 {len(hits)}日のうち {mine:.0%}・相手 {other:.0%}")
    print("  → V-25", verdict(*out), "／V-25b", verdict(*top))

    print("\n── V-26・V-27（暦の翌日で、両方の日が同じ期間の夜だけ）")
    order = list(temp.index)
    rows, skipped = [], 0
    for d, n in zip(order, order[1:]):
        if (pd.Timestamp(n) - pd.Timestamp(d)).days != 1:
            skipped += 1
            continue
        w = [sky.at[d, h] for h in range(21, 25)] + [sky.at[n, h] for h in range(1, 7)]
        v = [wind.at[d, h] for h in range(21, 25)] + [wind.at[n, h] for h in range(1, 7)]
        if any(pd.isna(z) for z in [*w, *v]):
            continue
        rows.append((d, n, sum(z in CLEAR for z in w), sum(z in CLOUDY for z in w), np.mean(v), temp.loc[n, list(range(1, 9))].min(skipna=False) - dew.at[d, 18], temp.at[d, 18] - temp.at[n, 6]))
    nt = pd.DataFrame(rows, columns=["date", "next", "clear", "cloudy", "wind", "below", "drop"]).set_index("date")
    print("  続いていない2日", skipped, "組")
    a26, s27, w27, slow = [], [], [], []
    for name, a, b in (WEATHER[0], ("後半", "2023-03-03", "2026-11-30")):
        x = between(nt, a, b)
        x = x[x.next <= b].copy()
        x["calm"] = x.wind <= x.groupby(season(x.index)).wind.transform("median")
        clear, cloudy = x[(x.clear >= 8)], x[x.cloudy >= 8]
        cc = clear[clear.calm]
        low = cc.below.dropna().round(1)
        a26.append(bool((low <= -2).mean() <= 0.2) if len(low) >= NEED else None)
        print(f"  {name} V-26 {len(low)}夜のうち {int((low <= -2).sum())}夜（{(low <= -2).mean():.0%}）が2℃以上下回る")
        for label, other, line, keep in (("晴れと曇り", cloudy[cloudy.calm], 2, s27), ("弱い風と強い風", clear[~clear.calm], 1, w27)):
            r = even(cc["drop"].dropna(), other["drop"].dropna(), season, "median")
            keep.append(bool(r[0] - r[1] >= line))
            print(f"     V-27 {label} {r[0]:.1f}／{r[1]:.1f}℃  相手の無い季節で外した {r[2]}夜  季節ごと {r[3]}")
        # V-26b：1時間ごとの下がりを、夕方の露点までの近さで分ける
        near, far = [], {}
        for d in low.index:
            n = cc.at[d, "next"]
            line = [temp.at[d, h] for h in range(18, 25)] + [temp.at[n, h] for h in range(1, 7)]
            for i, (p, q) in enumerate(zip(line, line[1:])):
                if pd.isna(p) or pd.isna(q):
                    continue
                gap, k = round(p - dew.at[d, 18], 1), (season([d])[0], i)
                if gap <= 1:
                    near.append((d, k, p - q))
                elif gap >= 3:
                    far.setdefault(k, []).append((d, p - q))
        used = [(d, k, z) for d, k, z in near if k in far]
        nights = (len({d for d, *_ in used}), len({d for k in {k for _, k, _ in used} for d, _ in far[k]}))
        mine, other = np.mean([z for *_, z in used]), np.mean([np.mean([z for _, z in far[k]]) for _, k, _ in used])
        slow.append(bool(mine <= other * 2 / 3) if min(nights) >= NEED else None)
        print(f"     V-26b 1時間の下がり  露点まで1℃以下 {mine:.2f}℃（{nights[0]}夜・{len(used)}時間、相手なしで外した {len(near) - len(used)}時間）・3℃以上 {other:.2f}℃（{nights[1]}夜）")
    print("  → V-26", verdict(*a26), "／V-26b", verdict(*slow))
    print("  → V-27 晴れ", verdict(*s27), "／風", verdict(*w27))


if __name__ == "__main__":
    main(*sys.argv[1:3])
