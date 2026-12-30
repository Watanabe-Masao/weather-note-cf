# research/windshield-frost 外部レビュー R1（12/30）の指摘を、こちらの台本と気象庁の頁から作った CSV で確かめ直す。
#  - 12/27 の霜は「内側の熱を止める（K1）」でしか出ないのか（雲量を 0 にするだけでも出るか）
#  - 車内が外より冷たい（K1a）ことと、内側の熱が 0（K1b）は別か：h_in は標準のまま、車内だけ外気より 1〜3℃ 低くする
#  - 11/29 は、気温を下げなくても（雲 0・風 ×0.3 で）霜になる組があるか
# 線の後から足した診断で、合う組を選ぶための物ではない。
#   PYTHONDONTWRITEBYTECODE=1 python3 frost8.py > out/result8.md
import datetime as dt
import frost, frost5
from frost7 import A, B, DAYS, YES, rows_of

def cell(d, kw):
    m = dt.date.fromisoformat(d); out = frost5.run(rows_of(d), m, **kw); j = frost5.judge(out, m)
    am = [x for x in out if x["t"].date() == m and 4 <= x["t"].hour < 8]
    mins = sum(1 for x in am if x["To"] <= 0 and x["cond"]) / 2
    return f"{j['Tmin']:+.1f}／{'霜 ' + format(mins, '.0f') + '分' if j['frozen'] else '—'}"

V = [("第4版の標準（車内＝気温、雲は天気から、風 ×0.5）", {}),
     ("K1b：内側の熱を止める", {"h_in": 1e-6}),
     ("K1a：車内が外より 1℃ 低い（内側の熱の通りは標準）", {"cabin_off": 1.0}),
     ("K1a：車内が外より 2℃ 低い", {"cabin_off": 2.0}),
     ("K1a：車内が外より 3℃ 低い", {"cabin_off": 3.0}),
     ("標準のまま、雲量だけ 0", {"cloud_scale": 0.0}),
     ("標準のまま、風だけ ×0.3", {"fu": 0.3}),
     ("K1b ＋ 雲量 0", {"h_in": 1e-6, "cloud_scale": 0.0}),
     ("K1b ＋ 風 ×0.3", {"h_in": 1e-6, "fu": 0.3}),
     ("K1b ＋ 雲量 0 ＋ 風 ×0.3", {"h_in": 1e-6, "cloud_scale": 0.0, "fu": 0.3})]
print("## 朝ごとの、外側の面の最低（℃）／4〜8時に霜の条件（0℃ 以下で氷に対して過飽和）を満たした分\n")
print("気象台の観測のまま。記録：凍った＝11/29・11/30・12/27、凍らなかった＝11/22・11/23・11/25。\n")
print("| 形 | " + " | ".join(f"{int(d[5:7])}/{int(d[8:])}{'●' if d in YES else '○'}" for d in DAYS) + " | 記録と合う朝 |")
print("|---|" + "---|" * (len(DAYS) + 1))
for name, kw in V:
    cs = [cell(d, kw) for d in DAYS]
    ok = sum(("霜" in c) == (d in YES) for c, d in zip(cs, DAYS))
    print(f"| {name} | " + " | ".join(cs) + f" | {ok}/6 |")
print("\n●＝凍っていた、○＝凍っていなかった。")
