# 記録のシートの任意の質問の手順 R4b〜R4d（e2e.py の手順 R から呼ぶ。12/25、行数の上限で分けた）


def optional_questions(pg, calm, check, txt):
    # 必ず答える4つが上、任意の3つは「答えられたら（任意）」の中に、その下（#569、11/30）。
    order = pg.evaluate("""(() => { const f = document.querySelector('.report-mode:not([hidden]) .report-form'); const labels = [...f.querySelectorAll(':scope > .set-row > .set-label')].map(e => e.textContent.trim()); const opt = f.querySelector('.report-optional'); return { labels, opt: !!opt, optAfterSky: !!opt && labels.includes('今の天気') && (opt.compareDocumentPosition([...f.querySelectorAll(':scope > .set-row')].pop()) & Node.DOCUMENT_POSITION_PRECEDING) > 0 }; })()""")
    check("R4b 必ず答える4つが上、任意の3つはその下にまとめる", order["labels"][:4] == ["感じ方", "いる場所", "風", "今の天気"] and order["optAfterSky"], str(order))
    # 室内か外か（任意、12/25）：選べて、もう一度押すと答えない状態に戻る。必ず答えるものの数には入らない。
    out = pg.locator(".report-optional [aria-label='室内か外か'] button")
    left = txt(".report-save")
    check("R4c 任意の先頭に「室内ですか、外ですか」", out.all_inner_texts() == ["室内", "外に出てすぐ", "しばらく外"] and txt(".report-optional .set-label") == "室内ですか、外ですか", str(out.all_inner_texts()))
    out.nth(1).click(); calm()
    on = out.nth(1).get_attribute("aria-selected")
    out.nth(1).click(); calm()
    off = out.nth(1).get_attribute("aria-selected")
    check("R4d もう一度押すと選んでいない状態に戻り、残りの数は変わらない", on == "true" and off == "false" and txt(".report-save") == left, f"{on} / {off}")
