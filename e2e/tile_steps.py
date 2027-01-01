# 札の数と単位が札からはみ出さない（手順 CS の CS2、12/24）。気圧の「1014.5〜1020.5hPa」が、日ごとの概要では隣の札に届き、
# 比べるのまとめでは札の端で切れていた。e2e.py の行数の上限で分けた。
OUT = """() => { const r = document.createRange(); const right = (e) => { r.selectNodeContents(e); return r.getBoundingClientRect().right; };
  return [...document.querySelectorAll('.dg-tiles .dg-tile')].flatMap((t) => [...t.querySelectorAll('.fact-v, .dg-v')]
    .filter((v) => right(v) > t.getBoundingClientRect().right - 1).map((v) => v.textContent)); }"""
RANGE = "[...document.querySelectorAll('.dg-tiles .dg-tile')].some((t) => /〜.*hPa/.test(t.textContent))"

# カレンダーの「対象」「比較」の札が、マスの字（日付・曜日・気温・C）と絵・記事の点に重なっていないか（手順 Q の Q4b、2026-12-28。日付の上半分が隠れていた）。
# 字の高さは、行の箱でなく数字の高さ（字の大きさの 7 割）で見る。札が無ければ、それも知らせる。
TAG_HITS = """() => { const tag = document.querySelector('.calendar-grid .cal-other')?.getBoundingClientRect(); if (!tag) return ['札が無い'];
  const range = document.createRange();
  const boxOf = (e) => { if (e.matches('.cal-icon, .cal-article')) return e.getBoundingClientRect();
    range.selectNodeContents(e); const b = range.getBoundingClientRect(), mid = (b.top + b.bottom) / 2, half = parseFloat(getComputedStyle(e).fontSize) * 0.35;
    return { left: b.left, right: b.right, top: mid - half, bottom: mid + half }; };
  return [...document.querySelectorAll('.calendar-grid :is(.cal-n, .cal-wd, .cal-max, .cal-c, .cal-icon, .cal-article)')]
    .filter((e) => { const b = boxOf(e); return b.right > b.left && b.left < tag.right && b.right > tag.left && b.top < tag.bottom && b.bottom > tag.top; })
    .map((e) => `${e.className}「${e.textContent}」`); }"""


def tiles_out(page, url):
    """呼ぶ側が前の日（気圧の幅が出る日）を選んだあとで（選んだ日はタブが覚えている）、比べるのまとめと日ごとの概要の、札からはみ出した数を返す（どちらも空ならよい）。"""
    out = {}
    for view in ("比べる", "単日"):
        page.goto(url)
        page.locator(".app-head .seg button", has_text=view).click()
        if view == "比べる":
            page.locator(".item-bar .ib-sum").click()
            page.locator("aside.sheet .cs-face [role='tab']", has_text="概要").click()  # 前に選んだ面（表）を覚えている
        page.wait_for_function(RANGE, timeout=15000)
        page.wait_for_timeout(300)
        out[view] = page.evaluate(OUT)
    return out


# 「体感が変わったわけ」の表（手順 FO の TA8、2026-12-29 渡辺さんの画面録画：押した行の 1 つ上が選ばれ、押すたびに表が上下に動いた）。
ROW = """(id) => { const e = document.querySelector(`.fwhy-table [data-band=${id}]`), r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, r.y + scrollY]; }"""
ON = "document.querySelector('.fwhy-part[aria-pressed=true]').closest('[data-band]').dataset.band"


def feel_rows(page):
    """どちらの比べ方でも、行の左（時間帯の名前）と中ほど（数）の、上寄り・下寄りを指で押す。選ばれなかった行と、表の始まりの高さの種類を返す（空と 1 種類ならよい）。"""
    wrong, tops = [], set()
    tabs = page.locator(".fwhy-reason [role='tab']")
    for tab in range(tabs.count()):
        tabs.nth(tab).click()
        for band in page.evaluate("[...document.querySelectorAll('.fwhy-table [data-band]:has(button)')].map((e) => e.dataset.band)"):
            page.locator(f".fwhy-table [data-band={band}]").scroll_into_view_if_needed()
            for fx, fy in ((0.1, 0.2), (0.6, 0.8)):
                page.evaluate("(id) => [...document.querySelectorAll('.fwhy-table [data-band] button')].find((b) => b.closest('[data-band]').dataset.band !== id).click()", band)
                x, y, w, h, _ = page.evaluate(ROW, band)
                page.mouse.click(x + w * fx, y + h * fy)
                if page.evaluate(ON) != band: wrong.append(f"{band}@{fx}/{fy} → {page.evaluate(ON)}")
                tops.add(round(page.evaluate(ROW, "predawn")[4]))
    return wrong, sorted(tops)


def open_settings(pg):
    """設定を開く。サインインしていれば、見出しの「…」（記録と設定、1/1）の中から。"""
    menu = pg.locator(".head-menu .icon-btn")
    if menu.count(): menu.click()
    pg.click(".app-head button[aria-label='設定']")
