# LU. 並べる（1/1 渡辺さん）：4 つのタブの順、下の表が毎年の並び、上のドラムと一緒に下の列の中身も滑る、比べるの選びは変わらない。
import os


def lineup_steps(pg, calm, check, txt):
    tabs = pg.locator(".app-head .seg button")
    check("LU1 タブは 今日・単日・比べる・並べる の順", [x.strip() for x in tabs.all_inner_texts()] == ["今日", "単日", "比べる", "並べる"], str(tabs.all_inner_texts()))
    before = txt(".side-compare .date-button")
    tabs.nth(3).click(); calm(); pg.locator(".compare-how select").select_option("sameDate"); calm()
    # 見えている下の列の日付（左から）。滑っている途中は、窓のまん中にいちばん近い日。
    low = """() => [...document.querySelectorAll('.lineup .strip-col')].map(c => { const r = c.getBoundingClientRect(), m = r.left + r.width / 2;
      const d = [...c.querySelectorAll('.cell-date')].map(e => { const q = e.getBoundingClientRect(); return [Math.abs(q.left + q.width / 2 - m), e.textContent.replace(/[^0-9/’]/g, '')]; }).sort((a, b) => a[0] - b[0])[0];
      return [m, d && d[1]]; }).filter(x => x[0] > 70 && x[0] < innerWidth).map(x => x[1])"""
    rows = pg.evaluate(low)
    check("LU2 下の表は、同じ日付の毎年の並び", "11/10’25" in rows and "11/10’24" in rows and "11/10’23" in rows, str(rows))
    check("LU3 横にはみ出さない", pg.evaluate("document.documentElement.scrollWidth - innerWidth") == 0)
    # 項目の図も、表と同じ並び（1/1）：列の下は毎年、対象日の値は横に通す線。空気も同じ。
    for item, sel in (("temp", ".chart svg"), ("visibility", ".ac-chart")):
        cat = pg.locator(f".ib-cat[data-items~='{item}']")
        if cat.count(): cat.first.click(); calm()
        opener = pg.locator("[aria-label='グラフを開く']")
        if opener.count(): opener.click(); calm()
        ys = pg.locator(f"{sel} .chart-line-day").all_text_contents()
        check(f"LU7 {item}：図の列も毎年の並びで、対象日の値は横に通り、別の年の日を線でつながない", "11/10’25" in ys and "11/10’23" in ys and pg.locator(f"{sel} .chart-target-lines line").count() >= 1 and pg.locator(f"{sel} path[fill='none'][d*='L']").count() == 0, str(ys))
        if os.environ.get("WN_SHOT"): pg.screenshot(path=f"{os.environ['WN_SHOT']}-lineup-{item}.png", full_page=False)
    pg.locator(".ib-cat[data-items~='temp']").first.click(); calm()
    shut = pg.locator("[aria-label='グラフを小さくする']")
    if shut.count(): shut.click(); calm()
    move = """async (n) => { const s = document.querySelector('.side-target .strip'); s.dispatchEvent(new TouchEvent('touchstart', { bubbles: true })); s.style.scrollSnapType = 'none';
      s.scrollLeft += n * s.clientWidth / Math.round(s.clientWidth / document.querySelector('.side-target .strip-col').clientWidth);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }"""
    pg.evaluate(move, -2); mid = pg.evaluate(low)
    check("LU4 上を 2 日前へ滑らせている間、下も年はそのまま 2 日前になる", "11/8’25" in mid and "11/8’24" in mid and "11/8’23" in mid, str(mid))
    pg.evaluate("() => { const s = document.querySelector('.side-target .strip'); s.style.scrollSnapType = ''; s.dispatchEvent(new TouchEvent('touchend', { bubbles: true })); }"); calm()
    end = pg.evaluate(low)
    check("LU5 止まると、上も下も 2 日前に決まる", "11/8" in txt(".side-target .date-button") and "11/8’25" in end and "11/8’24" in end, (txt(".side-target .date-button"), str(end)))
    pg.click(".today-chip"); calm(); tabs.nth(2).click(); calm()
    check("LU6 比べるに戻ると、前の比べ方のまま", txt(".side-compare .date-button") == before, (before, txt(".side-compare .date-button")))
