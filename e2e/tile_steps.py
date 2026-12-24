# 札の数と単位が札からはみ出さない（手順 CS の CS2、12/24）。気圧の「1014.5〜1020.5hPa」が、日ごとの概要では隣の札に届き、
# 比べるのまとめでは札の端で切れていた。e2e.py の行数の上限で分けた。
OUT = """() => { const r = document.createRange(); const right = (e) => { r.selectNodeContents(e); return r.getBoundingClientRect().right; };
  return [...document.querySelectorAll('.dg-tiles .dg-tile')].flatMap((t) => [...t.querySelectorAll('.fact-v, .dg-v')]
    .filter((v) => right(v) > t.getBoundingClientRect().right - 1).map((v) => v.textContent)); }"""
RANGE = "[...document.querySelectorAll('.dg-tiles .dg-tile')].some((t) => /〜.*hPa/.test(t.textContent))"


def tiles_out(page, url):
    """呼ぶ側が前の日（気圧の幅が出る日）を選んだあとで（選んだ日はタブが覚えている）、比べるのまとめと日ごとの概要の、札からはみ出した数を返す（どちらも空ならよい）。"""
    out = {}
    for view in ("比べる", "日ごと"):
        page.goto(url)
        page.locator(".app-head .seg button", has_text=view).click()
        if view == "比べる":
            page.locator(".item-bar .ib-sum").click()
            page.locator("aside.sheet .cs-face [role='tab']", has_text="概要").click()  # 前に選んだ面（表）を覚えている
        page.wait_for_function(RANGE, timeout=15000)
        page.wait_for_timeout(300)
        out[view] = page.evaluate(OUT)
    return out
