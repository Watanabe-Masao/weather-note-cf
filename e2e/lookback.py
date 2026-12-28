# 記事の面（きのうの振り返り）の見た目。`vite build` のあとに：python3 e2e/lookback.py
# 作りものの記事（lookback-article.json）を開き、幅 320 と 390 で：図の中の字が重ならない（overlaps.js）、札の右へはみ出さない（spill.js）、棒が消えず、目盛りの字に線が重ならない（hidden.js）。
# 2026-12-27、幅 320 で予報の段の右が切れ、図の 2 つの字が重なっていた。ふだんの e2e には記事が無く、この面を開いていなかった。
import functools, http.server, json, os, subprocess, sys, threading, urllib.request
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.environ.get("WN_DIST") or os.path.join(HERE, "..", "dist", "client")
DATE, TODAY = "2026-12-15", "2026-12-16"
with open(os.path.join(HERE, "lookback-article.json"), encoding="utf-8") as f: MADE = json.load(f)
NOW = {"graph": None}
py = subprocess.Popen([sys.executable, os.path.join(HERE, "made_up_server.py")], env={**os.environ, "WN_TODAY": TODAY}, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
API = f"http://127.0.0.1:{int(py.stdout.readline())}"


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith("/api/"):
            if path == "/api/lookback":
                hit = f"date={DATE}" in self.path
                body, kind = json.dumps({"article": {**MADE["article"], "posFig": {"cap": "作りものの図の題", "graph": NOW["graph"], **MADE["table"]}} if hit else None}).encode(), "application/json"
            else:
                try:
                    with urllib.request.urlopen(API + self.path, timeout=30) as r: body, kind = r.read(), r.headers["content-type"]
                except OSError: self.send_response(503); self.end_headers(); return
            self.send_response(200); self.send_header("content-type", kind); self.end_headers(); self.wfile.write(body); return
        if not os.path.exists(os.path.join(DIST, path.lstrip("/"))): self.path = "/index.html"
        return super().do_GET()


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def check(name, bad):
    global ok
    ok &= not bad
    print(("  OK " if not bad else "  NG ") + name, "; ".join(bad))


CLOCK = """{const RD=Date,off=Date.parse('%sT03:00:00Z')-RD.now();
  globalThis.Date=class extends RD{constructor(...a){super(...(a.length?a:[RD.now()+off]))} static now(){return RD.now()+off}};}""" % TODAY
DAYS = """localStorage.setItem('weather-note:view', '{"single":true}'); sessionStorage.setItem('weather-note:page', 'board');
  sessionStorage.setItem('weather-note:view-days', JSON.stringify({ today: '%s', target: '%s', compare: '2025-12-15' }));""" % (TODAY, DATE)
with sync_playwright() as p:
    chrome = os.environ.get("WN_CHROME")
    b = p.chromium.launch(**({"executable_path": chrome} if chrome else {}), args=["--no-sandbox"])
    for width in (320, 390):
        for name, graph in MADE["variants"].items():
            NOW["graph"] = graph
            ctx = b.new_context(viewport={"width": width, "height": 844}, is_mobile=True, has_touch=True, locale="ja-JP", timezone_id="Asia/Tokyo", service_workers="block")
            ctx.add_init_script(CLOCK); ctx.add_init_script(DAYS)
            for f in ("calm.js", "overlaps.js", "spill.js", "hidden.js"): ctx.add_init_script(path=os.path.join(HERE, f))
            pg = ctx.new_page()
            pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/")
            pg.locator(".day-detail .dg-lead-btn").first.click()
            pg.locator(".day-text-sheet .dd-sum-line", has_text="振り返り").first.click()
            try: pg.wait_for_selector(".msheet.lb-sheet .lb-pos", timeout=15000)
            except Exception:  # 開かなかったときの画面を残す（2026-12-28、わけが記録から分からなかった）
                os.makedirs(os.path.join(HERE, "shots"), exist_ok=True)
                pg.screenshot(path=os.path.join(HERE, "shots", f"lookback-{width}-miss.png"))
                print(f"  NG LB 幅{width}・{name}：記事の面が開かない。開いている面：", pg.evaluate("[...document.querySelectorAll('.msheet')].map((e) => e.className + '：' + e.innerText.slice(0, 80))"), flush=True)
                raise
            pg.evaluate("document.querySelectorAll('.lb-sheet details').forEach((d) => (d.open = true))")
            pg.evaluate("window.__calm(8000, 300)")
            figs = pg.locator(".lb-sheet .lb-fig").count()
            check(f"LB 幅{width}・{name}：図が 4 つ出て、字が重ならず、札からはみ出さず、棒と目盛りが見える", ([] if figs == 4 else [f"図が {figs} つ"]) + pg.evaluate("[...__overlaps(), ...__spills(), ...__hidden()]"))
            ctx.close()
    b.close()
py.stdin.close()
sys.exit(0 if ok else 1)
