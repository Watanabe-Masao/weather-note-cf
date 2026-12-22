# 暦の本の手順 KY（e2e.py から呼ぶ。12/22 iPhone の録画で見えた崩れの見張り）
import os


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
    pg.locator(".koyomi-kou-row").first.click(); calm()
    settle(lambda: pg.locator(".koyomi-story").count() > 0, 10)
    snap("page")
    w = bar_w()
    check("KY1 候のページの上の糸は横いっぱいに描く（ボタンの中の図の 14px に潰されない）", w >= 200, str(w))
    pg.locator(".koyomi-head .koyomi-bar").click(); calm()
    settle(lambda: pg.locator(".koyomi-index").count() > 0, 10); calm()
    snap("index")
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
