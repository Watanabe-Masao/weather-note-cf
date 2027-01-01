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
        if item == "temp":
            heat = pg.locator(".line-heat [data-fig='heat']")
            check("LU16 初めは時刻ごとの濃淡の図：24 の時刻と、対象日の列の枠。ますを押すと値の吹き出し", heat.count() == 1 and heat.locator("[data-row]").count() == 24 and heat.locator("[data-mark]").count() == 1 and heat.locator("[data-level]").count() > 24, str(heat.locator("[data-level]").count()))
            heat.locator("[data-row='11'] [data-level]").last.click(); calm()
            note = pg.locator(".float-note").inner_text() if pg.locator(".float-note").count() else ""
            check("LU17 吹き出しは、日付・時刻と値", "12時" in note and "℃" in note, note)
            pg.keyboard.press("Escape"); calm()
            # 日が多いとき、横になぞると図だけが動き、表の真ん中の日は動かない（棒の図の横の動きの外にある）。
            pg.locator("select[aria-label='並べる数']").select_option("0"); calm()
            mid = txt(".side-compare .date-button")
            moved = pg.evaluate("""() => { const b = document.querySelector('.lh-scroll'), c = b.querySelector('[data-cell]'), r = b.getBoundingClientRect(), t = (x) => new Touch({ identifier: 1, target: c, clientX: x, clientY: r.top + 40 });
              const fire = (k, x) => { const e = new TouchEvent(k, { bubbles: true, cancelable: true, touches: k === 'touchend' ? [] : [t(x)], changedTouches: [t(x)] }); c.dispatchEvent(e); return e.defaultPrevented; };
              fire('touchstart', r.left + 80); const p = [100, 140, 200].map((x) => fire('touchmove', r.left + x)); fire('touchend', r.left + 200);
              return { room: b.scrollWidth - b.clientWidth, stopped: p.some(Boolean), touch: getComputedStyle(b.querySelector('svg')).touchAction }; }""")
            calm()
            check("LU18 全部の年を並べても横へ送れて、なぞっても表の日は動かない", moved["room"] > 0 and not moved["stopped"] and moved["touch"] == "auto" and txt(".side-compare .date-button") == mid, str(moved))
            check("LU19 送る図でも、開いたとき対象日の列が見える", pg.evaluate("""() => { const b = document.querySelector('.lh-scroll').getBoundingClientRect(), m = document.querySelector('.lh-scroll [data-mark]').getBoundingClientRect(); return m.left >= b.left - 1 && m.right <= b.right + 2; }"""))
            check("LU20 送る図でも、時刻の字が左に見えている", pg.evaluate("""() => { const h = document.querySelector('.lh-hours'), b = document.querySelector('.lh-scroll').getBoundingClientRect(), r = h && h.getBoundingClientRect(); return !!h && Math.abs(r.left - b.left) < 2 && h.children.length === document.querySelectorAll('.lh-scroll [data-row]').length; }"""))
            pg.locator("select[aria-label='並べる数']").select_option("10"); calm()
            pg.get_by_text("一日の値", exact=True).click(); calm()
        ys = pg.locator(f"{sel} .chart-line-day").all_text_contents()
        check(f"LU7 {item}：図の列も毎年の並びで、対象日の値は横に通り、別の年の日を線でつながない", "11/10’25" in ys and "11/10’23" in ys and pg.locator(f"{sel} .chart-target-lines line").count() >= 1 and pg.locator(f"{sel} path[fill='none'][d*='L']").count() == 0, str(ys))
        if os.environ.get("WN_SHOT"): pg.screenshot(path=f"{os.environ['WN_SHOT']}-lineup-{item}.png", full_page=False)
    pg.locator(".ib-cat[data-items~='temp']").first.click(); calm()
    # 読み取りは、並べた日の全体の中の位置。列を押すとその日との差、ボタンで戻る。
    said = pg.locator(".line-places").inner_text()
    check("LU8 読み取りは、過去10年と並べた中の位置・平均・範囲", "過去10年の同じ日付" in said and ("番目" in said or "いちばん" in said or "順位は" in said) and "範囲" in said, said)
    pg.locator(".chart [role=button][aria-label='11月10日との差を見る']").nth(-3).click(); calm()
    back = pg.get_by_text("‹ 全体の中の位置")
    check("LU9 列を押すと差の欄に替わり、時間帯へのボタンも出る", back.count() == 1 and pg.locator(".lp-back").get_by_text("時間帯").count() == 1)
    if back.count(): back.click(); calm()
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
    # 項目の「期間を重ねる」：どの項目にもあり、棒が出て、面の選びは項目を移っても残る。空気には位置の読み取りもある。
    pg.get_by_text("期間を重ねる", exact=True).click(); calm()
    bars = lambda: (pg.locator(".ps-card").count(), pg.locator(".ps-bar i").count(), pg.evaluate("document.documentElement.scrollWidth - innerWidth"))
    got = {"temp": bars()}
    for item in ("radiation", "wind", "pressure", "visibility"):
        pg.locator(f".ib-cat[data-items~='{item}']").first.click(); calm()
        sub = pg.locator(f".item-bar [data-item='{item}']")
        if sub.count(): sub.first.click(); calm()
        got[item] = bars()
        if os.environ.get("WN_SHOT"): pg.screenshot(path=f"{os.environ['WN_SHOT']}-lineup-period-{item}.png", full_page=False)
    check("LU14 項目の期間の札が3つずつ、棒つきで、横にはみ出さない", all(c == 3 and n > 0 and w == 0 for c, n, w in got.values()), str(got))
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
