# 字の折れの見張り（12/25 渡辺さん「仕組みで解決できませんか？」）：文節の切れ目の印（src/ui/phrase）の無い所で行が折れていないか。
# 画面が落ち着くたび（calm）に全部の文を見る。今日のページは、幅を 300〜430 まで少しずつ変えて見る：折れる所は字の幅と画面の幅で変わり、
# iPhone の字の幅はここの字と違うので、1 つの幅だけでは当たらない（「ま／だ下がりそう」は 390 では出ず、402〜420 で出た）。
import os

JS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "breaks.js")
# 画面の文を照らす手順は、幅の無い印を抜いた文で比べる（印は折る所のためだけの物）。
PLAIN = """(() => { for (const [proto, key] of [[Node.prototype, 'textContent'], [HTMLElement.prototype, 'innerText']]) {
  const d = Object.getOwnPropertyDescriptor(proto, key);
  Object.defineProperty(proto, key, { ...d, get() { const t = d.get.call(this); return typeof t === 'string' ? t.replaceAll('\\u200b', '') : t; } }); } })()"""
# 欄が 1 つの語より狭く、語の中で折るしかない所。列の幅は見本で決めてから直す。直したら外す。
NARROW = (
    ".ro-label",       # 読み取りの表の左の見出し
    ".ro-words",       # 読み取りの表の天気の言葉（「一時曇り」が欄より 2px 広い）
    "時｜間から",      # 空気の目安の時間数（欄 40px に「720時間から」）
)


def plain_text(ctx):
    """この ctx のページと Playwright の読み取りを、印を抜いた文にする。折れを読む道具も入れる。"""
    from playwright.sync_api import Locator
    ctx.add_init_script(PLAIN); ctx.add_init_script(path=JS)
    if getattr(Locator, "_plain", False): return
    Locator._plain = True
    strip = lambda t: t.replace("\u200b", "") if isinstance(t, str) else [strip(x) for x in t] if isinstance(t, list) else t
    for name in ("inner_text", "text_content", "all_inner_texts", "all_text_contents"):
        raw = getattr(Locator, name)
        setattr(Locator, name, lambda self, *a, _raw=raw, **k: strip(_raw(self, *a, **k)))


class Breaks:
    def __init__(self): self.found, self.cut = {}, {}

    def take(self, page, step=""):
        r = page.evaluate("window.__breaks ? __breaks() : { found: [], cut: [] }")
        for k, w in r["found"]:
            if not any(n in k for n in NARROW): self.found.setdefault(k, f"{step} 幅{w}")
        for k, w in r["cut"]: self.cut.setdefault(k, f"{step} 幅{w}")

    def sweep(self, page, step, width, height=844):
        for w in range(300, 431, 6):
            page.set_viewport_size({"width": w, "height": height}); page.wait_for_timeout(120); self.take(page, f"{step} 画面{w}")
        page.set_viewport_size({"width": width, "height": height}); page.wait_for_timeout(200)

    def report(self, check):
        for d in (self.found, self.cut):
            for k, v in d.items(): print(f"    {k}（{v}）")
        check(f"BR1 文節の切れ目でない所で折れた文が無い（{len(self.found)}）", not self.found)
        check(f"BR2 行数の上限で終わりの切れた文が無い（{len(self.cut)}）", not self.cut)
