"""高知（47893）の日最高・日最低と起時、年の最高・最低、時間帯の外の日の毎正時の気温を、気象庁「過去の気象データ」から読む。

使い方：python3 fetch.py daily | annual | hourly      1 秒に 1 回まで。もう読んだ月・日は読み直さない。
出典：気象庁ホームページ（過去の気象データ）。値の後ろの印（「)」準正常、「]」資料不足）は列 q_* に残す。
"""
import csv, os, re, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
BASE = "https://www.data.jma.go.jp/stats/etrn/view/"


def page(path):
    s = subprocess.run(["curl", "-sSf", "-m", "60", "--retry", "3", "-A", "research", BASE + path], capture_output=True, check=True).stdout.decode("utf-8")
    time.sleep(1.0)
    body = s[s.index("data2_s"):]
    return [[re.sub("<[^>]+>|&nbsp;", "", c).strip() for c in re.findall(r"<t[hd].*?</t[hd]>", r, re.S)] for r in re.findall(r"<tr.*?</tr>", body, re.S)]


def val(c):
    m = re.fullmatch(r"(-?\d+(?:\.\d+)?)\s*([)\]#*]*)", c)
    return (m.group(1), m.group(2)) if m else ("", c)


def daily():
    out = os.path.join(DATA, "kochi_47893_maxmin_2010-12_2026-11.csv")
    rows = []
    for i in range(192):
        y, m = 2010 + (11 + i) // 12, (11 + i) % 12 + 1
        n = 0
        for r in page(f"daily_s1.php?prec_no=74&block_no=47893&year={y}&month={m}&day=&view=a2"):
            if len(r) != 19 or not r[0].isdigit():
                continue
            (mx, qx), (mn, qn) = val(r[11]), val(r[13])
            rows.append([f"{y}-{m:02d}-{int(r[0]):02d}", mx, r[12], qx, mn, r[14], qn])
            n += 1
        print(y, m, n, flush=True)
    with open(out, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["date", "max", "max_at", "q_max", "min", "min_at", "q_min"])
        w.writerows(rows)


def annual():
    with open(os.path.join(DATA, "kochi_47893_annual.csv"), "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["year", "max", "q_max", "min", "q_min"])
        for r in page("annually_s.php?prec_no=74&block_no=47893&year=&month=&day=&view="):
            if r and re.fullmatch(r"\d{4}", r[0]):
                w.writerow([r[0], *val(r[10]), *val(r[11])])


def hourly():
    src = os.path.join(DATA, "kochi_47893_maxmin_2010-12_2026-11.csv")
    out = os.path.join(DATA, "kochi_47893_hourly_outside_2024-12_2026-11.csv")
    have = {r["date"] for r in csv.DictReader(open(out))} if os.path.exists(out) else set()
    mins = lambda t: int(t[:2]) * 60 + int(t[3:5])
    with open(out, "a", newline="") as f:
        w = csv.writer(f)
        if not have:
            w.writerow(["date", *range(1, 25)])
        for r in csv.DictReader(open(src)):
            if r["date"] < "2024-12-01" or r["date"] in have:
                continue
            if 540 <= mins(r["max_at"]) <= 1080 and mins(r["min_at"]) <= 540:
                continue
            y, m, d = map(int, r["date"].split("-"))
            t = [x for x in page(f"hourly_s1.php?prec_no=74&block_no=47893&year={y}&month={m}&day={d}&view=") if x and x[0].isdigit() and len(x) > 10]
            assert len(t) == 24, (r["date"], len(t))
            w.writerow([r["date"], *[val(x[4])[0] for x in t]])
            f.flush()


{"daily": daily, "annual": annual, "hourly": hourly}[sys.argv[1]]()
