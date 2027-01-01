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
    # 項目の面は、切り替えの無い 1 枚（1/2 渡辺さん「この流れで仕上げる」）：読み取り → 選んだ日の欄 → 一日の棒と時刻の濃淡 → 前後の日の札。
    cat = pg.locator(".ib-cat[data-items~='temp']")
    if cat.count(): cat.first.click(); calm()
    look = lambda item: (pg.locator(f".ib-cat[data-items~='{item}']").first.click(), calm())
    opener = pg.locator("[aria-label='グラフを開く']")
    if opener.count(): opener.click(); calm()
    said = pg.locator(".line-places").inner_text()
    check("LU8 読み取りは、過去10年と並べた中の位置・平均・範囲", "過去10年の同じ日付" in said and ("番目" in said or "いちばん" in said or "順位は" in said) and "範囲" in said, said)
    heat, day = pg.locator(".line-heat [data-fig='heat']"), pg.locator(".lf-day")
    check("LU16 時刻ごとの濃淡の図：24 の時刻と、対象日の列の枠、上に一日の値の棒。面の切り替えは無い", heat.count() == 1 and heat.locator("[data-row]").count() == 24 and heat.locator("[data-mark]").count() == 1 and heat.locator("[data-level]").count() > 24 and pg.locator(".line-heat [data-fig='heat-bars'] [data-bar]").count() > 1 and pg.get_by_text("期間を重ねる", exact=True).count() == 0, str(heat.locator("[data-level]").count()))
    where = lambda: (day.locator(".lf-head b").inner_text(), pg.locator(".side-compare .date-button").inner_text(), pg.locator(".period-stack .ps-title b").all_inner_texts())
    tops = "() => ['.line-heat [data-fig=heat]', '.period-stack'].map(q => Math.round(document.querySelector(q).getBoundingClientRect().top + document.querySelector('.sheet').scrollTop))"
    first, top = where(), pg.evaluate(tops)
    check("LU17 選んだ日は、表の真ん中の日（去年）。札は、その日と対象日が上に 2 枚", "2025/11/10" in first[0] and "’25/11/10" in first[1] and [t[:4] for t in first[2]][:2] == ["2025", "2026"], str(first))
    col = lambda n: pg.evaluate("""(n) => { const r = document.querySelector('.line-heat [data-row="11"]').querySelectorAll('[data-cell]')[n].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }""", n)
    n = heat.locator("[data-row='11'] [data-cell]").count()
    heat.scroll_into_view_if_needed(); calm(); top = pg.evaluate(tops)
    pg.mouse.click(*col(n - 3)); calm(); got = where()
    check("LU9 ますを押すと、選んだ日の欄・表の真ん中・下の札が、全部その日に替わる（おととしの 12 時）", "2024/11/10" in got[0] and "’24/11/10" in got[1] and "12時" in day.inner_text() and "との差" in day.inner_text() and [t[:4] for t in got[2]][:2] == ["2024", "2026"] and "11/10’24" in pg.evaluate(low), str(got) + day.inner_text())
    check("LU21 押しても図と札の場所がずれない", pg.evaluate(tops) == top, (top, pg.evaluate(tops)))
    day.locator("[aria-label='1つ次の列']").click(); calm()
    check("LU22 ‹ › でも隣の列へ移る", "2025/11/10" in where()[0], str(where()))
    if os.environ.get("WN_SHOT"): pg.screenshot(path=f"{os.environ['WN_SHOT']}-lineup-temp.png", full_page=False)
    # 日が多いとき、横になぞると図だけが動き、表の真ん中の日は動かない。
    pg.locator("select[aria-label='並べる数']").select_option("0"); calm()
    mid = txt(".side-compare .date-button")
    moved = pg.evaluate("""() => { const b = document.querySelector('.lh-scroll'), c = b.querySelector('[data-cell]'), r = b.getBoundingClientRect(), t = (x) => new Touch({ identifier: 1, target: c, clientX: x, clientY: r.top + 40 });
      const fire = (k, x) => { const e = new TouchEvent(k, { bubbles: true, cancelable: true, touches: k === 'touchend' ? [] : [t(x)], changedTouches: [t(x)] }); c.dispatchEvent(e); return e.defaultPrevented; };
      fire('touchstart', r.left + 80); const p = [100, 140, 200].map((x) => fire('touchmove', r.left + x)); fire('touchend', r.left + 200);
      return { room: b.scrollWidth - b.clientWidth, stopped: p.some(Boolean), touch: getComputedStyle(b.querySelector('svg')).touchAction }; }""")
    calm()
    check("LU18 全部の年を並べても横へ送れて、なぞっても表の日は動かない", moved["room"] > 0 and not moved["stopped"] and moved["touch"] == "auto" and txt(".side-compare .date-button") == mid, str(moved))
    check("LU19 送る図でも、開いたとき対象日の列が見える", pg.evaluate("""() => { const b = document.querySelector('.lh-scroll').getBoundingClientRect(), m = document.querySelector('.lh-scroll [data-mark]').getBoundingClientRect(); return m.left >= b.left - 1 && m.right <= b.right + 2; }"""))
    check("LU20 送る図でも、時刻の字（と「一日」）が左に見えている", pg.evaluate("""() => { const h = document.querySelector('.lh-hours'), b = document.querySelector('.lh-scroll').getBoundingClientRect(), r = h && h.getBoundingClientRect(); return !!h && Math.abs(r.left - b.left) < 2 && h.children.length === document.querySelectorAll('.lh-scroll [data-row]').length + 1; }"""))
    pg.locator("select[aria-label='並べる数']").select_option("10"); calm()
    day.get_by_text("時間帯").click(); calm()
    check("LU23 欄の「時間帯」で、その日の時間帯へ", "時間帯" in txt(".sheet-head"), txt(".sheet-head"))
    pg.locator("[aria-label='日別に戻る']").click(); calm()
    # 空気の図も、表と同じ並び：列の下は毎年、対象日の値は横に通す線。
    look("visibility")
    ys = pg.locator(".ac-chart .chart-line-day").all_text_contents()
    check("LU7 空気：図の列も毎年の並びで、対象日の値は横に通り、別の年の日を線でつながない", "11/10’25" in ys and "11/10’23" in ys and pg.locator(".ac-chart .chart-target-lines line").count() >= 1 and pg.locator(".ac-chart path[fill='none'][d*='L']").count() == 0, str(ys))
    if os.environ.get("WN_SHOT"): pg.screenshot(path=f"{os.environ['WN_SHOT']}-lineup-visibility.png", full_page=False)
    # まとめ：期間の札が縦に重なり、横へ送ると同じ日どうしがそろったまま動く。
    pg.locator(".ib-sum").click(); calm()
    col = """() => [...document.querySelectorAll('.ps-date.ps-at')].map(e => [e.textContent, Math.round(e.getBoundingClientRect().left)])"""
    a = pg.evaluate(col); pg.evaluate("document.querySelector('.ps-scroll').scrollLeft += 90"); b = pg.evaluate(col)
    titles = pg.locator(".ps-title b").all_inner_texts()
    check("LU10 まとめ：今年・去年・おととしの札が重なり、横へ一緒に動く", len(a) == 3 and len({x for _, x in a}) == 1 and len({x for _, x in b}) == 1 and a[0][1] != b[0][1] and [t[:4] for t in titles] == ["2026", "2025", "2024"], (str(a), str(b), str(titles)))
    check("LU11 まとめも横にはみ出さない", pg.evaluate("document.documentElement.scrollWidth - innerWidth") == 0)
    if os.environ.get("WN_SHOT"): pg.screenshot(path=f"{os.environ['WN_SHOT']}-lineup-period.png", full_page=False)
    pg.get_by_text("全体の中の位置", exact=True).click(); calm()
    rows = pg.locator(".lp-row[data-go]")
    check("LU12 位置の面は7行で、行を押すとその項目の並びへ", rows.count() == 7, str(rows.count()))
    if os.environ.get("WN_SHOT"): pg.screenshot(path=f"{os.environ['WN_SHOT']}-lineup-place.png", full_page=False)
    rows.first.click(); calm()
    check("LU13 項目の並びに戻る", "気温の並び" in txt(".sheet-head"), txt(".sheet-head"))
    # どの項目にも前後の日の札が出る。空気だけは「期間を重ねる」の面にある。
    bars = lambda: (pg.locator(".ps-card").count(), pg.locator(".ps-bar i").count(), pg.evaluate("document.documentElement.scrollWidth - innerWidth"))
    got = {"temp": bars()}
    for item in ("radiation", "wind", "pressure", "visibility"):
        look(item)
        sub = pg.locator(f".item-bar [data-item='{item}']")
        if sub.count(): sub.first.click(); calm()
        if item == "visibility": pg.get_by_text("期間を重ねる", exact=True).click(); calm()
        got[item] = bars()
        if os.environ.get("WN_SHOT"): pg.screenshot(path=f"{os.environ['WN_SHOT']}-lineup-period-{item}.png", full_page=False)
    check("LU14 項目は 2 枚、空気は 3 枚の札が棒つきで出て、横にはみ出さない", all(c == (3 if k == "visibility" else 2) and n > 0 and w == 0 for k, (c, n, w) in got.items()), str(got))
    pg.get_by_text("全体の中の位置", exact=True).click(); calm()
    air = pg.locator(".line-places .lp-name").all_inner_texts()
    check("LU15 空気にも位置の読み取り（PM2.5・黄砂・視程）", len(air) == 3 and "PM2.5" in air[0] and "黄砂" in air[1] and "視程" in air[2], str(air))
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
