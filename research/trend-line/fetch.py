"""高知以外の 7 地点の日最高・日最低を、気象庁「過去の気象データ」から読む（1 秒に 1 回まで、読んだ月は読み直さない）。
使い方：python3 fetch.py      出典：気象庁ホームページ（過去の気象データ）。値の後ろの印は q_* に残す。"""
import csv, os

HERE = os.path.dirname(os.path.abspath(__file__))

# one-degree/fetch.py は最後の行で引数の仕事を始めるので、関数だけを読む
src = open(os.path.join(HERE, "../one-degree/fetch.py"), encoding="utf-8").read().rsplit("\n{", 1)[0]
F = {"__file__": os.path.join(HERE, "../one-degree/fetch.py")}
exec(compile(src, "one-degree/fetch.py", "exec"), F)
STATIONS = [(14, 47412, "札幌"), (34, 47590, "仙台"), (54, 47604, "新潟"), (48, 47618, "松本"), (62, 47772, "大阪"), (82, 47807, "福岡"), (91, 47936, "那覇")]
OUT = os.path.join(HERE, "data/others_maxmin_2016-12_2026-11.csv")

have = {(r["block"], r["date"][:7]) for r in csv.DictReader(open(OUT))} if os.path.exists(OUT) else set()
with open(OUT, "a", newline="") as f:
    w = csv.writer(f)
    if not have:
        w.writerow(["block", "date", "max", "q_max", "min", "q_min"])
    for prec, block, name in STATIONS:
        for i in range(120):
            y, m = 2016 + (11 + i) // 12, (11 + i) % 12 + 1
            if (str(block), f"{y}-{m:02d}") in have:
                continue
            n = 0
            for r in F["page"](f"daily_s1.php?prec_no={prec}&block_no={block}&year={y}&month={m}&day=&view=p1"):
                if len(r) == 21 and r[0].isdigit():      # 日・気圧 2・降水 3・気温（平均・最高・最低）…
                    w.writerow([block, f"{y}-{m:02d}-{int(r[0]):02d}", *F["val"](r[7]), *F["val"](r[8])])
                    n += 1
            assert n >= 28, (name, y, m, n)
            f.flush()
        print(name, flush=True)
