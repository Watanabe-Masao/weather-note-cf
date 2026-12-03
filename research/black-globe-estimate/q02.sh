#!/usr/bin/env bash
# wpe-22 続き：データ品質情報（wbgt_WI）の判定条件の図（説明書 9 ページの下半分）を、ログに画像（base64）で出して読む。出典：環境省熱中症予防情報サイト。
set -u
OUT=research/black-globe-estimate/out; mkdir -p "$OUT"
curl -sS -A "weather-note-cf research (wpe-22)" -o "$OUT/man.pdf" https://www.wbgt.env.go.jp/man15NH/wbgt_data_api_service_manual.pdf
pdftoppm -f 9 -l 9 -r 110 -png "$OUT/man.pdf" "$OUT/p9"
f=$(ls "$OUT"/p9*.png | head -1)
python3 - "$f" <<'PY'
import sys, subprocess
from PIL import Image
im = Image.open(sys.argv[1]); w, h = im.size
im.crop((0, int(h * 0.42), w, int(h * 0.95))).convert("L").save("/tmp/crop.png", optimize=True)
PY
echo "IMG-BEGIN"; base64 -w 0 /tmp/crop.png; echo; echo "IMG-END"
