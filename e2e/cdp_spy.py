"""止まったページの中で、どの関数が回っているかを書き出す（#634）。

e2e.py の見張り（_watchdog）は、Playwright の呼び出しが返らないと鳴る。そのとき Playwright は使えない
（同じ接続で待っている）ので、ブラウザのもう1つの入口（--remote-debugging-port）に、標準ライブラリだけの
WebSocket でつなぎ、Debugger.pause でスクリプトを止めて、呼び出しの積み重ね（関数名・場所・その前後のコード）を書く。

- つなぐのは、アプリのページが開いたあと（attach）。Debugger.enable は、ページが答えるうちに済ませておく
  （止まってからでは答えない）。Debugger.pause は、スクリプトが回り続けていても割り込んで止められる。
- 止まらないとき（15秒で paused が来ない）は、スクリプトの外（描画・レイアウトなど）で止まっている。
- ふだんの動きは変えない（止めるのは、見張りが鳴ったときだけ）。
"""
import base64, json, os, socket, struct, threading, urllib.request


class _WS:
    """The smallest WebSocket client for the DevTools protocol (text frames, client masking)."""

    def __init__(self, url):
        host_port, path = url[len("ws://"):].split("/", 1)
        host, port = host_port.split(":")
        self.s = socket.create_connection((host, int(port)), timeout=10)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {host_port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                        f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        head = b""
        while b"\r\n\r\n" not in head:
            c = self.s.recv(1)
            if not c: raise ConnectionError("closed during handshake")
            head += c
        if b" 101 " not in head.split(b"\r\n", 1)[0]: raise ConnectionError(head[:80])
        self.s.settimeout(None)
        self.lock = threading.Lock()

    def _read(self, n):
        b = b""
        while len(b) < n:
            c = self.s.recv(n - len(b))
            if not c: raise ConnectionError("closed")
            b += c
        return b

    def send(self, text):
        data = text.encode()
        n = len(data)
        head = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n) if n < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", n))
        mask = os.urandom(4)
        with self.lock:
            self.s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        msg = b""
        while True:
            b0, b1 = self._read(2)
            n = b1 & 0x7F
            if n == 126: n = struct.unpack(">H", self._read(2))[0]
            elif n == 127: n = struct.unpack(">Q", self._read(8))[0]
            data = self._read(n)
            op = b0 & 0x0F
            if op == 8: raise ConnectionError("closed")
            if op == 9:  # ping
                continue
            msg += data
            if b0 & 0x80: return msg.decode("utf-8", "replace")


class Spy:
    def __init__(self, port, say=print):
        self.port, self.say = port, say
        self.ws = None
        self.scripts = {}
        self.waiting = {}
        self.paused = None
        self.paused_ev = threading.Event()
        self.nid = 0
        self.err = ""

    def attach(self, url_prefix):
        """Connect to the page whose address starts with url_prefix and switch the debugger on (while the page still answers)."""
        try:
            ts = json.load(urllib.request.urlopen(f"http://127.0.0.1:{self.port}/json", timeout=5))
            t = next(t for t in ts if t.get("type") == "page" and t.get("url", "").startswith(url_prefix))
            self.ws = _WS(t["webSocketDebuggerUrl"])
            threading.Thread(target=self._reader, daemon=True).start()
            if self._call("Debugger.enable", timeout=20) is None: raise TimeoutError("Debugger.enable")
        except Exception as e:
            self.err = f"{type(e).__name__}: {e}"
            self.ws = None

    def _reader(self):
        try:
            while True:
                d = json.loads(self.ws.recv())
                if "id" in d and d["id"] in self.waiting:
                    ev, box = self.waiting.pop(d["id"]); box.append(d); ev.set()
                elif d.get("method") == "Debugger.scriptParsed":
                    p = d["params"]; self.scripts[p["scriptId"]] = p.get("url") or "(eval)"
                elif d.get("method") == "Debugger.paused":
                    self.paused = d["params"]; self.paused_ev.set()
        except Exception as e:
            self.err = f"reader: {e}"

    def _call(self, method, params=None, timeout=10):
        self.nid += 1
        ev, box = threading.Event(), []
        self.waiting[self.nid] = (ev, box)
        self.ws.send(json.dumps({"id": self.nid, "method": method, "params": params or {}}))
        return box[0] if ev.wait(timeout) else None

    def dump(self):
        """Pause the page's script, write where it is (a few frames, with the code around each), then let it go on."""
        if not self.ws:
            self.say(f"[cdp] つながっていない（{self.err or '不明'}）"); return
        # 止める前に、短い問い合わせが返るかを見る（2027-01-01）：手すきのページも、走るスクリプトが無いので下の Debugger.pause では
        # 止まらず、糸の記録（thread_state.py）も「待ち」になる。この 2 行が無いと、固まったページと見分けられない。
        alive = self._call("Runtime.evaluate", {"expression": "1"}, timeout=5) is not None
        self.say(f"[cdp] ページへの短い問い合わせ：{'返った（ページの本線は動いている）' if alive else '5秒で返らない（ページの本線がふさがっている）'}")
        self.say(f"[cdp] ブラウザ本体への問い合わせ：{'返った' if self._call('Browser.getVersion', timeout=5) is not None else '5秒で返らない'}")
        self.paused_ev.clear()
        self.ws.send(json.dumps({"id": 0, "method": "Debugger.pause", "params": {}}))
        if not self.paused_ev.wait(15):
            self.say("[cdp] 15秒たっても止まらない：" + ("走っているスクリプトが無い（ページは手すき）" if alive else "スクリプトの外（描画・レイアウトなど）で止まっている")); return
        frames = self.paused["callFrames"]
        self.say(f"[cdp] 止めた（{self.paused.get('reason')}）。呼び出しの積み重ね {len(frames)} 段：")
        sources = {}
        for i, c in enumerate(frames[:25]):
            loc = c["location"]; sid = loc["scriptId"]; line = loc["lineNumber"]; col = loc.get("columnNumber", 0)
            url = self.scripts.get(sid, sid)
            snippet = ""
            if i < 8:
                if sid not in sources:
                    r = self._call("Debugger.getScriptSource", {"scriptId": sid})
                    sources[sid] = (r or {}).get("result", {}).get("scriptSource", "").split("\n")
                src = sources[sid]
                if line < len(src):
                    s = src[line]; snippet = s[max(0, col - 90): col + 90].replace("\n", " ")
            self.say(f"[cdp]  {i:2d} {c.get('functionName') or '(無名)'}  {url.rsplit('/', 1)[-1]}:{line + 1}:{col + 1}" + (f"\n[cdp]      …{snippet}…" if snippet else ""))
        self._call("Debugger.resume", timeout=5)
