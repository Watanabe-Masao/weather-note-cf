# 暦の本の手順 KY（e2e.py から呼ぶ。12/22 iPhone の録画で見えた崩れの見張り）
import json, os


def koyomi_book(pg, calm, settle, check, W):
    # 暦の本（12/22 iPhone の録画）：上の糸はボタンの中の図なので、.btn svg の 14px に潰されない。
    # 七十二候の糸はいまの候まで送って開くので、シートの上の「‹ 戻る先」と × が画面の外へ流れない。
    shots = os.environ.get("WN_KY_SHOTS")
    squashed = []
    def snap(name):
        if shots: pg.screenshot(path=os.path.join(shots, f"{W}-{name}.png"))
        # ボタンの中の図（しるしより大きい viewBox）が、しるしの 14px に潰されていないか（12/22 上の糸が字だけになった件の周り）
        squashed.extend(pg.evaluate("""(at) => [...document.querySelectorAll('.btn svg')].filter((s) => { const v = s.viewBox && s.viewBox.baseVal; return v && v.width > 40 && s.getBoundingClientRect().width < v.width / 2; })
          .map((s) => at + ':' + (s.closest('.btn').className || '').replace(/\\s+/g, '.'))""", name))
    def bar_w():
        return pg.evaluate("() => { const s = document.querySelector('.koyomi-head .koyomi-bar > svg'); return s ? Math.round(s.getBoundingClientRect().width) : 0; }")
    def on_top(sel):
        # 画面の中にあり、ほかの物に隠れていない（真ん中の点で一番上にある）
        return pg.evaluate("""(sel) => { const e = document.querySelector(sel); if (!e) return false; const r = e.getBoundingClientRect();
          if (r.top < 0 || r.bottom > innerHeight || r.height === 0) return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return !!t && (t === e || e.contains(t)); }""", sel)
    snap("home")
    pg.locator(".koyomi-line").first.click(); calm()
    settle(lambda: pg.locator(".koyomi-kou-row").count() > 0, 10)
    snap("ring")
    # 1/2：候の行の上に、いまの節気の行。横へはみ出さず、候の行と重ならない
    sk = pg.evaluate("""() => { const a = document.querySelector('.koyomi-sekki-row'), b = document.querySelector('.koyomi-kou-row'); if (!a || !b) return null;
      const r = a.getBoundingClientRect(), k = b.getBoundingClientRect(); const t = a.querySelector('.koyomi-sekki-row-text').getBoundingClientRect();
      return { gap: Math.round(k.top - r.bottom), over: a.scrollWidth - a.clientWidth, inside: t.right <= r.right && t.bottom <= r.bottom, w: Math.round(r.width) }; }""")
    check("KY15 節気の行は候の行の上で、重ならず、はみ出さない", sk is not None and sk["gap"] >= 4 and sk["over"] <= 1 and sk["inside"], json.dumps(sk))
    # 12/22 暦のページ UI の見直しで見つかった、指定の負け（.btn.quiet の緑・.msheet h3 の灰と小ささ）
    st = pg.evaluate("""() => { const c = (s, k) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[k] : null; };
      const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink-primary').trim();
      const probe = document.createElement('i'); probe.style.color = ink; document.body.append(probe); const inkRgb = getComputedStyle(probe).color; probe.remove();
      return { ask: c('.koyomi-ask-q', 'color'), sec: c('.koyomi-sec', 'color'), secSize: c('.koyomi-sec', 'fontSize'), ink: inkRgb }; }""")
    check("KY5 今日の問いの字は生成り（押せる札の緑にならない）", st["ask"] == st["ink"], json.dumps(st))
    # 段の頭は「問い（小さく）→ 答え（大きく）」（12/22 見直し 9）
    ans = pg.evaluate("() => { const e = document.querySelector('.koyomi-answer'); return e ? getComputedStyle(e).fontSize : null; }")
    check("KY6 段の問いは小さく 13px、答えはそれより大きい", st["secSize"] == "13px" and ans is not None and float(ans[:-2]) > 13, json.dumps([st, ans]))
    # 押す所は丸いボタン 1 つ。押すと答えと「今日へ戻す」、輪に今日の白い輪（見直し 1・2・5）
    check("KY12 今日の問いの下に押せる丸いボタン", on_top(".koyomi-ask-go"), "")
    pg.locator(".koyomi-ask-go").first.click(); calm()
    if shots: pg.screenshot(path=os.path.join(shots, f"{W}-ask-open.png"))
    moved = pg.locator(".koyomi-ring[data-moving]").count()
    check("KY13 押すと答えと「今日へ戻す」。太陽が動いたときは輪に今日の印", pg.locator(".koyomi-ask-back").count() == 1 and pg.locator(".koyomi-ring-today").count() == moved, str(moved))
    pg.locator(".koyomi-ask-back").first.click(); calm()
    # もっと知る：暦と気象の季節の帯を斜めの帯でつなぐ（12/22 渡辺さん決定「試し C」、表と凡例は無い）
    pg.locator(".koyomi-sheet details > summary, details > summary").first.click(); calm()
    band = pg.locator(".koyomi-band").first
    band.scroll_into_view_if_needed(); calm()
    if shots: band.screenshot(path=os.path.join(shots, f"{W}-band.png"))
    b = pg.evaluate("() => { const f = document.querySelector('.koyomi-band'); return f ? { edges: f.querySelectorAll('.koyomi-band-edge').length, joins: f.querySelectorAll('.koyomi-band-join').length, table: f.querySelectorAll('table').length, w: Math.round(f.querySelector('svg').getBoundingClientRect().width) } : null; }")
    check("KY10 もっと知るの季節の図：2 本の帯を斜めの帯でつなぎ、境目の線は 4 本、表は無い、横いっぱい", b is not None and b["edges"] == 4 and b["joins"] == 5 and b["table"] == 0 and b["w"] >= 300, json.dumps(b))
    # 帯をなぞると、帯の下の日が替わる（12/22 渡辺さん「A」、365 日のますは無い）
    before = pg.locator(".koyomi-band-day-head span").first.inner_text()
    r = pg.locator(".koyomi-band svg").first.bounding_box()
    pg.mouse.move(r["x"] + r["width"] * 0.2, r["y"] + r["height"] * 0.5); pg.mouse.down()
    pg.mouse.move(r["x"] + r["width"] * 0.3, r["y"] + r["height"] * 0.5, steps=4); pg.mouse.up(); calm()
    after = pg.locator(".koyomi-band-day-head span").first.inner_text()
    if shots: band.screenshot(path=os.path.join(shots, f"{W}-band-pick.png"))
    check("KY14 帯をなぞると帯の下の日が替わる。ますは無い", before != after and pg.locator(".koyomi-grid").count() == 0, json.dumps([before, after]))
    pg.locator(".koyomi-sheet details > summary, details > summary").first.click(); calm()
    pg.locator(".koyomi-kou-row").first.click(); calm()
    settle(lambda: pg.locator(".koyomi-story").count() > 0, 10)
    snap("page")
    fs = pg.evaluate("() => [document.querySelector('.koyomi-origin p'), document.querySelector('.koyomi-story-part p')].map((e) => e && getComputedStyle(e).fontSize)")
    check("KY7 暦の小さな話は本文と同じ字の大きさ（docs/koyomi.md 3g）", fs[0] is not None and fs[0] == fs[1], json.dumps(fs))
    # 栞（12/22 渡辺さん決定）：線から、その候の暦の季節の色の紐が下がる
    o = pg.locator(".koyomi-origin").first
    o.scroll_into_view_if_needed(); calm()
    if shots: pg.screenshot(path=os.path.join(shots, f"{W}-origin.png"))
    r = pg.evaluate("() => { const e = document.querySelector('.koyomi-origin-ribbon'); if (!e) return null; const b = e.getBoundingClientRect(); return { bg: getComputedStyle(e).backgroundColor, w: Math.round(b.width), h: Math.round(b.height) }; }")
    check("KY11 暦の小さな話に栞（季節の色の紐、細く縦長）", r is not None and not r["bg"].startswith("rgba(0, 0, 0, 0)") and 4 <= r["w"] <= 12 and r["h"] >= 24, json.dumps(r))
    pg.evaluate("() => document.querySelector('.koyomi-story-sheet').scrollTo({ top: 0 })"); calm()
    w = bar_w()
    check("KY1 候のページの上の糸は横いっぱいに描く（ボタンの中の図の 14px に潰されない）", w >= 200, str(w))
    pg.locator(".koyomi-head .koyomi-bar").click(); calm()
    settle(lambda: pg.locator(".koyomi-index").count() > 0, 10); calm()
    snap("index")
    g = pg.evaluate("""() => { const a = document.querySelector('.koyomi-index'); const cs = getComputedStyle(a);
      const top = document.querySelector('.koyomi-index-body').getBoundingClientRect().top;
      const rows = [...document.querySelectorAll('.koyomi-index-kou[data-sel]')].map((e) => { const r = e.getBoundingClientRect(); return r.top - top + r.height / 2; });
      const head = getComputedStyle(document.querySelector('.koyomi-story-sheet .msheet-head'));
      return { s0: parseFloat(cs.getPropertyValue('--koyomi-s0')), s1: parseFloat(cs.getPropertyValue('--koyomi-s1')), first: rows[0], last: rows[rows.length - 1], img: head.backgroundImage, bg: head.backgroundColor }; }""")
    near = lambda a, b: a is not None and b is not None and abs(a - b) <= 2
    check("KY8 選んだ糸の金の線は、最初の候の行から最後の候の行まで（節気の段の中の位置で測らない）", near(g["s0"], g["first"]) and near(g["s1"], g["last"]), json.dumps(g))
    check("KY9 上の帯の地は透かさない（糸の頭との間から流れた行がのぞかない）", g["img"] == "none" and not g["bg"].startswith("rgba(0, 0, 0, 0)"), json.dumps(g))
    top = pg.evaluate("() => document.querySelector('.koyomi-story-sheet').scrollTop")
    check("KY2 七十二候の糸はいまの候まで送って開き、「‹ 戻る先」と × が見えて押せる", top > 0 and on_top(".koyomi-back") and on_top(".koyomi-story-sheet .msheet-head [aria-label=\"閉じる\"]"), str(top))
    pg.locator(".koyomi-back").click(); calm()
    settle(lambda: pg.locator(".koyomi-story").count() > 0, 10)
    pg.locator(".koyomi-story-up").click(); calm()
    settle(lambda: pg.locator(".koyomi-door").count() > 0, 10)
    snap("door")
    w = bar_w()
    check("KY3 節気の扉の上の糸も横いっぱいに描く", w >= 200, str(w))
    check("KY4 最初の画面・暦の輪・候のページ・七十二候の糸・節気の扉で、ボタンの中の図が 14px のしるしに潰されていない", not squashed, ",".join(squashed[:4]))
    pg.keyboard.press("Escape"); calm()
    pg.keyboard.press("Escape"); calm()
