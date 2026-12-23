# Run after `vite build`: python3 e2e/swupdate.py
# Simulates a deploy: load the built app, change sw.js (as a new build would), let the app look
# for it, then send the app to the background and see that it reloads onto the new worker, keeping the day.
import functools, http.server, shutil, tempfile, threading, os, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "dist", "client")
DIST = os.path.join(tempfile.mkdtemp(), "dist")
shutil.rmtree(DIST, ignore_errors=True)
shutil.copytree(SRC, DIST)

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
    def do_GET(self):
        if self.path.startswith("/api/"):
            self.send_response(503); self.end_headers(); return
        if not os.path.exists(os.path.join(DIST, self.path.split("?")[0].lstrip("/"))):
            self.path = "/index.html"
        return super().do_GET()

srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8811), functools.partial(H, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def check(name, cond, detail=""):
    global ok
    ok &= bool(cond)
    print(("OK  " if cond else "NG  ") + name, detail)

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    # 時計を昼に固定する（12/22：本物の時計のままだと、日本時間 23:54〜24:00 に走ったとき、下の「6 分あと」が日をまたぎ、
    # 再読み込みで前の日に戻るので「見ていた日」が変わって落ちた）。
    pg.add_init_script("""{const T=Date.parse('2026-11-10T03:00:00Z');const RD=Date;const off=T-RD.now();
      class D extends RD{constructor(...a){super(...(a.length?a:[RD.now()+off]))} static now(){return RD.now()+off}}
      globalThis.Date=D;}""")
    pg.add_init_script("try { sessionStorage.setItem('weather-note:page', 'board') } catch {}")  # 表の画面から（入り口の「今日」は e2e.py の FO）
    pg.goto("http://127.0.0.1:8811/")
    pg.wait_for_function("navigator.serviceWorker.controller !== null", timeout=20000)
    pg.reload(); pg.wait_for_selector(".side .date-button")
    pg.evaluate("window.__marker = 1")
    before = pg.locator(".side .date-button").first.inner_text()
    pg.locator(".side .arrow").nth(1).click()
    pg.wait_for_function("(b) => document.querySelector('.side .date-button').innerText !== b", arg=before)
    day = pg.locator(".side .date-button").first.inner_text()
    v1 = pg.evaluate("navigator.serviceWorker.controller.scriptURL")

    pg.evaluate("navigator.serviceWorker.addEventListener('controllerchange', () => window.__swChanged = true)")
    # A new build: sw.js changes.
    with open(f"{DIST}/sw.js", "a") as f: f.write("\n// new build\n")
    # Pretend the app was resumed more than 5 minutes later: move the clock and fire visibilitychange.
    pg.evaluate("""() => { const real = Date.now; Date.now = () => real() + 6 * 60_000;
      document.dispatchEvent(new Event('visibilitychange')); }""")
    pg.wait_for_function("window.__swChanged === true", timeout=20000)
    check("新しい版を自動で取りに行き、入れ替わる", True)
    pg.wait_for_timeout(500)  # 再読み込みが起きないことを確かめるので、わざと固定の待ち
    check("画面に出ている間は再読み込みしない", pg.evaluate("window.__marker") == 1)
    # 12/4 ②：新しい版が受け持ったら、開き直すまでこの画面は保存に書かない。状態の行で新しい版を知らせる（開き直すボタンつき。文言は 21:48 渡辺さん）。
    bar = pg.locator(".status-bar.version")
    check("新しい版が届いたことを知らせる（開き直すボタンつき）", bar.count() == 1 and "新しい版が届きました。開き直すと切り替わります。" in bar.inner_text() and "開き直す" in bar.inner_text(), bar.inner_text() if bar.count() else "")

    # Go to the background.
    with pg.expect_navigation(timeout=10000):
        pg.evaluate("""() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
          document.dispatchEvent(new Event('visibilitychange')); }""")
    pg.wait_for_selector(".side .date-button")
    try: pg.wait_for_function("(d) => document.querySelector('.side .date-button')?.innerText === d", arg=day, timeout=5000)
    except Exception: pass  # 違えば下の確認で落ちる
    check("裏に回ったら再読み込みして新しい版に", pg.evaluate("window.__marker") is None)
    check("見ていた日はそのまま", pg.locator(".side .date-button").first.inner_text() == day, day)
    b.close()
srv.shutdown()
print("ALL OK" if ok else "FAILED")
sys.exit(0 if ok else 1)
