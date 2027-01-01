# イベントの日の見出し（docs/event-banner.md 6章）。`vite build` のあとに：python3 e2e/event.py 390|360
# 時計を満月の日（2026-11-24 ビーバームーン）に合わせ、3テーマで：絵の帯がアイコンと文字の場所に1枚、見出しの高さは
# ふだんの日と同じ、「比較｜1日」と重ならない、押すと説明が開き閉じると消える。絵が読めないと手描きの帯（アイコンつき）。
# ふだんの日は絵を読まず、前日は翌日の絵を読んでおく。
import time
import functools, http.server, json, threading, os, sys
from playwright.sync_api import sync_playwright
from breaks import plain_text
from tile_steps import open_settings

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.environ.get("WN_DIST") or os.path.join(HERE, "..", "dist", "client")
PORT = int(os.environ.get("WN_PORT", "8812"))
SHOTS = os.environ.get("WN_SHOTS")
W = int(sys.argv[1]) if len(sys.argv) > 1 else 390
ADMIN = {"on": False}  # 確認ページの段だけ、/api/auth/me が管理者を返す

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith("/api/auth/me") and ADMIN["on"]:
            body = json.dumps({"user": {"id": "u1", "loginId": "masao", "name": "渡辺", "role": "admin", "research": {"granted": False, "version": None, "at": None}, "consentVersion": 1}, "setup": False}).encode()
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(body); return
        if self.path.startswith("/api/"):
            self.send_response(503); self.end_headers(); return
        if not os.path.exists(os.path.join(DIST, self.path.split("?")[0].lstrip("/"))):
            self.path = "/index.html"
        return super().do_GET()

srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(H, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
ok = True
def check(name, cond, detail=""):
    global ok
    ok &= bool(cond)
    print(("  OK " if cond else "  NG ") + name, detail if not cond else "")

def clock(iso):
    return """{const T=Date.parse('%s');const RD=Date;const off=T-RD.now();
      class D extends RD{constructor(...a){super(...(a.length?a:[RD.now()+off]))} static now(){return RD.now()+off}}
      globalThis.Date=D;}""" % iso

HEAD = """() => { const h = document.querySelector('.app-head'); const art = document.querySelector('.brand-art');
  const own = document.querySelector('.brand');
  const others = [...h.querySelectorAll('button, [role=tab], a')].filter(e => !own.contains(e)).map(e => e.getBoundingClientRect()).filter(r => r.width > 0);
  const a = art && art.getBoundingClientRect();
  return { head: Math.round(h.getBoundingClientRect().height), art: a && { w: Math.round(a.width), h: Math.round(a.height), right: a.right },
    left: others.length ? Math.min(...others.filter(r => !a || r.left >= a.left).map(r => r.left)) : null,
    img: (document.querySelector('.brand-art img') || {}).naturalWidth || 0,
    icon: document.querySelectorAll('.brand-icon').length, hand: document.querySelectorAll('.brand-event').length } }"""

def until(pg, cond, timeout=5.0):
    """Waits until cond() is true (or the time is up), instead of a fixed sleep (#371). Waits with the page's
    own timer so the page's events (requests) keep coming in meanwhile (time.sleep would hold them)."""
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if cond(): return True
        pg.wait_for_timeout(100)
    return cond()

# 物語のスクロールが止まるまで（0.4秒ごとに見て、動いていなければ）。
# 止まったと見るのは、0.4秒ごとに3回続けて動かなかったとき（11/28：↑で一つ前のページへ運ぶ途中の一瞬の止まりを着いたと取り違え、
# 次の「横に払う」の基準 top1 がページの区切りでない所になって、#550・#556 の e2e (event) が落ちた。10287／10180 → 払って進むと 10853）。
settle_js = "new Promise((res) => { const s = document.querySelector('.moon-story'); let p = -1, still = 0; const t = () => { const c = s.scrollTop; if (Math.abs(c - p) < 0.5) { if (++still >= 3) return res(c); } else still = 0; p = c; setTimeout(t, 400); }; setTimeout(t, 400); })"

def page(b, iso, theme, block=False, reduced=False):
    ctx = b.new_context(viewport={"width": W, "height": 844}, device_scale_factor=2 if SHOTS else 1, is_mobile=True, has_touch=True, locale="ja-JP", timezone_id="Asia/Tokyo", service_workers="block",
                        reduced_motion="reduce" if reduced else "no-preference")
    plain_text(ctx); ctx.add_init_script(clock(iso))
    ctx.add_init_script("try { sessionStorage.setItem('weather-note:page', 'board') } catch {}")  # 表の画面から（入り口の「今日」は e2e.py の FO）
    ctx.add_init_script(f"try {{ localStorage.setItem('weather-note-theme', '{theme}') }} catch {{}}")
    asked = []
    ctx.on("request", lambda r: "/event/" in r.url and asked.append(r.url))
    if block: ctx.route("**/event/**", lambda r: r.fulfill(status=404, body="none"))
    pg = ctx.new_page()
    pg.goto(f"http://127.0.0.1:{PORT}/"); pg.wait_for_selector(".app-head .brand")
    return ctx, pg, asked

with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    print(f"イベントの日の見出し {W}px")
    for theme in ("navy", "warm", "mist"):
        ctx, pg, asked = page(b, "2026-11-10T03:00:00Z", theme)
        # 読まないことを確かめるので、前の日の先読み（数秒後）より長く待つ（わざと固定の待ち）。
        base = pg.evaluate(HEAD); pg.wait_for_timeout(3600)
        check(f"[{theme}] ふだんの日：アイコンと文字、絵は読まない", base["icon"] == 1 and base["art"] is None and base["hand"] == 0 and not asked, (base, asked))
        ctx.close()
        # 出す期間は「イベントの夜」の前日と当日（11/21 渡辺さん）。その前の日に、翌日から出す絵を読んでおく。
        ctx, pg, asked = page(b, "2026-11-22T03:00:00Z", theme)
        until(pg, lambda: any(f"/event/beaver-{theme}.webp?v=" in u for u in asked), 8.0)
        check(f"[{theme}] 出す前の日：翌日から出す絵を読んでおく", any(f"/event/beaver-{theme}.webp?v=" in u for u in asked), asked)
        ctx.close()
        ctx, pg, asked = page(b, "2026-11-23T03:00:00Z", theme)
        check(f"[{theme}] 前日：予告として絵の帯を出す", pg.locator(".brand-art").count() == 1, None)
        ctx.close()
        ctx, pg, asked = page(b, "2026-11-24T03:00:00Z", theme)
        pg.wait_for_function("(document.querySelector('.brand-art img') || {}).naturalWidth > 0", timeout=5000)
        ev = pg.evaluate(HEAD)
        if SHOTS: pg.locator(".app-head").screenshot(path=f"{SHOTS}-event-{theme}-{W}.png")
        check(f"[{theme}] 満月の日：絵の帯が1枚（アイコンなし）、横4：縦1、見出しの高さはふだんと同じ、右の操作と重ならない",
              ev["img"] > 0 and ev["icon"] == 0 and ev["hand"] == 0 and abs(ev["art"]["w"] / ev["art"]["h"] - 4) < 0.15 and ev["head"] == base["head"] and (ev["left"] is None or ev["art"]["right"] <= ev["left"]), (ev, base["head"]))
        # サインインすると右の歯車が「…」（記録と設定）になる（1/1。前は「記録」が増えた。12/22 実機：帯の文字の終わりがタブの下に隠れていた。サインインしていない形だけを見ていた）。
        ADMIN["on"] = True
        c3, p3, _ = page(b, "2026-11-24T03:00:00Z", theme)
        p3.wait_for_selector(".head-menu"); p3.wait_for_function("(document.querySelector('.brand-art img') || {}).naturalWidth > 0", timeout=5000)
        si = p3.evaluate(HEAD); c3.close(); ADMIN["on"] = False
        check(f"[{theme}] 満月の日にサインインしていても（右が「…」になる）、帯は縮んで右の操作と重ならない",
              abs(si["art"]["w"] / si["art"]["h"] - 4) < 0.25 and si["art"]["w"] > 60 and si["art"]["right"] <= si["left"] and si["head"] == base["head"], (si, base["head"]))
        pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
        sheet = pg.locator(".event-sheet").inner_text() if pg.locator(".event-sheet").count() else ""
        # 絵の読み込みを待ってから測る（12/22：遅い環境で、読み込む前の大きさ 0 を測って落ちた）。読めない絵なら、待ちきって下の確かめで落ちる。
        loaded = lambda q: until(pg, lambda: pg.evaluate("(q) => ((document.querySelector(q) || {}).naturalWidth || 0) > 0", q))
        loaded(".event-sheet img.event-pic")
        pic = pg.evaluate("(() => { const i = document.querySelector('.event-sheet img.event-pic'); return i ? { src: i.getAttribute('src'), w: i.naturalWidth } : null })()")
        # 月のカードの月は画像で持つ（キャンバスのままだと、iPhone で絵本を見て戻ったときに中身が捨てられて月だけ消えた。12/22 実機）。
        loaded(".event-sheet .emc-sky > img.moon-glyph")
        check(f"[{theme}] 説明：月のカードの月は画像になっている", pg.evaluate("(() => { const i = document.querySelector('.event-sheet .emc-sky > img.moon-glyph'); return !!i && i.naturalWidth > 0 })()"))
        # 説明の主役は文字の無い四角い絵（11/20 渡辺さん「ロゴ入りをそのまま使うのは下品」）と、名前を大きく。
        check(f"[{theme}] 説明：主役は文字の無い四角い絵と名前（ロゴ入りの帯は出さない）、満月の時刻とあと何時間、月の出入り",
              pic and "/event/beaver-icon.webp" in pic["src"] and pic["w"] > 0 and pg.locator(".event-sheet .event-stage-text b", has_text="ビーバームーン").count() == 1
              and pg.locator(".event-sheet img[src*='-navy.webp'], .event-sheet img[src*='-warm.webp'], .event-sheet img[src*='-mist.webp']").count() == 0
              and "23:54" in sheet and "あと" in sheet and "月の出" in sheet and pg.locator(".event-sheet svg.event-path .event-path-line").count() >= 1 and pg.locator(".event-sheet .event-path-peak").count() == 1, (pic, sheet[:60]))
        # 満月の物語（11/20、全画面のスクロール、GSAP）：説明のボタンで開き、本の表紙 → 絵本の場面（一文が一コマ）→ 章が並ぶ。最後までスクロールでき、閉じると説明に戻る。
        if theme == "navy":
            pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
            st = pg.evaluate("""() => { const s = document.querySelector('.moon-story'); if (!s) return null;
              return { h2: (s.querySelector('.bk-front h2') || {}).textContent, info: s.querySelectorAll('.ms-info .event-moment-card, .ms-info .event-night').length, chapters: s.querySelectorAll('.ms-chapter').length, caps: s.querySelectorAll('.ms-world .ms-cap[data-i]').length, title: (s.querySelector('.ms-world .ms-cap-title') || {}).textContent, svg: s.querySelectorAll('.ms-world svg.bw .bw-stick').length,
                       text: s.querySelector('.bk-tag')?.textContent === 'いっぽん。また、いっぽん。' && s.textContent.includes('名前のひみつ') && s.textContent.includes('自然と科学') && s.textContent.includes('はらり、はらり。') && !s.querySelector('.ms-epilogue') && s.textContent.includes('満月の物語の本棚') && s.querySelectorAll('.ms-shelf .ms-spine').length === 13 && s.querySelectorAll('.ms-shelf .ms-spine-gap').length === 1,
                       scroll: s.scrollHeight - s.clientHeight, gsap: !!document.querySelector('.moon-story.ready') } }""")
            # 絵本の形（11/21 承認C の PR-3）：順番は 絵本 → あとがき → 自然と科学 → 今夜の月 → 本棚。物語の終わり（ページ送りの
            # 最後の区切り）はあとがき。物語の月は今夜の情報へ移さない。「物語をとばす」はあとがきへ、そこから↑で絵本へ戻れる。
            order = pg.evaluate("""() => { const s = document.querySelector('.moon-story'); const at = (q) => { const e = s.querySelector(q); return e ? [...s.querySelectorAll('section')].indexOf(e.closest('section')) : -1 };
              const texts = [...s.querySelectorAll('.ms-text')].map((e) => [...s.querySelectorAll('section')].indexOf(e));
              return { after: texts[0], science: texts[1], info: at('.ms-info'), shelf: at('.ms-tonight'), end: at('[data-story-end]'), fly: s.querySelectorAll('.ms-flymoon').length, kicker: (s.querySelector('.ms-paper-kicker') || {}).textContent } }""")
            check("満月の物語（絵本の形）：あとがき → 自然と科学 → 今夜の月 → 本棚、物語の終わりはあとがき、物語の月は移さない",
                  order["after"] >= 0 and order["after"] < order["science"] < order["info"] < order["shelf"] and order["end"] == order["after"] and order["fly"] == 0 and order["kicker"] == "物語のあとがき", order)
            # 自動で読む（11/25 渡辺さん）：押すと1ページずつ進み、さわる（キー）と止まる。
            auto = pg.locator(".moon-story .ms-auto .btn")
            a0 = pg.evaluate("document.querySelector('.moon-story').scrollTop")
            auto.click()
            pg.wait_for_function(f"document.querySelector('.moon-story').scrollTop > {a0} + 300", timeout=15000)
            pressed = auto.get_attribute("aria-pressed")
            pg.locator(".moon-story .ms-world-stage").dispatch_event("pointerdown"); pg.wait_for_timeout(300)
            check("満月の物語：「自動で読む」で進み、さわると止まる（ボタンは「止める」→「自動で読む」）", pressed == "true" and auto.inner_text() == "自動で読む" and auto.get_attribute("aria-pressed") == "false", (pressed, auto.inner_text()))
            # 止める → 自動で読む（11/26）：「止める」で止まり（12/22 から、文が出かけなら句読点までの一区切りが出きる所まで進んで止まる）、また押すと止めた所から朗読の速さで続ける（ページの途中で
            # 止めても、次のページを飛ばさない。前は行き先まで運び続け、再開で次の区切りまで一度に運んでいた）。
            sc = "document.querySelector('.moon-story').scrollTop"
            auto.click()
            pg.wait_for_function("(() => { const c = document.querySelector('.moon-story .ms-cap[data-i=\"1\"]'); return c && +getComputedStyle(c).opacity > 0.9 })()", timeout=45000)
            pg.wait_for_timeout(1500)
            auto.click(); p0 = pg.evaluate(sc); pg.evaluate(settle_js); p1 = pg.evaluate(sc); pg.wait_for_timeout(700); p1b = pg.evaluate(sc)
            auto.click(); pg.wait_for_timeout(1200); p2 = pg.evaluate(sc)
            auto.click(); vh = pg.evaluate("innerHeight")
            check("満月の物語：「止める」で止まり（進んでも今の一区切りが出きるまで）、また押すと止めた所から朗読の速さで続ける（次のページを飛ばさない）",
                  0 <= p1 - p0 < vh * 0.2 and abs(p1b - p1) < 2 and 0 < p2 - p1 < vh * 0.4, (p0, p1, p1b, p2, vh))
            # 指でのさわり方（12/22 渡辺さん、iPhone の録画「途中で止まりましたね」）。本物の指の合図（touch → click の順）で：
            # ①軽くふれただけでは自動で読むのは止まらない ②「止める」を指で押すと一度で止まり、ボタンも戻る ③指で送ると止まり、手で送れる
            # ④手で送っている途中にふれて止めても、文が半分浮かんだまま残らない。
            cdp = pg.context.new_cdp_session(pg)
            touch = lambda k, *pts: cdp.send("Input.dispatchTouchEvent", {"type": k, "touchPoints": [{"x": x, "y": y} for x, y in pts]})
            half_js = "[...document.querySelectorAll('.moon-story .ms-cap')].filter(c => +getComputedStyle(c).opacity > 0.05).flatMap(c => [...c.querySelectorAll('.ms-ch')].map(e => +getComputedStyle(e).opacity * +getComputedStyle(c).opacity)).filter(v => v > 0.05 && v < 0.95).length"
            auto.tap(); pg.wait_for_timeout(1500)
            t0 = pg.evaluate(sc); pg.touchscreen.tap(200, 600); pg.wait_for_timeout(1500); t1 = pg.evaluate(sc); still = auto.inner_text()
            auto.tap(); pg.wait_for_timeout(200); off = (auto.inner_text(), auto.get_attribute("aria-pressed")); pg.evaluate(settle_js)
            s0 = pg.evaluate(sc); pg.wait_for_timeout(800); s1 = pg.evaluate(sc)
            auto.tap(); pg.wait_for_timeout(1200); d0 = pg.evaluate(sc)
            touch("touchStart", (200, 600)); [touch("touchMove", (200, 600 - 12 * k)) or pg.wait_for_timeout(40) for k in range(1, 11)]; pg.wait_for_timeout(150); touch("touchEnd")
            pg.wait_for_timeout(200); d1 = pg.evaluate(sc); taken = auto.inner_text()
            check("満月の物語（指）：自動で読む間、軽くふれても止まらず進み続ける。「止める」は一度で止まってボタンも戻る。指で送ると止まり、手で送れる",
                  still == "止める" and t1 - t0 > 10 and off == ("自動で読む", "false") and abs(s1 - s0) < 2 and taken == "自動で読む" and d1 - d0 > 60, (still, t0, t1, off, s0, s1, taken, d0, d1))
            halves = []
            for wait in (900, 2100, 3300, 4700):
                pg.evaluate(settle_js); pg.touchscreen.tap(200, 600); pg.wait_for_timeout(wait); pg.touchscreen.tap(200, 600)
                pg.evaluate(settle_js); pg.wait_for_timeout(900); halves.append(pg.evaluate(half_js))
            check("満月の物語（指）：手で送っている途中にふれて止めても、文が半分浮かんだまま残らない", halves == [0, 0, 0, 0], halves)
            pg.locator(".moon-story .ms-skip > .btn").click()
            pg.wait_for_function("(() => { const s = document.querySelector('.moon-story'); const e = s.querySelector('[data-story-end]'); return Math.abs(s.scrollTop - e.offsetTop) < 4 })()", timeout=45000)
            pg.evaluate(settle_js)
            top0 = pg.evaluate("document.querySelector('.moon-story').scrollTop")
            pg.keyboard.press("ArrowUp")
            # 朗読の速さで一つ前の区切りへ運ぶ（数秒）。動き終わるまで待つ。
            pg.wait_for_function(f"document.querySelector('.moon-story').scrollTop < {top0} - 100", timeout=15000); pg.evaluate(settle_js)
            top1 = pg.evaluate("document.querySelector('.moon-story').scrollTop")
            check("満月の物語（絵本の形）：「物語をとばす」であとがきの頭へ、↑で絵本の最後のページへ戻る", top1 < top0 - 100, (top0, top1))
            # 横に払う（11/21 渡辺さん）：縦書きの本と同じく、右から左で前、左から右で次。画面の端から始めた払いは受けない。
            swipe = """([x0, x1]) => new Promise((res) => { const el = document.querySelector('.moon-story'); const mk = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 500 });
              const fire = (t, x) => el.dispatchEvent(new TouchEvent(t, { touches: t === 'touchend' ? [] : [mk(x)], changedTouches: [mk(x)], cancelable: true, bubbles: true }));
              fire('touchstart', x0); let i = 1; const tick = () => { fire('touchmove', x0 + (x1 - x0) * i / 8); if (++i <= 8) setTimeout(tick, 16); else { fire('touchend', x1); res(); } }; setTimeout(tick, 16); })"""
            # 止まったと見るのは、0.4秒ごとに3回続けて動かなかったとき（11/24：朗読の速さで運ぶ途中の一瞬の止まりを、着いたと
            # 取り違えて main の e2e が落ちた。15743 → 14258 → 14258 → 14673）。
            # さらに、その 0.4 秒の間に画面が 6 コマ以上進んでいたときだけ数える（12/01：ページ送りは時刻で位置を決めるので、
            # 画面の更新が来ない間は運ぶ途中でも scrollTop が動かない。CI でそれを着いたと取り違え、↑ のあと「頭を通って朗読の
            # 速さで読み進む」途中の所を最後のページと記録して落ちた。main 497d48d の 390：10142, 9924, 9924, 10853、#648 の 360：
            # 10853, 10853, 10853, 11276）。60 秒たっても止まらなければ、そのときの値を返す（試験は値で落ちる）。
            settle = "new Promise((res) => { const s = document.querySelector('.moon-story'); let n = 0; const f = () => { n++; requestAnimationFrame(f); }; requestAnimationFrame(f); let p = -1, still = 0, n0 = 0; const t0 = performance.now(); const t = () => { const c = s.scrollTop; if (Math.abs(c - p) < 0.5 && n - n0 >= 6) { if (++still >= 3) return res(c); } else still = 0; if (performance.now() - t0 > 60000) return res(c); p = c; n0 = n; setTimeout(t, 400); }; setTimeout(t, 400); })"
            # ↑ で最後のページに着いたかを、同じ待ち方で確かめ直してから払う（払いの指が触れると、運ぶ途中ならそこで止まるため）。
            top1 = pg.evaluate(settle)
            pg.evaluate(swipe, [W - 80, 80]); back = pg.evaluate(settle)
            pg.evaluate(swipe, [8, W - 80]); edge = pg.evaluate(settle)
            pg.evaluate(swipe, [80, W - 80]); fwd = pg.evaluate(settle)
            check("満月の物語（絵本の形）：横に払っても一つ戻る・進む（右から左で前、左から右で次、端から始めた払いは受けない）",
                  back < top1 - 100 and abs(edge - back) < 3 and abs(fwd - top1) < 4, (top1, back, edge, fwd))
            # 今夜の情報の見出し（「12/23 の夜のコールドムーン」）：満月の名前は1語で、途中で折り返さない（12/1 実機で「ン」だけ次の行に出た）。
            nm = pg.evaluate("(() => { const e = document.querySelector('.moon-story .ms-info h3 .ms-name'); return e ? [e.textContent, e.getClientRects().length, e.getBoundingClientRect().right <= innerWidth] : null })()")
            check("満月の物語：今夜の情報の見出しで、満月の名前を途中で折り返さない（はみ出さない）", nm is not None and nm[1] == 1 and nm[2], nm)
            pg.evaluate("document.querySelector('.moon-story').scrollTo(0, 1e6)"); pg.wait_for_selector(".moon-story .ms-end .btn")
            end = pg.locator(".moon-story .ms-end .btn", has_text="閉じる").count()
            pg.locator(".moon-story .ms-close .icon-btn").click(); pg.wait_for_selector(".moon-story", state="detached")
            check("満月の物語：本の表紙の名前・絵本の場面（9コマ・住みかの枝）・今夜の情報（瞬間とその夜の空のカード）・由来・自然・本棚（13冊と読んでいる本の空き）・最後まで動く、閉じると説明に戻る",
                  st and st["h2"] == "ビーバームーン" and st["caps"] == 9 and st["title"] == "ビーバームーン。" and st["svg"] > 20 and st["info"] == 2 and st["chapters"] >= 4 and st["text"] and st["scroll"] > 2000 and st["gsap"] and end == 1 and pg.locator(".moon-story").count() == 0 and pg.locator(".event-sheet").count() == 1, st)
        pg.locator(".event-sheet .icon-btn.close").click(); pg.wait_for_selector(".event-sheet", state="detached")
        check(f"[{theme}] 押すと説明（ビーバームーン）、閉じると消える", "ビーバームーン" in sheet and pg.locator(".event-sheet").count() == 0, sheet[:40])
        ctx.close()
        ctx, pg, asked = page(b, "2026-11-24T03:00:00Z", theme, block=True)
        pg.wait_for_selector(".brand-event-art svg")  # 帯の絵は要るときに読む（12/24）
        fb = pg.evaluate(HEAD)
        check(f"[{theme}] 絵が読めないと手描きの帯（アイコンつき）、見出しの高さは同じ", fb["art"] is None and fb["hand"] == 1 and fb["icon"] == 1 and fb["head"] == base["head"], fb)
        ctx.close()
    # コールドムーンの場面（11/22 PR-2、実装計画 v0.2）：12/23 の夜に物語を開くと、雪の森の場面（9コマ）・穴のある幹・
    # 表紙の絵・閉じた本の型押し。「物語をとばす」はあとがきへ。ビーバームーンの場面は出ない。
    ctx, pg, asked = page(b, "2026-12-23T11:00:00Z", "navy")
    pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
    pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
    cw = pg.evaluate("""() => { const s = document.querySelector('.moon-story'); return {
        h2: s.querySelector('h2')?.textContent, cw: s.querySelectorAll('svg.cw:not([data-over])').length, bw: s.querySelectorAll('svg.bw').length,
        trunk: s.querySelectorAll('svg.cw .cw-trunk').length, caps: s.querySelectorAll('.ms-cap').length, beats: s.querySelectorAll('.ms-beat').length,
        cover: s.querySelectorAll('.bk-cover svg.bca').length, medal: !!s.querySelector('img.ms-endbook-art[src*="/cold/emboss-medal"]'),
        moon: s.querySelectorAll('svg.cw [data-story-moon]').length } }""")
    pg.locator(".moon-story .ms-skip > .btn").click()
    pg.wait_for_function("(() => { const s = document.querySelector('.moon-story'); const e = s.querySelector('[data-story-end]'); return Math.abs(s.scrollTop - e.offsetTop) < 4 })()", timeout=45000)
    after = pg.evaluate("(() => { const s = document.querySelector('.moon-story'); return (s.querySelector('[data-story-end] .ms-paper-kicker') || {}).textContent })()")
    check("コールドムーン：雪の森の場面（9コマ・9ページ・穴のある幹・月は一つ）、表紙の絵と閉じた本の型押し、「物語をとばす」はあとがきへ",
          cw["h2"] == "コールドムーン" and cw["cw"] == 1 and cw["bw"] == 0 and cw["trunk"] == 1 and cw["caps"] == 9 and cw["beats"] == 9 and cw["cover"] == 1 and cw["medal"] and cw["moon"] == 1 and after == "物語のあとがき", (cw, after))
    ctx.close()
    # ウルフムーンの場面（12/22 PR-2、実装計画 v0.2）：5コマ・5ページ・6頭・月は一つ。表紙と閉じた本の型押し。場面のあとは
    # あとがき → 自然と科学 → 今夜の月の順で、「物語をとばす」はあとがきへ。古い物語の文（tale）は出ない。
    ctx, pg, asked = page(b, "2027-01-22T11:00:00Z", "navy")
    pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
    pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
    wf = pg.evaluate("""() => { const s = document.querySelector('.moon-story'); const n = (q) => s.querySelectorAll(q).length; const top = (e) => e ? e.getBoundingClientRect().top : NaN; const t = [...s.querySelectorAll('.ms-cap')];
        const after = [...s.querySelectorAll('.ms-paper-kicker')].find(e => e.textContent === '物語のあとがき'), sci = [...s.querySelectorAll('h3')].find(e => e.textContent.trim() === '自然と科学'), info = s.querySelector('.ms-info');
        return { n: t.length, beats: n('.ms-beat'), ww: n('svg.ww'), other: n('svg.cw, svg.bw'), pack: n('svg.ww [data-wolf-stand]'), moon: n('svg.ww [data-story-moon]'), cover: n('.bk-cover svg.bca'), medal: !!s.querySelector('img.ms-endbook-art[src*="/wolf/emboss-medal"]'),
          name: t[3]?.textContent.replace(/\\s/g, '').endsWith('ウルフムーン。'), last: t.at(-1)?.textContent.replace(/\\s/g, ''), all: s.textContent.includes('仲間とともに生きる命の物語'), order: [top(t[0]), top(after), top(sci), top(info)] } }""")
    pg.locator(".moon-story .ms-skip > .btn").click()
    pg.wait_for_function("(() => { const s = document.querySelector('.moon-story'); const e = s.querySelector('[data-story-end]'); return Math.abs(s.scrollTop - e.offsetTop) < 4 })()", timeout=45000)
    after = pg.evaluate("(() => { const s = document.querySelector('.moon-story'); return (s.querySelector('[data-story-end] .ms-paper-kicker') || {}).textContent })()")
    check("ウルフムーン：雪の谷と尾根の場面（5コマ・6頭・月は一つ、名前は4ページの終わり）→ あとがき → 自然と科学 → 今夜の月。「物語をとばす」はあとがきへ",
          wf["n"] == 5 and wf["beats"] == 5 and wf["ww"] == 1 and wf["other"] == 0 and wf["pack"] == 6 and wf["moon"] == 1 and wf["cover"] == 1 and wf["medal"] and wf["name"] and "まるくなります" in (wf["last"] or "") and not wf["all"] and all(x == x for x in wf["order"]) and wf["order"] == sorted(wf["order"]) and after == "物語のあとがき", (wf, after))
    ctx.close()
    # 下の案内（「タップかスワイプで次へ」）を数える補助（moon-10・moon-12）：0.1 秒ごとに scrollTop を window.__ys に残し、
    # 案内が出ていた回数と、そのうち案内の四角が見えている字（本文・あとがき。操作の表示は除く）と重なった回数を
    # window.__hint に数える。止めるときは clearInterval(window.__rec)。
    HINT_REC = """() => { const s = document.querySelector('.moon-story'); const h = s.querySelector('.ms-swipe-hint'); window.__ys = []; window.__hint = [0, 0];
        const over = () => { const r = h.getBoundingClientRect(); const tw = document.createTreeWalker(s, NodeFilter.SHOW_TEXT); let t;
            while ((t = tw.nextNode())) { const el = t.parentElement; if (!t.textContent.trim() || !el || el.closest('.ms-swipe-hint, .ms-topband, .ms-skip, .ms-close, .ms-auto, .ms-dots, button')) continue;
                const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity < 0.1) continue;
                const rg = document.createRange(); rg.selectNodeContents(t);
                for (const q of rg.getClientRects()) if (q.width > 0 && q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom) return true; }
            return false; };
        window.__rec = setInterval(() => { window.__ys.push([performance.now(), s.scrollTop]);
            if (h.classList.contains('on') && +getComputedStyle(h).opacity > 0.3) { window.__hint[0]++; if (over()) window.__hint[1]++; } }, 100) }"""
    # 手で送って、ページの区切りに止まるまで待ち、さわらずに wait 秒おく（案内は止まって 3.5 秒で出る作り）。
    def step_and_idle(pg, wait):
        pg.keyboard.press("ArrowDown")
        pg.wait_for_function("(() => { const s = document.querySelector('.moon-story'); const p = window.__ys; return p.length > 12 && p.slice(-12).every((v) => Math.abs(v[1] - s.scrollTop) < 0.5) })()", timeout=30000)
        pg.wait_for_timeout(wait * 1000)
    # 動きを減らす設定で「自動で読む」（moon-9、12/01 渡辺さん「読むには早い」）：文はページごとに一度に並び、運ぶのは短い
    # （0.45 秒）。ページの文の頭に止まったら、ふだんと同じ読む速さの決まりで、そのページを読む時間だけとどまる
    # （MoonStory.tsx の reducedAutoHold。コールドムーン 1P は約 12 秒、2P は約 11 秒）。前は止まって 0.05 秒で次へ進み、
    # 1P から 9P まで約 5 秒で流れきっていた。1P と 2P で、それぞれ 6 秒以上とどまることを見る。
    ctx, pg, asked = page(b, "2026-12-23T11:00:00Z", "navy", reduced=True)
    pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
    pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
    # 1P・2P・3P の文の頭に止まる所（storyStops の reduce と同じ：文の頭から上の帯の高さ＋8px 上）。
    at = pg.evaluate("""() => { const s = document.querySelector('.moon-story'); const band = (s.querySelector('.ms-topband')?.offsetHeight ?? 0) + 8;
        const top = s.getBoundingClientRect().top - s.scrollTop;
        return [0, 1, 2].map((i) => Math.round(s.querySelector(`.ms-cap[data-i="${i}"]`).getBoundingClientRect().top - top - band)) }""")
    # あわせて、下の案内（「タップかスワイプで次へ」）が出ていないか・出ていたら見えている字と重なっていないかを数える
    # （moon-10：ページにとどまる間に、止まって数秒で出る案内が本文・あとがきの字に重なっていた）。
    pg.evaluate(HINT_REC)
    pg.locator(".moon-story .ms-auto .btn").click()
    pg.wait_for_function(f"document.querySelector('.moon-story').scrollTop >= {at[2]} - 2", timeout=90000)
    pg.locator(".moon-story .ms-auto .btn").click()
    ys = pg.evaluate("() => { clearInterval(window.__rec); return window.__ys }")
    hint = pg.evaluate("window.__hint")
    # それぞれの止まる所に、何秒とどまったか（その位置から 2px 以内にいた時間）。
    stay = [round(sum(0.1 for _, y in ys if abs(y - a) <= 2), 1) for a in at[:2]]
    check("満月の物語（動きを減らす設定）：「自動で読む」でも、ページの文の頭でそのページを読む時間だけとどまる（1P・2P とも 6 秒以上）",
          stay[0] >= 6 and stay[1] >= 6, (at, stay))
    # 自動で読むあいだは案内を出さない（moon-10）。1P・2P にそれぞれ 6 秒以上とどまるので、出す作りなら必ず出る（止まって 3.5 秒）。
    check("満月の物語（動きを減らす設定）：自動で読むあいだは下の案内を出さず、案内と本文の字が重ならない",
          hint == [0, 0], {"出ていた回数": hint[0], "字と重なった回数": hint[1]})
    ctx.close()
    # 動きを減らす設定で手で送る（moon-12、12/01 渡辺さん「Aで」）：その設定では、手で送るときも案内を出さない（字が画面
    # いっぱいに並ぶので、どこに出しても字に重なる）。1P〜3P の区切りに止まって、それぞれ 5 秒さわらずにおく。
    ctx, pg, asked = page(b, "2026-12-23T11:00:00Z", "navy", reduced=True)
    pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
    pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
    pg.evaluate(HINT_REC); pg.locator(".moon-story").focus()
    # 表紙 → 本の終わり → 場面の頭 → 1P・2P・3P
    for k in range(6): step_and_idle(pg, 5 if k >= 3 else 0.5)
    y = pg.evaluate("document.querySelector('.moon-story').scrollTop")
    hint = pg.evaluate("() => { clearInterval(window.__rec); return window.__hint }")
    check("満月の物語（動きを減らす設定）：手で送って止まっても下の案内を出さず、案内と本文の字が重ならない",
          hint == [0, 0] and y > 0, {"止まった所": y, "出ていた回数": hint[0], "字と重なった回数": hint[1]})
    ctx.close()
    # ふだんの設定（動きを減らさない）では、手で送って止まると今までどおり案内が出る（moon-12 で変えないこと）。
    ctx, pg, asked = page(b, "2026-12-23T11:00:00Z", "navy")
    pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
    pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
    pg.evaluate(HINT_REC); pg.locator(".moon-story").focus()
    step_and_idle(pg, 5)
    hint = pg.evaluate("() => { clearInterval(window.__rec); return window.__hint }")
    tap = pg.evaluate("document.querySelector('.ms-swipe-hint').classList.contains('on')")
    check("満月の物語（ふだんの設定）：手で送って止まると、今までどおり下の案内が出る", hint[0] > 0 and tap, {"出ていた回数": hint[0]})
    ctx.close()
    # 押せると気づかせる光は、絵の月に重なる（1/1：月が左の端に寄ったウルフムーンの帯で、光だけが月の右に出ていた）。
    # 絵の月（左 4 割の、明るく黄みのある所）の中心と、光の中心を、画面で比べる。
    for name, at in (("ビーバームーン", "2026-11-24T11:00:00Z"), ("ウルフムーン", "2027-01-22T11:00:00Z"), ("スノームーン", "2027-02-20T11:00:00Z")):
        ctx, pg, asked = page(b, at, "navy")
        pg.wait_for_function("(document.querySelector('.brand-art img') || {}).naturalWidth > 0", timeout=5000)
        m = pg.evaluate("""() => {
          const i = document.querySelector('.brand-art img'), c = document.createElement('canvas'), W = c.width = i.naturalWidth, H = c.height = i.naturalHeight;
          const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, W, H).data, xs = [], ys = [];
          for (let y = 0; y < H; y++) for (let x = 0; x < W * 0.4; x++) { const p = (y * W + x) * 4; if (d[p] > 215 && d[p + 1] > 180 && d[p + 2] > 110 && d[p + 2] < 215) { xs.push(x); ys.push(y); } }
          const mid = (a) => a.sort((p, q) => p - q)[a.length >> 1], b = document.querySelector('.brand-art').getBoundingClientRect(), s = getComputedStyle(document.querySelector('.brand-art'), '::before');
          return { n: xs.length, moon: [mid(xs) / W * 100, mid(ys) / H * 100], glow: [parseFloat(s.left) / b.width * 100, parseFloat(s.top) / b.height * 100], shift: s.translate };
        }""")
        check(f"見出しの光は絵の月に重なる（{name}）", m["n"] > 300 and m["shift"].startswith("-50%") and abs(m["moon"][0] - m["glow"][0]) < (3 if name == "ビーバームーン" else 1.2) and abs(m["moon"][1] - m["glow"][1]) < (20 if name == "ビーバームーン" else 4), m)
        # 押して開く説明の四角い絵も同じ（1/2 の読み手：絵を替えたのに、光だけ前の絵の月の所に残っていた）。光の箱は絵の 1.5 倍。
        pg.locator(".brand-tap").click(); pg.wait_for_function("(document.querySelector('.event-stage-pic img') || {}).naturalWidth > 0", timeout=5000)
        m = pg.evaluate("""() => {
          const i = document.querySelector('.event-stage-pic img'), c = document.createElement('canvas'), W = c.width = i.naturalWidth, H = c.height = i.naturalHeight;
          const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, W, H).data, xs = [], ys = [];
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = (y * W + x) * 4; if (d[p] > 215 && d[p + 1] > 180 && d[p + 2] > 90 && d[p + 2] < 225) { xs.push(x); ys.push(y); } }
          const mid = (a) => a.sort((p, q) => p - q)[a.length >> 1], at = getComputedStyle(document.querySelector('.event-glow')).backgroundImage.match(/at ([\d.]+)% ([\d.]+)%/);
          return { n: xs.length, moon: [mid(xs) / W * 100, mid(ys) / H * 100], glow: at && [at[1] * 1.5 - 25, at[2] * 1.5 - 25] };
        }""")
        check(f"説明の四角い絵でも、光は絵の月に重なる（{name}）", m["n"] > 300 and m["glow"] and abs(m["moon"][0] - m["glow"][0]) < 4 and abs(m["moon"][1] - m["glow"][1]) < 4, m)
        ctx.close()
    # 5:00 の切り替え（12/22 の独立検証。イベントの一日は日本時間の 5:00 で替わる＝20:00Z）。開いたままの画面も、ほかの用事で描き
    # 直されるのを待たずに替わる：5:00 の数秒前に開いて、帯がしまわれるのを待つ（前は 6〜25 分かかった）。
    ctx, pg, asked = page(b, "2026-12-23T19:59:52Z", "navy")
    was = pg.locator(".brand-art").count()
    gone = until(pg, lambda: pg.locator(".brand-tap").count() == 0, 25.0)
    check("5:00 の切り替え：開いたままでも、5:00 を過ぎたらすぐ帯がしまわれる", was == 1 and gone and pg.evaluate("Date.now()") >= 1798056000000, (was, gone))
    ctx.close()
    # 物語が開いている間、後ろの画面は描かない。通り過ぎた場面も描かない。戻る・閉じると元どおり（12/25、iPhone のメモリ）。
    ctx, pg, asked = page(b, "2026-12-23T19:00:00Z", "navy")
    pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
    pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
    seen_ = lambda: pg.evaluate("['.ms-world-stage', '.event-sheet'].map((q) => { const e = document.querySelector(q); return e && getComputedStyle(e).visibility }).join()")
    top_ = lambda f: pg.evaluate("(f) => { const s = document.querySelector('.moon-story'), w = s.querySelector('.ms-world'); s.scrollTo(0, w.offsetTop + w.offsetHeight * f) }", f)
    top_(0.4); mid = until(pg, lambda: seen_() == "visible,hidden"); top_(1.3); past = until(pg, lambda: seen_() == "hidden,hidden"); top_(0.4); back_ = until(pg, lambda: seen_() == "visible,hidden")
    pg.keyboard.press("Escape"); pg.wait_for_selector(".moon-story", state="detached")
    check("物語の間は後ろの画面を描かず、通り過ぎた場面も描かない。戻る・閉じると元どおりで、開いたボタンへ戻る", mid and past and back_ and pg.evaluate("getComputedStyle(document.querySelector('.event-sheet')).visibility") == "visible" and "fm-book-btn" in pg.evaluate("document.activeElement.className"), (mid, past, back_))
    ctx.close()
    # 読めなかった絵は、読み直して出す（12/25、iPhone の録画：表紙の満月だけが、その回ずっと出なかった）。1 回目は画面に組み込む前の失敗、2 回目は組み込んだあとの失敗。
    ctx, pg, asked = page(b, "2027-01-22T11:00:00Z", "navy")
    lost = []
    ctx.route("**/event/story/wolf/moon.webp*", lambda r: (lost.append(1), r.abort() if len(lost) <= 2 else r.fallback())[1])
    pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
    pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
    back = until(pg, lambda: len(lost) > 2 and pg.locator(".moon-story [data-broken]").count() == 0, 8.0)
    check("一度読めなかった物語の絵は、読み直して出す", back, (len(lost), pg.locator(".moon-story [data-broken]").count()))
    ctx.close()
    # 読んでいる途中で 5:00 を過ぎても、物語と説明は閉じない。閉じたあと、次の満月の予告で勝手に開かない。Esc は手前の 1 つだけを閉じる。
    later = """(ms) => { const D = Date; globalThis.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + ms])) } static now() { return D.now() + ms } };
      document.dispatchEvent(new Event('visibilitychange')) }"""
    ctx, pg, asked = page(b, "2026-12-23T19:00:00Z", "navy")
    pg.locator(".brand-tap").click(); pg.wait_for_selector(".event-sheet")
    pg.locator(".event-sheet .fm-book-btn").click(); pg.wait_for_selector(".moon-story.ready", timeout=10000)
    left = lambda: (pg.locator(".moon-story").count(), pg.locator(".event-sheet").count(), pg.locator(".brand-tap").count())
    pg.evaluate(later, 2 * 3_600_000); until(pg, lambda: left()[2] == 0)
    pg.wait_for_timeout(600); over = left()  # 閉じないことを確かめるので、わざと固定の待ち（閉じる動きより長く）
    # Tab は物語の中を順に回る（前は後ろの説明も Tab を受けて、いつも最初のボタンへ戻っていた）。
    seen = []
    for _ in range(3): pg.keyboard.press("Tab"); seen.append(pg.evaluate("[!!document.activeElement.closest('.moon-story'), document.activeElement.textContent + document.activeElement.ariaLabel].join()"))
    pg.keyboard.press("Escape"); pg.wait_for_selector(".moon-story", state="detached"); pg.wait_for_timeout(600); esc1 = left()
    pg.keyboard.press("Escape"); pg.wait_for_selector(".event-sheet", state="detached")
    pg.evaluate(later, 28 * 86_400_000); until(pg, lambda: left()[2] == 1); pg.wait_for_timeout(600); next_moon = left()
    check("5:00 の切り替え：読んでいる途中の物語と説明は閉じない（帯はしまわれる）", over == (1, 1, 0), over)
    check("物語で Tab を押すと、物語の中を順に回る", len(set(seen)) == 3 and all(s.startswith("true") for s in seen), seen)
    check("物語で Esc を押すと物語だけ閉じて説明に戻り、もう一度で説明が閉じる", esc1 == (0, 1, 0), esc1)
    check("次の満月の予告になっても、押していないのに説明が開かない", next_moon == (0, 0, 1) and "ウルフムーン" in pg.locator(".brand-tap").get_attribute("aria-label"), next_moon)
    ctx.close()
    # 確認ページ（管理者だけ、docs/event-banner.md 5章）：全部の種類の帯（見出しと同じ物）と台帳の状態、これからの1年。
    # 「この日として見出しを表示」で、ふだんの日（11/10）の見出しが 2026/11/24 のビーバームーンの帯になり、元に戻すと戻る。
    ADMIN["on"] = True
    ctx, pg, asked = page(b, "2026-11-10T03:00:00Z", "navy")
    open_settings(pg); pg.wait_for_selector(".msheet.settings")
    pg.locator(".msheet.settings .btn", has_text="管理者ページ").click(); pg.wait_for_selector(".admin-page-sheet")
    pg.locator(".admin-page-sheet .seg button", has_text="確認用").click()
    pg.locator(".admin-page-sheet .btn", has_text="帯の一覧と、この日として表示").click(); pg.wait_for_selector(".ev-preview")
    pg.wait_for_function("document.querySelectorAll('.ev-year li').length > 0", timeout=10000)
    side = pg.evaluate("__sideways()"); check("見出しの確かめのシートが横へ動かない", not side, side)
    kinds = pg.locator(".ev-kinds li").count(); arts = pg.locator(".ev-kinds .brand-art").count(); hands = pg.locator(".ev-kinds .brand-event").count(); words = pg.locator(".ev-kinds .brand-art-word").count()
    year = pg.locator(".ev-year").inner_text(); meta = pg.locator(".ev-kinds").inner_text()
    if SHOTS: pg.locator(".ev-kinds").screenshot(path=f"{SHOTS}-preview-{W}.png")
    check("確認ページ：20種類すべて絵の帯（コーンムーン・ウルフムーン・スノームーンと食6種類は文字なしの絵にアプリの文字を重ねる）、これからの1年に 11/24 ビーバームーン、次の日付つき", kinds == 20 and arts == 20 and hands == 0 and words == 9 and "2026/11/24" in year and "ビーバームーン" in year and "次は 2027/7/19" in meta, (kinds, arts, hands, words, year[:80]))
    pg.locator(".ev-kinds li", has_text="ウルフムーン").locator(".brand-art").click(); pg.wait_for_selector(".event-sheet")
    t = pg.locator(".event-sheet").inner_text() if pg.locator(".event-sheet").count() else ""
    pg.locator(".event-sheet .icon-btn.close").click(); pg.wait_for_selector(".event-sheet", state="detached")
    check("確認ページ：帯を押すと、その日（次の日付）の説明", "1/22 の空" in t and "ウルフムーン" in t, t[:40])
    pg.locator(".ev-year .btn", has_text="2026/11/24").click(); pg.wait_for_selector(".ev-year button[aria-pressed=true]")
    pg.locator(".ev-preview .icon-btn.close").click(); pg.wait_for_selector(".ev-preview", state="detached")
    pg.locator(".admin-page-sheet .icon-btn.close").click(); pg.wait_for_selector(".admin-page-sheet", state="detached")
    pg.locator(".msheet.settings .icon-btn.close").click(); pg.wait_for_selector(".msheet.settings", state="detached")
    on = pg.evaluate(HEAD)
    open_settings(pg); pg.wait_for_selector(".msheet.settings")
    pg.locator(".msheet.settings .btn", has_text="管理者ページ").click(); pg.wait_for_selector(".admin-page-sheet")
    pg.locator(".admin-page-sheet .seg button", has_text="確認用").click()
    pg.locator(".admin-page-sheet .btn", has_text="帯の一覧と、この日として表示").click(); pg.wait_for_selector(".ev-preview")
    pg.locator(".ev-day .btn", has_text="元に戻す").click(); pg.wait_for_function("document.querySelector('.ev-preview [role=status]')?.textContent.includes('今日のまま')")
    pg.locator(".ev-preview .icon-btn.close").click(); pg.wait_for_selector(".ev-preview", state="detached")
    pg.locator(".admin-page-sheet .icon-btn.close").click(); pg.wait_for_selector(".admin-page-sheet", state="detached")
    pg.locator(".msheet.settings .icon-btn.close").click(); pg.wait_for_selector(".msheet.settings", state="detached")
    off = pg.evaluate(HEAD)
    check("この日として見出しを表示：11/10 の見出しが 11/24 の帯になり、元に戻すとアイコンと文字", on["art"] is not None and on["icon"] == 0 and off["art"] is None and off["icon"] == 1 and off["hand"] == 0, (on, off))
    ctx.close()
    b.close()
srv.shutdown()
print("ALL OK" if ok else "SOME NG")
sys.exit(0 if ok else 1)
