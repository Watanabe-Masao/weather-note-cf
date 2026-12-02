#!/usr/bin/env bash
# wpe-22 続き：データ品質情報（wbgt_WI）の判定条件を読む。説明書の 1-2-5 の図を文字に起こす（OCR）のと、CSV の形式のページの「判定条件」のリンク先を読む。
# 出典：環境省熱中症予防情報サイト。値は扱わない。
set -u
OUT=research/black-globe-estimate/out; mkdir -p "$OUT"
UA="weather-note-cf research (wpe-22)"
curl -sS -A "$UA" -o "$OUT/man.pdf" https://www.wbgt.env.go.jp/man15NH/wbgt_data_api_service_manual.pdf; sleep 2
n=$(pdfinfo "$OUT/man.pdf" | awk '/^Pages/{print $2}')
for p in $(seq 1 "$n"); do if pdftotext -f "$p" -l "$p" "$OUT/man.pdf" - | grep -q "1-2-5．データ品質情報の定義"; then P=$p; fi; done
echo "## 説明書の 1-2-5 は ${P:-?} ページ"
for p in ${P} $((P+1)); do
  pdftoppm -f "$p" -l "$p" -r 250 -png "$OUT/man.pdf" "$OUT/p$p"
  for f in "$OUT"/p$p*.png; do echo "### OCR $(basename "$f")"; tesseract "$f" - -l jpn+eng --psm 6 2>/dev/null; done
done
echo "## CSV の形式のページの、品質の判定のリンク"
curl -sS -A "$UA" https://www.wbgt.env.go.jp/wbgt_data_download_csv_format.php | grep -o 'href="[^"]*"' | sort -u | grep -iv "css\|js\|png\|#" | head -80; sleep 2
for u in $(curl -sS -A "$UA" https://www.wbgt.env.go.jp/wbgt_data_download_csv_format.php | grep -o 'href="[^"]*\(quality\|hinshitsu\|judge\|flag\|condition\)[^"]*"' | sed 's/href="//;s/"$//' | sort -u); do
  sleep 2; echo "### $u"; case "$u" in http*) url=$u;; /*) url="https://www.wbgt.env.go.jp$u";; *) url="https://www.wbgt.env.go.jp/$u";; esac
  curl -sS -A "$UA" "$url" | sed 's/<[^>]*>/ /g' | grep -v '^\s*$' | grep -E "品質|黒球|気温|湿度|日射|欠測|推定|[0-4]" | head -60
done
