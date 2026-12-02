"""wpe-22 2回目：ダウンロードの説明・形式・測り方のページと、見本の CSV、地点の一覧（高知の行）を読む。出典：環境省熱中症予防情報サイト。"""
import os, re, sys, time, subprocess, urllib.request, html
OUT = sys.argv[1] if len(sys.argv) > 1 else "out"; os.makedirs(OUT, exist_ok=True)
BASE = "https://www.wbgt.env.go.jp"; UA = "weather-note-cf research (wpe-22)"
def get(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60) as r: return r.status, r.read()
    except Exception as e: return getattr(e, "code", repr(e)[:60]), b""
    finally: time.sleep(1)
def text(b):
    t = b.decode("utf-8", "replace")
    t = re.sub(r"(?s)<(script|style)[^>]*>.*?</\1>", " ", t); t = re.sub(r"<br\s*/?>|</(p|tr|li|h\d|div)>", "\n", t); t = re.sub(r"<[^>]+>", " ", t)
    return re.sub(r"[ \t　]+", " ", html.unescape(t))
def show(path, keep=None, limit=6000):
    s, b = get(BASE + path); t = text(b) if not path.endswith(".pdf") else ""
    if path.endswith(".pdf") and b:
        f = f"{OUT}/{os.path.basename(path)}"; open(f, "wb").write(b); t = subprocess.run(["pdftotext", "-layout", f, "-"], capture_output=True, text=True).stdout
    lines = [l.strip() for l in t.splitlines() if l.strip()]
    if keep: lines = [l for l in lines if re.search(keep, l)]
    print(f"\n## {path}：HTTP {s}、{len(b)} バイト\n" + "\n".join(lines)[:limit])
    return b
show("/wbgt_data_download.php", r"黒球|実測|過去|期間|通年|冬|年|CSV|csv|API|地点|ダウンロード|時刻|単位|規約|回|間隔|制限", 5000)
show("/wbgt_data_download_csv_format.php", None, 6000)
show("/wbgt_data_download_help.php", r"黒球|実測|期間|通年|冬|年|回|間隔|制限|自動|API|時刻", 4000)
show("/wbgt_data_download_history.php", None, 3000)
show("/man15NH/wbgt_data_api_service_manual.pdf", r"黒球|実測|URL|http|期間|通年|年|間隔|回|制限|時刻|単位|形式|列|項目", 8000)
show("/doc_observation.php", r"黒球|直径|色|銅|高さ|露場|観測|実測|平均|瞬間|ISO|測", 5000)
show("/record_data.php", None, 1500)
b = show("/record_point.php?region=09", None, 2500)
for m in sorted(set(re.findall(r'href="([^"]+)"', b.decode("utf-8", "replace")))):
    if re.search(r"csv|record|74182|kochi|Kochi", m, re.I): print("  リンク", m)
s, b = get(BASE + "/data_service_sample/Tokyo_201907.csv"); print(f"\n## 見本 Tokyo_201907.csv：HTTP {s}\n" + b.decode("utf-8", "replace")[:900])
s, b = get(BASE + "/man15NH/wbgt_point_master-20260515.csv"); t = b.decode("utf-8-sig", "replace").splitlines()
print("\n## 地点の一覧（見出しと高知）\n" + t[0]); [print(l) for l in t if "74182" in l or "KOCHI" in l]
