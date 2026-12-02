"""ブラウザ（Chromium・WebKit）での WPE の演算の一致（外部レビュー第5回 R5-06、Phase 2・V15-2-04）。

test/wpe/parity-browser.test.ts が書き出した parity.js（parityCases() を1つにまとめた物）を空の頁で走らせ、
window.__parity を、Node の答え（node.json）と名前ごとに JSON の文字まで比べる。1つでも違えば失敗。
使い方：python3 e2e/parity.py <書き出した先> [chromium webkit]
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path(sys.argv[1])
engines = sys.argv[2:] or ["chromium", "webkit"]
js = (out / "parity.js").read_text(encoding="utf-8")
node = json.loads((out / "node.json").read_text(encoding="utf-8"))

failed = False
with sync_playwright() as p:
    for name in engines:
        browser = getattr(p, name).launch()
        page = browser.new_page()
        page.set_content("<!doctype html><meta charset=utf-8><title>parity</title>")
        page.add_script_tag(content=js)
        got = page.evaluate("() => window.__parity")
        version = browser.version
        browser.close()
        if not isinstance(got, dict) or "error" in got:
            print(f"✗ {name} {version}：走らせられなかった：{got.get('error') if isinstance(got, dict) else got}")
            failed = True
            continue
        keys = sorted(set(node) | set(got))
        diff = [k for k in keys if node.get(k) != got.get(k)]
        size = sum(len(v) for v in node.values())
        if diff:
            failed = True
            print(f"✗ {name} {version}：{len(diff)} / {len(keys)} が Node と違う")
            for k in diff[:10]:
                a, b = node.get(k) or "", got.get(k) or ""
                i = next((j for j in range(min(len(a), len(b))) if a[j] != b[j]), min(len(a), len(b)))
                print(f"  - {k}：{i} 文字目から Node「{a[max(0, i - 40):i + 40]}」／{name}「{b[max(0, i - 40):i + 40]}」")
        else:
            print(f"✓ {name} {version}：{len(keys)} の答え（約 {size // 1000}KB）が Node と文字まで同じ")

sys.exit(1 if failed else 0)
