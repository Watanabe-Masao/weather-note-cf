# research/windshield-frost 12/30 の確かめ（kasetsu-2026-12-30.md の「次に確かめること」1・2。線は観測を開く前に書いた）
#  1. 12/27 の朝（凍った）を、第4版の係数のままと、K1（内側の熱を止める）で回す。
#  2. 周りの地点（後免が主、本山は参考）と気象台の、4〜7時のいちばん低い気温の差を6朝で比べる（K3）。
#   PYTHONDONTWRITEBYTECODE=1 python3 frost7.py > out/result7.md
import csv, datetime as dt
import frost, frost5

A = frost.load("data/kochi_hourly_2026-11-20_30.csv"); B = frost.load("data/kochi_hourly_2026-12-25_27.csv")
YES = ("2026-11-29", "2026-11-30", "2026-12-27"); NO = ("2026-11-22", "2026-11-23", "2026-11-25")
DAYS = sorted(YES + NO)
rows_of = lambda d: B if d.startswith("2026-12") else A
K1 = {"h_in": 1e-6}

def line(d, kw):
    m = dt.date.fromisoformat(d); out = frost5.run(rows_of(d), m, **kw); j = frost5.judge(out, m)
    am = [x for x in out if x["t"].date() == m and x["t"].hour < 9]
    cold = [x for x in am if x["To"] <= 0]
    frostM = (max(x["M"] for x in cold) - min(x["M"] for x in cold)) if cold else 0.0   # 0℃ 以下の間に増えた水分 g/m²
    return j, len(cold) / 2, frostM

print("## 1. 朝ごとの計算（気象台の観測のまま、標準の係数。K1＝内側の熱を止める）\n")
print("| 朝 | 記録 | 4〜8時の気温の最低／そのときの露点 | 第4版：外側の面の最低 | 第4版：霜（0℃以下で付く） | K1：外側の面の最低 | K1：霜が付き始める時刻 | K1：0℃以下の時間（9時まで） | K1：0℃以下の間に付く量 |")
print("|---|---|---|---|---|---|---|---|---|")
for d in DAYS:
    m = dt.date.fromisoformat(d)
    am = [r for r in rows_of(d) if r["t"].date() == m and 4 <= r["t"].hour <= 8]; lo = min(am, key=lambda r: r["Ta"])
    j4, _, _ = line(d, {}); j1, mins, fm = line(d, K1)
    f = lambda j: frost5.when(j["frozen"], m) if j["frozen"] else "付かない"
    print(f"| {m.month}/{m.day} | {'凍っていた' if d in YES else '凍っていなかった'} | {lo['Ta']:.1f}／{lo['Td']:.1f} | {j4['Tmin']:+.1f} | {f(j4)} | {j1['Tmin']:+.1f} | {f(j1)} | {mins:.0f} 分 | {fm:.0f} g/m² |")

print("\n## 2. 気象台と周りの地点の、4〜7時のいちばん低い気温（℃）\n")
nb = {}
for r in csv.DictReader(open("data/neighbors_hourly_6mornings.csv", encoding="utf-8")):
    if 4 <= int(r["hour"]) <= 7 and r["temp"] != "": nb.setdefault((r["station"], r["date"]), []).append(float(r["temp"]))
print("| 朝 | 記録 | 気象台 | 後免 | 気象台 − 後免 | 本山（参考） | 気象台 − 本山 |"); print("|---|---|---|---|---|---|---|")
diff = {}
for d in DAYS:
    m = dt.date.fromisoformat(d)
    k = min(r["Ta"] for r in rows_of(d) if r["t"].date() == m and 4 <= r["t"].hour <= 7)
    g, mo = nb.get(("後免", d), []), nb.get(("本山", d), [])
    cell = lambda v: (f"{min(v):.1f}", f"{k - min(v):+.1f}") if len(v) == 4 else ("欠け", "—")
    if len(g) == 4: diff[d] = k - min(g)
    print(f"| {m.month}/{m.day} | {'凍っていた' if d in YES else '凍っていなかった'} | {k:.1f} | {' | '.join(cell(g))} | {' | '.join(cell(mo))} |")
if len(diff) < 6: print("\nK3：決められない（欠けた朝がある）")
else:
    ok = min(diff[d] for d in YES) > max(diff[d] for d in NO)
    print(f"\nK3 の線（凍った3朝の差が、凍らなかった3朝のどの差よりも大きい）：{'残る' if ok else '残らない'}（凍った朝の差のいちばん小さい値 {min(diff[d] for d in YES):+.1f}、凍らなかった朝の差のいちばん大きい値 {max(diff[d] for d in NO):+.1f}）")
