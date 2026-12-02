"""wpe-21：警報・注意報の時系列（VPWP50）と早期注意情報の下調べ（2026-12-02）。
GitHub Actions で動かす（.github/workflows/research-warnings-timeseries.yml、research/warnings-timeseries への push だけ）。
気象庁の配信一覧（regular・regular_l・extra・extra_l）を読み、高知県（390000）の定時の電文を全部取って、
大きさ（そのまま・gzip）、発表時刻、中身の形を数える。技術資料の PDF も読む。出典：気象庁。
出力は out/ に（成果物）。ログ・要約にはアドレスやメールは出さない（気象庁の公開の場所だけ）。"""
import csv, gzip, hashlib, io, json, os, re, subprocess, sys, time, urllib.request, collections
import xml.etree.ElementTree as ET

OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
os.makedirs(OUT, exist_ok=True)
UA = {"User-Agent": "weather-note-cf research (wpe-21)"}
FEEDS = {k: f"https://www.data.jma.go.jp/developer/xml/feed/{k}.xml" for k in ("regular", "regular_l", "extra", "extra_l")}
OFFICE = "390000"
KEEP = re.compile(r"_(VPWP50|VPFD\d\d|VPFW\d\d|VPWS50)_")  # VPWS50 は全国（本庁）なので数だけ
REPORT = []
def say(*a):
    s = " ".join(str(x) for x in a); print(s); REPORT.append(s)

def get(url, binary=False):
    for i in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                b = r.read(); return r.status, b if binary else b.decode("utf-8", "replace")
        except Exception as e:
            err = e; time.sleep(3 * (i + 1))
    return getattr(err, "code", 0), None

ATOM = "{http://www.w3.org/2005/Atom}"
def entries(xml):
    root = ET.fromstring(xml)
    for e in root.findall(ATOM + "entry"):
        link = e.find(ATOM + "link").get("href")
        yield dict(title=e.findtext(ATOM + "title"), updated=e.findtext(ATOM + "updated"), url=link,
                   name=link.rsplit("/", 1)[-1], author=e.findtext(ATOM + "author/" + ATOM + "name"))

# 0. robots.txt
say("# wpe-21 の結果\n\n## 0. robots.txt")
for host in ("https://www.data.jma.go.jp", "https://www.jma.go.jp", "https://xml.kishou.go.jp"):
    st, t = get(host + "/robots.txt")
    say(f"- {host}/robots.txt：HTTP {st}", "／".join((t or "").strip().splitlines())[:300])

# 1. 一覧
say("\n## 1. 配信一覧")
feed = {}
for k, u in FEEDS.items():
    st, x = get(u)
    if not x: say(f"- {k}：取れず HTTP {st}"); continue
    es = list(entries(x)); feed[k] = es
    ups = sorted(e["updated"] for e in es)
    kinds = collections.Counter(re.search(r"_(V[A-Z]{3}\d\d)_", e["name"]).group(1) for e in es if re.search(r"_(V[A-Z]{3}\d\d)_", e["name"]))
    mine = collections.Counter(re.search(r"_(V[A-Z]{3}\d\d)_", e["name"]).group(1) for e in es if e["name"].endswith(f"_{OFFICE}.xml") and re.search(r"_(V[A-Z]{3}\d\d)_", e["name"]))
    say(f"- {k}：{len(es)} 件、{len(x)/1024:.0f}KB、いちばん古い {ups[0]}、新しい {ups[-1]}")
    say(f"  - 高知県（{OFFICE}）の種類：{dict(sorted(mine.items()))}")
    say(f"  - VPWP50・VPFD・VPFW・VPWS の全国の数：{ {a:b for a,b in sorted(kinds.items()) if re.match(r'VP(WP|FD6|FW6|WS)', a)} }")

# 2. 高知の定時の電文を全部取る（regular_l、無ければ regular）
say("\n## 2. 高知県の電文（取った分）")
seen = {}
for k in ("regular_l", "regular", "extra_l", "extra"):
    for e in feed.get(k, []):
        if KEEP.search(e["name"]) and (e["name"].endswith(f"_{OFFICE}.xml")):
            seen.setdefault(e["name"], dict(e, feed=k))
rows = []; keep_xml = {}
for name, e in sorted(seen.items()):
    st, b = get(e["url"], binary=True)
    if b is None: rows.append(dict(name=name, kind=KEEP.search(name).group(1), feed=e["feed"], status=st)); continue
    x = b.decode("utf-8", "replace")
    rdt = re.search(r"<ReportDateTime>([^<]+)</ReportDateTime>", x); title = re.search(r"<Title>([^<]+)</Title>", x)
    info = re.search(r"<InfoType>([^<]+)</InfoType>", x)
    g6 = len(gzip.compress(b, 6)); g9 = len(gzip.compress(b, 9))
    kind = KEEP.search(name).group(1)
    rows.append(dict(name=name, kind=kind, feed=e["feed"], status=st, title=title.group(1) if title else "", report=rdt.group(1) if rdt else "",
                     infotype=info.group(1) if info else "", bytes=len(b), gzip6=g6, gzip9=g9, sha256=hashlib.sha256(b).hexdigest()[:16]))
    keep_xml.setdefault(kind, []).append((name, x))
    time.sleep(0.3)
