"""wpe-22 黒球温度の下調べ 1回目（2026-12-02）：環境省熱中症予防情報サイトの、取れる場所・ファイルの形を探す。
GitHub Actions で動かす（.github/workflows/research-black-globe.yml、research/black-globe への push だけ）。
robots.txt を最初に読み、禁止があれば読まない。ページの中の .csv・.js・.pdf のリンクと、地点の一覧（高知の行）を出す。出典：環境省熱中症予防情報サイト。"""
import os, re, sys, time, urllib.request, urllib.robotparser
OUT = sys.argv[1] if len(sys.argv) > 1 else "out"
os.makedirs(OUT, exist_ok=True)
BASE = "https://www.wbgt.env.go.jp"
UA = "weather-note-cf research (wpe-22)"
def get(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as r:
            return r.status, r.read()
    except Exception as e:
        return getattr(e, "code", repr(e)[:60]), b""
    finally:
        time.sleep(1)
st, rb = get(BASE + "/robots.txt")
print(f"## robots.txt：HTTP {st}\n" + rb.decode("utf-8", "replace")[:800])
rp = urllib.robotparser.RobotFileParser(); rp.parse(rb.decode("utf-8", "replace").splitlines() if st == 200 else [])
def ok(url): return st != 200 or rp.can_fetch(UA, url)
pages = ["/data_service.php", "/record_data.php", "/wbgt_data_download.php", "/tos.php", "/doc_observation.php", "/wbgt.php"]
seen = set()
for p in pages:
    u = BASE + p
    if not ok(u): print(f"- {p}：robots で禁止。読まない"); continue
    s, b = get(u); t = b.decode("utf-8", "replace")
    open(f"{OUT}/{p.strip('/').replace('/', '_')}.html", "w").write(t)
    links = sorted(set(re.findall(r'(?:href|src)=["\']([^"\']+\.(?:csv|js|pdf|php)[^"\']*)', t)))
    print(f"\n## {p}：HTTP {s}、{len(t)} 文字、リンク {len(links)}")
    for l in links:
        if re.search(r"\.csv|\.pdf|record|download|dl/|data", l): print("  -", l)
    for l in links:
        if l.endswith(".js") and l not in seen and not l.startswith("http"):
            seen.add(l); js = BASE + "/" + l.lstrip("./") if not l.startswith("/") else BASE + l
            s2, b2 = get(js); jt = b2.decode("utf-8", "replace")
            hits = sorted(set(re.findall(r'["\'`]([^"\'`]*(?:\.csv|/dl/|record)[^"\'`]*)["\'`]', jt)))
            if hits: print(f"  - js {l}：", hits[:30])
    for m in sorted(set(re.findall(r'["\'`]([^"\'`\s]*\.csv[^"\'`\s]*)["\'`]', t))): print("  - csv（文字列）", m)
s, b = get(BASE + "/man15NH/wbgt_point_master-20260515.csv")
t = b.decode("shift_jis", "replace") if b else ""
print(f"\n## 地点の一覧：HTTP {s}、{len(t.splitlines())} 行\n" + "\n".join(t.splitlines()[:2]))
for line in t.splitlines():
    if "高知" in line or "74182" in line or "Kochi" in line: print(line)
