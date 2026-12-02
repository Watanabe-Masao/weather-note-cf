"""wpe-21 の2回目（2026-12-02）：t01 の続き。
- 全国の VPWP50・VPFD61・VPFD60・VPFW60 の発表時刻（定時か臨時か）を、regular_l の一覧と電文の ReportDateTime で数える。
- 高知の VPFD60・VPFD61・VPFW60 の全部と、全国の直近の VPFD61 から、「高」「中」が入った1通を探して要約する。
- 高知の最新の VPWP50 の Type・危険度の名前とコード・時間の区切りを全部数える。
- 一覧表（xml.kishou.go.jp）と技術情報第634号の、該当する行を読む。出典：気象庁。"""
import collections, gzip, os, re, subprocess, sys, time, urllib.request
import xml.etree.ElementTree as ET
OUT = sys.argv[1] if len(sys.argv) > 1 else "out2"; os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "weather-note-cf research (wpe-21)"}
REPORT = []
def say(*a):
    s = " ".join(str(x) for x in a); print(s); REPORT.append(s)
def get(url, binary=False):
    err = None
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                b = r.read(); return r.status, b if binary else b.decode("utf-8", "replace")
        except Exception as e:
            err = e; time.sleep(3 * (i + 1))
    return getattr(err, "code", repr(err)[:80]), None
ATOM = "{http://www.w3.org/2005/Atom}"
def strip(t): return t.split("}")[-1]
st, x = get("https://www.data.jma.go.jp/developer/xml/feed/regular_l.xml")
es = [dict(url=e.find(ATOM + "link").get("href"), updated=e.findtext(ATOM + "updated")) for e in ET.fromstring(x).findall(ATOM + "entry")]
for e in es: e["name"] = e["url"].rsplit("/", 1)[-1]
say("# wpe-21 の2回目\n\n## 1. 全国の発表時刻（ファイル名の UTC の時刻を日本時間に直した時）")
for kind in ("VPWP50", "VPFD61", "VPFD60", "VPFW60"):
    ks = [e for e in es if f"_{kind}_" in e["name"]]
    hrs = collections.Counter((int(e["name"][8:10]) + 9) % 24 for e in ks)
    offices = collections.Counter(e["name"][-11:-4] for e in ks)
    say(f"- {kind}：{len(ks)} 通、{len(offices)} 官署。時（日本時間）ごと：{dict(sorted(hrs.items()))}")
    if kind == "VPWP50":
        per = collections.Counter(offices.values()); say(f"  - 官署ごとの7日の通数の分かれ方：{dict(sorted(per.items()))}")
        odd = [e["name"] for e in ks if (int(e["name"][8:10]) + 9) % 24 not in (4, 5, 10, 11, 16, 17, 22, 23)]
        say(f"  - 定時（5・11・17・23時の前後1時間）の外：{len(odd)} 通。例：{odd[:8]}")
        for n in odd[:6]:
            s2, t = get([e for e in ks if e["name"] == n][0]["url"])
            if t:
                rd = re.search(r"<ReportDateTime>([^<]+)", t); hl = re.search(r"<Headline>\s*<Text>([^<]*)", t)
                say(f"    - {n}：ReportDateTime {rd.group(1) if rd else '?'}、{len(t.encode())/1024:.0f}KB、Headline「{(hl.group(1) if hl else '').strip()[:60]}」")
            time.sleep(0.3)

say("\n## 2. 早期注意情報の「高」「中」")
def ranks(t):
    root = ET.fromstring(t); out = collections.Counter()
    for el in root.iter():
        if strip(el.tag) == "PossibilityRankOfWarning":
            out[(el.get("type"), (el.text or "").strip() or el.get("condition", ""))] += 1
    return out
for kind in ("VPFD61", "VPFD60", "VPFW60"):
    ks = [e for e in es if f"_{kind}_390000" in e["name"]]; tot = collections.Counter()
    for e in ks:
        s2, t = get(e["url"])
        if t: tot.update(v for (ty, v), n in ranks(t).items() for _ in range(n))
        time.sleep(0.2)
    say(f"- 高知の {kind}（{len(ks)} 通）の値の数：{dict(tot)}")
ks = sorted([e for e in es if "_VPFD61_" in e["name"]], key=lambda e: e["name"], reverse=True)[:240]
found = None
for e in ks:
    s2, t = get(e["url"])
    if t and re.search(r"<jmx_eb:PossibilityRankOfWarning[^>]*>(高|中)<", t): found = (e["name"], t); break
    time.sleep(0.15)
if not found: say(f"- 全国の直近 {len(ks)} 通の VPFD61 に「高」「中」は見つからず")
else:
    n, t = found; root = ET.fromstring(t)
    say(f"- 例：{n}（全国の直近から探した最初の1通）")
    for p in ("Title", "ReportDateTime", "TargetDuration"):
        m = re.search(f"<{p}>([^<]+)</{p}>", t.split("<Body")[0].split("<Head>")[-1]); say(f"  - Head/{p}：{m.group(1) if m else '?'}")
    tds = [(strip(c.tag), c.text) for td in root.iter() if strip(td.tag) == "TimeDefine" for c in td if strip(c.tag) in ("Name",)]
    say("  - 時間の区切り：" + "、".join(v for k, v in tds))
    for item in [i for i in root.iter() if strip(i.tag) == "Item"]:
        area = "".join(a.text or "" for a in item.iter() if strip(a.tag) == "Name" and a.text and "部" in a.text or False)
        area = next((a.text for a in item.iter() if strip(a.tag) == "Area" for a in a if strip(a.tag) == "Name"), "?")
        for kd in [k for k in item if strip(k.tag) == "Kind"]:
            ty = next((c.text for c in kd.iter() if strip(c.tag) == "Type"), "?")
            vals = [(r.get("refID"), (r.text or "").strip() or "－") for r in kd.iter() if strip(r.tag) == "PossibilityRankOfWarning"]
            if any(v in ("高", "中") for _, v in vals): say(f"  - {area}・{ty}：" + " ".join(f"{a}:{v}" for a, v in vals))