with open(f"{OUT}/telegrams.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=["name", "kind", "feed", "status", "title", "report", "infotype", "bytes", "gzip6", "gzip9", "sha256"]); w.writeheader(); w.writerows(rows)
say("（CSV は telegrams.csv。下にもそのまま出す）")
print("CSV-BEGIN"); print(open(f"{OUT}/telegrams.csv").read()); print("CSV-END")

# 3. 中身の形（各種類の最新の1通）
say("\n## 3. 中身の形")
def strip(t): return t.split("}")[-1]
for kind, lst in sorted(keep_xml.items()):
    name, x = lst[-1]
    try: root = ET.fromstring(x)
    except Exception as ex: say(f"### {kind}：読めず {ex}"); continue
    say(f"\n### {kind}（{name}）")
    for p in ("Control/Title", "Head/Title", "Head/ReportDateTime", "Head/TargetDateTime", "Head/TargetDuration", "Head/InfoKind", "Head/InfoKindVersion"):
        el = None
        for c in root.iter():
            pass
        el = [e for e in root.iter() if strip(e.tag) == p.split("/")[-1] and e.text]
        say(f"- {p}：{el[0].text.strip()[:80] if el else '（無し）'}")
    paths = collections.Counter(); attrs = collections.defaultdict(collections.Counter); texts = collections.defaultdict(collections.Counter)
    def walk(e, path):
        p = path + "/" + strip(e.tag); paths[p] += 1
        for a, v in e.attrib.items():
            if a in ("type", "unit", "refID", "condition", "description", "timeDefine") or a.endswith("type"):
                attrs[p][f"{a}={v}"] += 1
        if e.text and e.text.strip() and len(e) == 0: texts[p][e.text.strip()[:40]] += 1
        for c in e: walk(c, p)
    walk(root, "")
    say("| 場所（Body から） | 数 | 属性（多い順・最大6） | 値（多い順・最大6） |"); say("|---|---|---|---|")
    for p, n in paths.items():
        if "/Body" not in p: continue
        at = "；".join(f"{k}×{v}" for k, v in attrs[p].most_common(6)); tx = "；".join(f"{k}×{v}" for k, v in texts[p].most_common(6))
        say(f"| {p.split('/Body',1)[1] or '/'} | {n} | {at} | {tx} |")

# 4. 技術資料（原文の PDF・ページ）
say("\n## 4. 技術資料")
DOCS = {
 "outline": "https://www.jma.go.jp/jma/kishou/know/bosai/keiho-update2026/tech-info/pdf/techinfo_outline.pdf",
 "sample_info": "https://www.jma.go.jp/jma/kishou/know/bosai/keiho-update2026/tech-info/pdf/20260513_testsample_info.pdf",
 "no11102": "https://www.data.jma.go.jp/suishin/shiyou/pdf/no11102",
 "hyo1_1_20260806": "https://xml.kishou.go.jp/jmaxml_20260806_format_v1_3_hyo1_1.pdf",
 "techinfo_index": "https://www.jma.go.jp/jma/kishou/know/bosai/keiho-update2026/tech-info/index.html",
 "xml_index": "https://xml.kishou.go.jp/index.html",
}
for k, u in DOCS.items():
    st, b = get(u, binary=True)
    if not b: say(f"- {k}：取れず HTTP {st}"); continue
    if b[:4] == b"%PDF":
        open(f"{OUT}/{k}.pdf", "wb").write(b)
        t = subprocess.run(["pdftotext", "-layout", f"{OUT}/{k}.pdf", "-"], capture_output=True, text=True).stdout
    else:
        t = b.decode("utf-8", "replace"); t = re.sub(r"<[^>]+>", " ", t)
    open(f"{OUT}/{k}.txt", "w").write(t)
    say(f"- {k}：HTTP {st}、{len(b)/1024:.0f}KB")
    for line in t.splitlines():
        if re.search(r"VPWP50|VPFD6\d|VPFW6\d|早期注意|警報級の可能性|時系列情報|警戒・注意事項時系列|VPWS50", line):
            say("    " + re.sub(r"\s+", " ", line.strip())[:200])
    if k == "techinfo_index" or k == "xml_index":
        for m in sorted(set(re.findall(r'href="([^"]+\.(?:pdf|zip|xlsx))"', b.decode("utf-8", "replace"))))[:80]:
            say("    リンク：" + m)

open(f"{OUT}/report.md", "w").write("\n".join(REPORT) + "\n")
