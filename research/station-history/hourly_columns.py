"""時別の表（気象庁 hourly_s1.php）の HTML から、列の見出しと、列ごとに値が入っている時刻の数だけを数える。値そのものは書き出さない。
使い方：python3 -I hourly_columns.py <html のフォルダ> > hourly_summary.md"""
import html, os, re, sys

def cells(tr):
    return [re.sub(r"<[^>]+>", "", html.unescape(c)).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.S)]

d = sys.argv[1]
print("# 時別の表：列ごとに値が入っている時刻の数（1〜24 時）\n")
print("値は数えただけで、書き出していない。空・「///」・「×」は数に入れない。\n")
for f in sorted(os.listdir(d)):
    if not f.endswith(".html"):
        continue
    t = open(os.path.join(d, f), encoding="utf-8", errors="replace").read()
    m = re.search(r"<table[^>]*id=[\"']tablefix1[\"'][^>]*>(.*?)</table>", t, re.S)
    print(f"## {f[:-5]}\n")
    if not m:
        print("表が無い\n")
        continue
    trs = re.findall(r"<tr[^>]*>(.*?)</tr>", m.group(1), re.S)
    heads = [cells(tr) for tr in trs if "<th" in tr]
    rows = [cells(tr) for tr in trs if 'class="mtx"' in tr or ("<td" in tr and "<th" not in tr)]
    for h in heads:
        print("見出し：" + " | ".join(h))
    n = max((len(r) for r in rows), default=0)
    counts = [sum(1 for r in rows if i < len(r) and r[i] not in ("", "///", "×", "--")) for i in range(n)]
    print(f"\n行の数：{len(rows)}。列ごとの、値の入った時刻の数（左から）：{counts}\n")
