"""気象庁の都府県の頁の viewPoint('s', 番号, 名前, カナ, 緯度度, 緯度分, 経度度, 経度分, 高さ, ...) と stations.json を照らす（.github/workflows/research-station-check.yml）。"""
import json, re, time, urllib.request

stations = json.load(open("shared/stations.json", encoding="utf-8"))
precs = sorted({s["precNo"] for s in stations})
jma = {}
for p in precs:
    url = f"https://www.data.jma.go.jp/stats/etrn/select/prefecture.php?prec_no={p}&block_no=&year=&month=&day=&view="
    html = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "station-check"}), timeout=30).read().decode("utf-8")
    for m in re.finditer(r"viewPoint\(([^)]*)\)", html):
        a = [x.strip().strip("'") for x in m.group(1).split(",")]
        if a[0] != "s":
            continue
        jma.setdefault(a[1], dict(prec=p, name=a[2], lat=[float(a[4]), float(a[5])], lon=[float(a[6]), float(a[7])], h=a[8]))
    time.sleep(1)

print(f"JMA s-points read: {len(jma)} from {len(precs)} prefecture pages")
names = {}
for k, v in jma.items():
    names.setdefault(v["name"], []).append(k)
bad = 0
for s in stations:
    b = s["blockNo"]
    j = jma.get(b)
    issues = []
    if not j:
        issues.append("番号が気象庁の頁に無い")
    else:
        if j["name"] != s["name"]:
            issues.append(f"名前：気象庁は {j['name']}")
        if j["prec"] != s["precNo"]:
            issues.append(f"precNo：気象庁は {j['prec']}")
        if j["lat"] != s["lat"] or j["lon"] != s["lon"]:
            issues.append(f"座標：気象庁は {j['lat']} {j['lon']}（json {s['lat']} {s['lon']}）")
    right = [k for k, v in jma.items() if v["name"] == s["name"]]
    if right and b not in right:
        jr = jma[right[0]]
        issues.append(f"同じ名前の気象庁の番号は {right[0]}（{jr['lat']} {jr['lon']}）")
    if issues:
        bad += 1
        print("NG", b, s["name"], s["prefecture"], "|", "；".join(issues))
print(f"stations.json: {len(stations)} 地点、ずれのある地点 {bad}")
print("--- JMA s-points not in stations.json ---")
have = {s["blockNo"] for s in stations}
for k, v in sorted(jma.items()):
    if k not in have:
        print("EXTRA", k, v["name"], v["prec"], v["lat"], v["lon"])

# 写し（test/data/jma-stations.json の元）：1 行の JSON で出す。
snap = {"source": "https://www.data.jma.go.jp/stats/etrn/select/prefecture.php?prec_no=<precNo>", "read": time.strftime("%Y-%m-%d"),
        "points": [dict(blockNo=k, precNo=v["prec"], name=v["name"], lat=[int(v["lat"][0]), v["lat"][1]], lon=[int(v["lon"][0]), v["lon"][1]]) for k, v in sorted(jma.items())]}
print("SNAPSHOT " + json.dumps(snap, ensure_ascii=False))
