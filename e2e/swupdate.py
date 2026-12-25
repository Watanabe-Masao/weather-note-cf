# Run after `vite build`: python3 e2e/swupdate.py
# Simulates a deploy: load the built app, change sw.js (as a new build would), let the app look
# for it, then send the app to the background and see that it reloads onto the new worker, keeping the day.
import functools, http.server, shutil, tempfile, threading, os, sys
from playwright.sync_api import sync_playwright
from breaks import plain_text

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get("WN_DIST") or os.path.join(HERE, "..", "dist", "client")
DIST = os.path.join(tempfile.mkdtemp(), "dist")
shutil.rmtree(DIST, ignore_errors=True)
shutil.copytree(SRC, DIST)

DOWN = {"on": False}
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()
    def do_GET(self):
        if DOWN["on"]:  # 圏外の代わり：すべての接続を切る
            self.close_connection = True; self.connection.close(); return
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
    plain_text(pg); pg.add_init_script("""{const T=Date.parse('2026-11-10T03:00:00Z');const RD=Date;const off=T-RD.now();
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
    pg.context.close()

    # 圏外で満月の物語を開く（12/22 の独立検証）。読んだ絵は、そのあと新しい版が 2 回出ても残る。読めない絵は「読めない画像」の印を出さない。
    MOON = """{const T=Date.parse('2026-12-23T11:00:00Z');const RD=Date;const off=T-RD.now();
      class D extends RD{constructor(...a){super(...(a.length?a:[RD.now()+off]))} static now(){return RD.now()+off}}
      globalThis.Date=D;}"""
    ART = """() => { const f = [...document.querySelectorAll('.moon-story image, .moon-story img')].map((e) => [e.getAttribute('href') || e.getAttribute('src'), e]).filter(([u]) => u && u.startsWith('/event/'));
      return Promise.all([...new Set(f.map(([u]) => u))].map((u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = u })))
        .then((r) => ({ all: r.length, bad: r.filter((x) => !x).length, shown: f.filter(([, e]) => e.hasAttribute('data-broken') && getComputedStyle(e).visibility !== 'hidden').length, marked: f.filter(([, e]) => e.hasAttribute('data-broken')).length })) }"""
    def story(ctx):
        pg = ctx.new_page(); pg.goto("http://127.0.0.1:8811/"); pg.wait_for_selector(".brand-tap", timeout=20000)
        pg.wait_for_function("navigator.serviceWorker.controller !== null", timeout=20000)
        pg.locator(".brand-tap").click(); pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=20000)
        pg.wait_for_timeout(1500)  # 絵の読み込み（か失敗）が終わるまで。何枚読めたかを数えるので、わざと固定の待ち
        return pg, pg.evaluate(ART)
    def visitor(read):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, locale="ja-JP", timezone_id="Asia/Tokyo")
        plain_text(ctx); ctx.add_init_script(MOON); ctx.add_init_script("try { sessionStorage.setItem('weather-note:page', 'board') } catch {}")
        pg = ctx.new_page(); pg.goto("http://127.0.0.1:8811/"); pg.wait_for_function("navigator.serviceWorker.controller !== null", timeout=20000); pg.close()
        if read:
            pg, _ = story(ctx); pg.close()
            for n in (1, 2):
                src = open(f"{DIST}/sw.js").read()
                with open(f"{DIST}/sw.js", "w") as f: f.write(src.replace('const VERSION = "', f'const VERSION = "n{n}-', 1))
                pg = ctx.new_page(); pg.goto("http://127.0.0.1:8811/"); pg.evaluate("navigator.serviceWorker.getRegistration().then((r) => r.update())")
                pg.wait_for_function("(v) => caches.keys().then((k) => k.some((x) => x.startsWith('weather-note-' + v)))", arg=f"n{n}-", timeout=20000)
                pg.wait_for_timeout(1000); pg.close()
        DOWN["on"] = True
        pg, got = story(ctx); DOWN["on"] = False; ctx.close()
        return got
    got = visitor(True)
    check("圏外の物語：前に読んだ絵は、新しい版が 2 回出たあとでも全部出る", got["all"] > 20 and got["bad"] == 0 and got["marked"] == 0, got)
    got = visitor(False)
    check("圏外の物語：読んだことの無い絵は、「読めない画像」の印を出さない", got["bad"] > 20 and got["marked"] > 20 and got["shown"] == 0, got)
    b.close()
srv.shutdown()
print("ALL OK" if ok else "FAILED")
sys.exit(0 if ok else 1)
