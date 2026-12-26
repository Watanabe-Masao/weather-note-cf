# 作りものの天気の API（made_up.py）を、手元だけの小さなサーバーとして出す。画面を写す道具（scripts/shot.mjs）が立てて、終わると止める。
# 使い方：WN_TODAY=2026-12-09 python3 e2e/made_up_server.py （空いている番号で立ち、1 行目にその番号を書く）
import http.server, json, sys, threading
from urllib.parse import parse_qs, urlparse
from made_up import LATEST, api, rain_tile, with_quality

LATEST["on"] = True  # 今日のページの「いま」の 1 行も出す


class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        u = urlparse(self.path)
        kind, status = "application/json", 200
        if u.path.startswith("/api/rain-tile/"):
            body = rain_tile(u.path)
            if body is None: kind, status, body = "text/plain", 404, b"none"
            else: kind = "image/png"
        else:
            body = json.dumps(with_quality(api(u.path, {k: v[0] for k, v in parse_qs(u.query).items()}))).encode()
        self.send_response(status)
        self.send_header("content-type", kind)
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
print(srv.server_address[1], flush=True)
sys.stdin.read()  # 親が終わって入力が閉じたら、一緒に終わる