say("\n## 3. 高知の最新の VPWP50（全部数える）")
ks = sorted([e for e in es if "_VPWP50_390000" in e["name"]], key=lambda e: e["name"])
s2, t = get(ks[-1]["url"]); root = ET.fromstring(t)
say(f"- {ks[-1]['name']}、{len(t.encode())/1024:.0f}KB、gzip {len(gzip.compress(t.encode()))/1024:.0f}KB")
for i, tsi in enumerate([e for e in root.iter() if strip(e.tag) == "TimeSeriesInfo"]):
    tds = [(td.findtext("{*}DateTime"), td.findtext("{*}Duration"), td.findtext("{*}Name")) for td in tsi.iter() if strip(td.tag) == "TimeDefine"]
    types = collections.Counter(k.text for k in tsi.iter() if strip(k.tag) == "Type")
    areas = collections.Counter(a.text for a in tsi.iter() if strip(a.tag) == "Code" and a.text and a.text.isdigit())
    say(f"- 時系列 {i+1}：区切り {len(tds)}（{tds[0][0][5:16]} から、{collections.Counter(d for _, d, _ in tds)}）、区域 {len(areas)}")
    say(f"  - Type：{dict(types)}")
sig = collections.Counter((s.get("type"), s.findtext("{*}Code"), s.findtext("{*}Name")) for s in root.iter() if strip(s.tag) == "Significancy")
say("- 危険度（type・コード・名前）：")
for (ty, c, nm), n in sorted(sig.items(), key=lambda x: (x[0][0] or "", x[0][1] or "")): say(f"  - {ty}｜{c}｜{nm}｜{n}")
kochi = [it for it in root.iter() if strip(it.tag) == "Item" and any((a.text or "") == "3920100" for a in it.iter() if strip(a.tag) == "Code")]
say(f"- 高知市（3920100）の Item：{len(kochi)}、その中の Kind：{sum(1 for it in kochi for k in it if strip(k.tag)=='Kind')}")
for it in kochi:
    for kd in [k for k in it if strip(k.tag) == "Kind"]:
        ty = next((c.text for c in kd.iter() if strip(c.tag) == "Type"), "?")
        vals = []
        for el in kd.iter():
            if strip(el.tag) in ("Significancy",): vals.append(el.findtext("{*}Name"))
            elif strip(el.tag) in ("Precipitation", "WindSpeed", "WaveHeight", "TidalLevel", "SnowfallDepth"): vals.append(f"{(el.text or '').strip()}{el.get('unit','')}")
        say(f"  - {ty}：{len(vals)} 値（例 {'、'.join(v for v in vals[:4] if v)}）")
# 大きさの内訳（どの要素が重いか）
size = collections.Counter()
def acc(e, p):
    s = len(ET.tostring(e, encoding="utf-8"));
    for c in e: acc(c, p + "/" + strip(c.tag))
acc_by = collections.Counter()
for tsi in [e for e in root.iter() if strip(e.tag) == "TimeSeriesInfo"]:
    for kd in [k for k in tsi.iter() if strip(k.tag) == "Kind"]:
        ty = next((c.text for c in kd.iter() if strip(c.tag) == "Type"), "?"); acc_by[ty] += len(ET.tostring(kd, encoding="utf-8"))
say("- Type ごとの大きさ（KB）：" + "、".join(f"{k} {v/1024:.0f}" for k, v in acc_by.most_common()))

say("\n## 4. 資料")
for host in ("https://xml.kishou.go.jp",):
    s2, t = get(host + "/robots.txt"); say(f"- {host}/robots.txt：{s2} {(t or '').strip()[:200]}")
s2, idx = get("https://xml.kishou.go.jp/index.html")
links = sorted(set(re.findall(r'href="([^"]*hyo1_1[^"]*)"', idx or "")))
say(f"- xml.kishou.go.jp の一覧表の表1.1 のリンク：{links}")
DOCS = {"hyo1_1": ("https://xml.kishou.go.jp/" + links[-1].lstrip("./")) if links else None, "634": "https://www.data.jma.go.jp/suishin/jyouhou/pdf/634.pdf"}
for k, u in DOCS.items():
    if not u: continue
    s2, b = get(u, binary=True)
    if not b: say(f"- {k}：取れず {s2}"); continue
    open(f"{OUT}/{k}.pdf", "wb").write(b)
    txt = subprocess.run(["pdftotext", "-layout", f"{OUT}/{k}.pdf", "-"], capture_output=True, text=True).stdout
    say(f"- {k}：{u.rsplit('/',1)[-1]}、HTTP {s2}、{len(b)/1024:.0f}KB")
    for line in txt.splitlines():
        if re.search(r"VPWP50|VPFD6\d|VPFW6\d|早期注意|警報級の可能性|明々後日|現在|改訂", line): say("    " + re.sub(r"\s+", " ", line.strip())[:220])
open(f"{OUT}/report.md", "w").write("\n".join(REPORT) + "\n")
