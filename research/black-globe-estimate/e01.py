"""wpe-22 続き e01：環境省の実況推定値の算出方法の資料（PDF）を読み、黒球温度の推定式の前後を文字のまま出す。出典：環境省熱中症予防情報サイト。"""
import re, subprocess, sys, time, urllib.request
UA = {"User-Agent": "weather-note-cf research (wpe-22)"}
for u in ["https://www.wbgt.env.go.jp/pdf/sg_epr/R0201/doc01-3-1.pdf"]:
    with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60) as r: b = r.read()
    open("/tmp/d.pdf", "wb").write(b); time.sleep(1)
    for mode in (["-layout"], ["-raw"]):
        t = subprocess.run(["pdftotext", *mode, "/tmp/d.pdf", "-"], capture_output=True, text=True).stdout
        lines = t.splitlines()
        print(f"\n# {u} {mode}：{len(b)} バイト、{len(lines)} 行")
        for i, l in enumerate(lines):
            if re.search(r"2\.[5-9]\)|2\.1[0-4]\)|黒球温度|Tg|日射量|風速|ＳＲ|SR|ＷＳ|手法|出典|参考文献|文献", l):
                print(f"{i:4d}: {l.rstrip()[:200]}")
