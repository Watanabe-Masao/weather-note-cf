"""高知県の気象（月報、棚 kochi-geppo）の PDF から、毎日の「気象概況」を CSV にする。

    python3 geppo.py <月報の PDF を置いたフォルダ> <出す CSV>

pdftotext（poppler）が要る。日の数が合わない月は止まる。
"""
import calendar
import csv
import re
import subprocess
import sys
from pathlib import Path

START = re.compile(r"^\s*(\d{1,2})日\s*(.*)$")


def first_cell(line: str) -> str:
    """概況の欄だけ（右の「高知の昼・夜の天気」は、2つ以上の空きで離れている）。"""
    return re.split(r"\s{2,}", line.strip())[0]


def tidy(words: str) -> str:
    """表の見出しの時刻と、概況の「。」のあとに付いた天気の欄を外す。"""
    return words.replace("06時から18時", "").split("。")[0].replace(" ", "") + "。"


def month_rows(pdf: Path, year: int, month: int) -> list[tuple[str, str]]:
    text = subprocess.run(["pdftotext", "-layout", str(pdf), "-"], capture_output=True, check=True).stdout.decode()
    lines = text.splitlines()
    # 表の見出しのあとから。1日から順に続く並びだけを読む（ほかの表の「○日」を拾わない）
    heads = [i for i, line in enumerate(lines) if re.search(r"日付\s+気象概況", line)]
    if not heads:
        raise SystemExit(f"{pdf.name}：気象概況の表が無い")
    days: dict[int, str] = {}
    above = ""
    want = 1
    last = calendar.monthrange(year, month)[1]
    for line in lines[heads[0] + 1 :]:
        m = START.match(line)
        if m and int(m[1]) == want:
            rest = m[2]
            words = first_cell(rest) if rest.strip() else ""
            # 2行に折れた概況は、日の行の上と下に分かれる
            if above and not words.endswith("。"):
                words = above + ("" if re.match(r"^[晴曇雨大雪霧薄快]", words) and "影響" not in words else words)
            elif above:
                words = above + words
            days[want] = words
            above = ""
            want += 1
            if want > last:
                tail = lines[lines.index(line) + 1 : lines.index(line) + 3]
                if not days[last].endswith("。"):
                    days[last] += next((first_cell(t) for t in tail if t.strip()), "")
                break
        elif line.strip():
            cell = first_cell(line)
            if want > 1 and not days[want - 1].endswith("。"):
                days[want - 1] += cell
            else:
                above += cell
    if len(days) != last:
        raise SystemExit(f"{pdf.name}：{len(days)}日しか読めない（{last}日のはず）")
    return [(f"{year}-{month:02d}-{d:02d}", tidy(w)) for d, w in days.items()]


def main(folder: str, out: str) -> None:
    rows = []
    for pdf in sorted(Path(folder).rglob("*.pdf")):
        y, m = map(int, pdf.stem.split("-"))
        rows += month_rows(pdf, y, m)
    with open(out, "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["date", "overview"])
        w.writerows(rows)
    print(len(rows), "日")


if __name__ == "__main__":
    main(*sys.argv[1:3])
