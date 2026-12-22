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
    # 12/22 暦のページ UI の見直しで見つかった、指定の負け（.btn.quiet の緑・.msheet h3 の灰と小ささ）
    st = pg.evaluate("""() => { const c = (s, k) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[k] : null; };
      const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink-primary').trim();
      const probe = document.createElement('i'); probe.style.color = ink; document.body.append(probe); const inkRgb = getComputedStyle(probe).color; probe.remove();
      return { ask: c('.koyomi-ask-q', 'color'), sec: c('.koyomi-sec', 'color'), secSize: c('.koyomi-sec', 'fontSize'), ink: inkRgb }; }""")
    check("KY5 今日の問いの字は生成り（押せる札の緑にならない）", st["ask"] == st["ink"], json.dumps(st))
    check("KY6 暦の段の見出しは 15px・生成り（シートの小見出しの灰に負けない）", st["sec"] == st["ink"] and st["secSize"] == "15px", json.dumps(st))
    pg.locator(".koyomi-kou-row").first.click(); calm()
    settle(lambda: pg.locator(".koyomi-story").count() > 0, 10)
    snap("page")
    fs = pg.evaluate("() => [document.querySelector('.koyomi-origin p'), document.querySelector('.koyomi-story-part p')].map((e) => e && getComputedStyle(e).fontSize)")
    check("KY7 暦の小さな話は本文と同じ字の大きさ（docs/koyomi.md 3g）", fs[0] is not None and fs[0] == fs[1], json.dumps(fs))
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
