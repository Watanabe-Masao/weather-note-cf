"""札の高さの上限の検査（決まりは docs/design-system.md、上限は e2e/tall.js）。
  使い方：npm run card-height（ビルドした物が要る：npx vite build）
部品の試験が描いた札の HTML（e2e/card-height.config.ts が書き出す）を、ビルドした見た目で幅 390 に並べ、1 枚ずつ測る。"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); DIST = os.path.join(HERE, "..", "dist", "client")
LEAST = 100  # 描いた形の数（2026-12-29 は 1,000 を超える）。これより少なければ、材料が書き出せていない


class App(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith("/api/"): return self.send_error(503)
        if "." not in self.path.split("?")[0].rsplit("/", 1)[-1]: self.path = "/index.html"
        super().do_GET()

    def log_message(self, *a): pass


# 今日のページの、全幅の札の幅（画面の幅から、左右の余白 24px ずつを引いた物）。
STAGE = """() => { document.body.innerHTML = '<div style="width:342px"><div id="stage" class="nw-tiles"></div></div>'; return document.fonts.ready.then(() => 0); }"""
MEASURE = """(cards) => { const s = document.getElementById("stage"), top = {}; for (const h of cards) { s.innerHTML = h; for (const c of __cards(s)) { const k = c.limit === __CARD_LIMIT.height ? c.name : `${c.name}（シートの中、上限 ${c.limit}px）`; if (!(top[k]?.[0] >= c.height)) top[k] = [c.height, c.limit]; } } return top; }"""


def main(folder):
    cards = sorted({json.loads(line) for f in os.listdir(folder) for line in open(os.path.join(folder, f), encoding="utf-8")})
    if len(cards) < LEAST: sys.exit(f"札の材料が {len(cards)} 個しかありません（{LEAST} 個より少ない）")
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(App, directory=DIST)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("WN_CHROME") or None); pg = b.new_page(viewport={"width": 390, "height": 844}, locale="ja-JP", timezone_id="Asia/Tokyo")
        pg.add_init_script(path=os.path.join(HERE, "tall.js"))
        # 色と大きさの変数はアプリが入れるので、一度開いてから中身を入れ替える。あとから読む部品の見た目も、全部入れておく。
        pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/"); pg.wait_for_selector(".app-head", timeout=15000)
        for f in sorted(os.listdir(os.path.join(DIST, "assets"))):
            if f.endswith(".css"): pg.add_style_tag(url=f"/assets/{f}")
        limit = pg.evaluate("__CARD_LIMIT"); assert limit["width"] == 390
        pg.evaluate(STAGE)
        # 見張りが働くことを先に確かめる：上限ちょうどは通り、1px 高い札は見つかる。
        for where, extra, want in (("", 0, 0), ("", 1, 1), ("cs-ov-wrap", 0, 0), ("cs-ov-wrap", 1, 1)):
            most = limit["sheet" if where else "height"]
            found = pg.evaluate("([h, where]) => { const s = document.getElementById('stage'); s.innerHTML = `<div class='${where}'><div class='dg-tile' style='box-sizing:border-box;height:${h}px'></div></div>`; return __tall(s).length; }", [most + extra, where])
            if found != want: sys.exit(f"測り方が働いていません（{most + extra}px の札：{found}）")
        top = {}
        for i in range(0, len(cards), 200):
            for k, h in pg.evaluate(MEASURE, cards[i:i + 200]).items(): top[k] = max(h, top.get(k, [0, 0]))
        b.close()
    order = sorted(top.items(), key=lambda x: -x[1][0])
    if not any(l == limit["sheet"] for _, (_, l) in order): sys.exit("シートの中の札が 1 枚も測れていません")
    print(f"札の高さ（幅 390、上限 {limit['height']}px）：{len(cards)} 個の形、{len(order)} 種類。高い順に")
    for k, (h, _) in order[:8]: print(f"  {h}px  {k}")
    over = [f"{k}：{h}px" for k, (h, l) in order if h > l]
    if over: sys.exit("NG 上限を超える札があります（1 画面に収まるように詰めるか、説明を畳む。docs/design-system.md）：" + "、".join(over))
    print("OK")


if __name__ == "__main__": main(sys.argv[1])
