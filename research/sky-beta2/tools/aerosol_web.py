"""webgl/aerosol.ts を Chromium（SwiftShader）で動かし、Hillaire（15 波長）のエアロゾルの感度を JSON に。
python3 -I research/sky-beta2/tools/aerosol_web.py <data のあるフォルダ> <aerosol.js> <out.json>"""
import functools, http.server, json, os, shutil, sys, threading
from playwright.sync_api import sync_playwright

root, js, outp = sys.argv[1:4]
if os.path.abspath(js) != os.path.abspath(os.path.join(root, "aerosol.js")): shutil.copy(js, os.path.join(root, "aerosol.js"))
open(os.path.join(root, "_aer.html"), "w").write('<!doctype html><meta charset="utf-8"><body>…<script src="aerosol.js"></script>')
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=root))
srv.RequestHandlerClass.log_message = lambda *a: None
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"])
    pg = b.new_page()
    pg.goto(f"http://127.0.0.1:{srv.server_port}/_aer.html" + (sys.argv[4] if len(sys.argv) > 4 else ""))
    pg.wait_for_function("window.__aer", timeout=600000)
    json.dump(pg.evaluate("window.__aer"), open(outp, "w"), ensure_ascii=False, indent=1)
    b.close()
srv.shutdown()
print(open(outp).read()[:300])
