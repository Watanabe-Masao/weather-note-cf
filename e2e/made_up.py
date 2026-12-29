# 作りものの天気の API の答え（e2e と、画面を写す道具 scripts/shot.mjs の両方がここを使う。12/26 に e2e.py から移した。中身は同じ）。
# 公開のリポジトリなので、本物の値・アプリの場所・人の記録は入れない。
import datetime, json, os, random, re
import math as _math
from typhoon_fixture import TYPHOON_NOW

HERE = os.path.dirname(os.path.abspath(__file__))
TODAY = datetime.date.fromisoformat(os.environ.get("WN_TODAY", "2026-11-10"))  # WN_TODAY：今日を変えて走らせる（手順 DT だけ、12/12 rd-1e）
RC_DAY = TODAY - datetime.timedelta(days=3)  # WPE M3a の見本の日（降水と気温の下がりが重なる。hourly の作りものの値）
# WPE M3a の品質の残り G（12/8）：判定できない状態の専用の日。この日の 20時の気温だけ欠測（hourly の作りもの）。
# ほかの手順の期待値に響かないよう、ほかの見本の日（11/6・11/7・11/8）と分け、日の値（row）は変えない。
RC_UNKNOWN_DAY = TODAY - datetime.timedelta(days=5)
SKY = ["晴", "曇時々晴", "晴後一時曇", "曇一時雨", "雨後曇", "快晴", "曇"]

# 2026-11-08 is a 強風 day (as 2024-04-09 in Kochi: 最大風速 14.4, 最大瞬間 24.8) for the summary (#176).
STORM_DAY = datetime.date(2026, 11, 8)
# 2026-11-06 の日最高気温は気象庁の表で「]」（資料不足、DS-10・12/1 Q10）：値は出すが、気温の立ち位置の順位・統計値には入れない。
INS_DAY = datetime.date(2026, 11, 6)
def row(d, kind="actual"):
    base = row0(d, kind)
    if d == STORM_DAY: base.update(windMax=14.4, gust=24.8)
    if d == INS_DAY and kind == "actual": base["raw"]["max"] = f"{base['max']}]"; base["quality"] = {"max": "insufficient"}
    return base

def row0(d, kind="actual"):
    r = random.Random(d.toordinal())
    mx = round(19 + 6 * r.random() - (d.month in (12, 1, 2)) * 9, 1)
    mn = round(mx - 6 - 4 * r.random(), 1)
    rain = round(max(0, r.random() * 30 - 18), 1)
    return {"date": d.isoformat(), "n": d.day, "type": kind, "provider": "JMA", "max": mx, "min": mn, "rain": rain,
            "humidity": round(55 + 30 * r.random()), "wind": round(1 + 4 * r.random(), 1),
            "dayWeather": SKY[d.toordinal() % len(SKY)], "snow": (2.0 if (d.year, d.day) == (2025, 8) else 0), "pressure": round(1012 + 8 * r.random(), 1), "gust": round(6 + 6 * r.random(), 1), "humidityMin": round(30 + 20 * r.random()), "sun": round(9 * r.random(), 1), "temp": round(mx - 4, 1), "raw": {"max": str(mx)}, "quality": {}, "unpublished": []}

def hourly_day(d):
    # 時間ごとの表の作りものの 1 日（/api/hourly）。今日の 1〜12 時は観測で、/api/current も同じ行を返す。
    math = _math
    base = row(d)
    rows = []
    for n in range(1, 25):
        f = (1 - math.cos((n - 5) / 24 * 2 * math.pi)) / 2 if 5 <= n <= 29 else 0
        t = round(base["min"] + (base["max"] - base["min"]) * (math.sin(math.pi * max(0, min(1, (n - 5) / 14)))), 1)
        # 降水と気温の下がりが重なった時間（WPE M3a、RC）の見本の日：3日前の 20・21時（雨 1.5 mm の時間）だけ気温を 4.5℃ 下げる。
        # 18〜20時に 6.5℃・19〜21時に 4.5℃ の下がりが、雨と重なる（時間で重なる 2 組 → 本文は代表の 1 文）。
        if d == RC_DAY and n in (20, 21): t = round(t - 4.5, 1)
        rows.append({"date": d.isoformat(), "n": n, "type": ("forecast" if (d > TODAY or (d == TODAY and n > 12)) else "actual"), "provider": "JMA", **({} if d == RC_UNKNOWN_DAY and n == 20 else {"temp": t}),
                     "humidity": 80 - (t - base["min"]) * 2, "pressure": round(base["pressure"] + 3 * math.sin(n / 4), 1), "wind": 1.5 + (n % 5) * 0.4,
                     "sun": round(max(0, min(1, 1.1 * math.sin(math.pi * (n - 6) / 12))), 1) if 6 < n < 18 else 0, "rain": 1.5 if n in (20, 21) else 0, "radiation": round(max(0, 2.2 * math.sin(math.pi * (n - 6) / 12)), 2) if 6 < n < 18 else None,
                     # 視程（km、11/25）：ふだん 20、前日の 9〜11時だけ黄砂のように下がる
                     "visibility": ({9: 6.0, 10: 3.5, 11: 4.2}.get(n, 20.0) if d == TODAY - datetime.timedelta(days=1) else 20.0),
                     "raw": {}, "quality": {}, "unpublished": []})
    return rows

ME = {"id": "u1", "loginId": "masao", "name": "渡辺", "role": "admin", "research": {"granted": True, "version": 2, "at": 1762800000000}, "consentVersion": 2, "researchWeather": {"granted": True, "version": 1, "at": 1764300000000}, "weatherConsentVersion": 1, "researchFrost": {"granted": True, "version": 1, "at": 1764600000000}, "frostConsentVersion": 1, "photoCount": 3}
LOGGED_IN = os.environ.get("WN_LOGGED_OUT") != "1"

# 雨の見込み（確認用）: the frames as /api/rain-now builds them (now = 12:00 JST, the fixed clock), and made-up
# tiles (a band of rain moving north-east, drawn in plain Python: no imaging library on CI). One past frame
# (11:30) and one hourly frame (18:30〜19:30) answer 404, to show 「取れなかった」.
def _name(minutes):
    t = datetime.datetime(2026, 11, 10, 3, 0, tzinfo=datetime.timezone.utc) + datetime.timedelta(minutes=minutes)
    return t.strftime("%Y%m%d%H%M%S")
def _frame(m, kind, product, b, member="none"):
    return {"m": m, "kind": kind, "product": product, "basetime": _name(b), "validtime": _name(m), "member": member}
RAIN_NOW = {"v": 1, "station": "47893", "supported": True, "now": _name(0),
    "frames": [_frame(m, "obs", "hrpns", m) for m in range(-180, 1, 5)] + [_frame(m, "nowcast", "hrpns", 0) for m in range(5, 61, 5)]
      + [_frame(m, "hourly", "rasrf", -30) for m in range(90, 871, 60)],
    "hours": [_frame(m, "hourly", "rasrf", m) for m in range(-360, 1, 60)] + [_frame(m, "hourly", "rasrf", -30) for m in range(30, 871, 60)],
    "lists": {"obs": {"ok": True, "count": 37, "latest": _name(0)}, "nowcast": {"ok": True, "count": 12, "latest": _name(0)}, "rasrf": {"ok": True, "count": 14, "latest": _name(-30)}},
    "fetchedAt": "2026-11-10T03:00:30Z", "source": "気象庁ホームページ「雨雲の動き」「今後の雨」"}
RAIN_MISSING = {_name(-30), _name(450)}
RAIN_COLORS = [(242, 242, 255), (160, 210, 255), (33, 140, 255), (0, 65, 255), (250, 245, 0), (255, 153, 0), (255, 40, 0), (180, 0, 104)]
_tile_cache = {}
def rain_tile(path):
    # /api/rain-tile/<product>/<basetime>/<member>/<validtime>/<z>/<x>/<y>.png
    import zlib, struct, math
    parts = path.split("/")
    valid, z, x, y = parts[6], int(parts[7]), int(parts[8]), int(parts[9].split(".")[0])
    if valid in RAIN_MISSING: return None
    key = (valid, z, x, y)
    if key in _tile_cache: return _tile_cache[key]
    t = datetime.datetime.strptime(valid, "%Y%m%d%H%M%S").replace(tzinfo=datetime.timezone.utc)
    h = (t - datetime.datetime(2026, 11, 10, 3, 0, tzinfo=datetime.timezone.utc)).total_seconds() / 3600
    n = 256 * 2 ** z
    rows = []
    for py in range(256):
        row = bytearray([0])
        lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y * 256 + py) / n))))
        for px in range(256):
            lon = (x * 256 + px) / n * 360 - 180
            # a band from the south-west, 1時間に経度 0.35°・緯度 0.22° ほど北東へ (as the sample)
            du, dv = lon - (133.2 + 0.35 * h), lat - (33.3 + 0.22 * h)
            u = du * 0.83 + dv * 0.56; v = -du * 0.56 + dv * 0.83
            val = 30 * math.exp(-(u * u) / (2 * 0.12 ** 2) - (v * v) / (2 * 0.6 ** 2))
            lv = -1 if val < 0.4 else 0 if val < 1 else 1 if val < 5 else 2 if val < 10 else 3 if val < 20 else 4 if val < 30 else 5
            row += bytes((0, 0, 0, 0)) if lv < 0 else bytes((*RAIN_COLORS[lv], 255))
        rows.append(bytes(row))
    raw = zlib.compress(b"".join(rows))
    chunk = lambda k, d: struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d) & 0xffffffff)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 256, 256, 8, 6, 0, 0, 0)) + chunk(b"IDAT", raw) + chunk(b"IEND", b"")
    _tile_cache[key] = png
    return png
TYPHOON_ON = {"on": False}  # the TY step turns the made-up typhoon on, then off again
def api(path, q):
    if path == "/api/typhoon":
        if TYPHOON_ON.get("fail"): return {"ok": False, "fetchedAt": "2026-11-10T03:00:00Z", "typhoons": []}
        if TYPHOON_ON.get("old"): return {"ok": True, "fetchedAt": "2026-11-10T00:00:00Z", "typhoons": []}
        return TYPHOON_NOW if TYPHOON_ON["on"] else {"ok": True, "fetchedAt": "2026-11-10T03:00:00Z", "typhoons": []}
    if path == "/api/auth/me":
        return {"user": ME if LOGGED_IN else None, "setup": False}
    if path == "/api/me/notify":
        return {"settings": {"enabled": True, "times": ["07:30", "12:30", "18:30"], "days": [1, 2, 3, 4, 5]}, "devices": 1}
    if path == "/api/me/photos":
        # 自分の写真（段階 1a）：作り物の 3 枚（天気あり・方角が推定・撮影時刻も方角も不明）
        prow = lambda i, t, d, est, sky, inten, look: {"id": i, "taken_at": t, "time_source": "exif", "dir_true": d, "dir_estimated": est, "sun_alt": None, "sun_az": None, "sun_at": None, "sky": sky, "intensity": inten, "look": look, "note": None}
        return {"photos": [prow("p1", "2026-11-15T16:52:00+09:00", 270, 0, "cloudy", None, "西だけ晴れ"), prow("p2", "2026-11-17T16:40:00+09:00", 225, 1, "rain", "para", None), prow("p3", None, None, 1, None, None, None)]}
    if path == "/api/me/frost":
        # フロントガラスの記録（12/1、inbox-3）：作り物の 2 件（固めた時計は 11/10）
        return {"list": [{"date": "2026-11-09", "state": "frozen", "seen": "h6", "shelter": "open", "station": "74181"}, {"date": "2026-11-07", "state": "dry", "seen": None, "shelter": "open", "station": "74181"}]}
    if path == "/api/me/weather":
        return {"list": [{"id": "feel:r1", "source": "feel", "at": "2026-11-10T02:00:00Z", "sky": "rain", "intensity": "para", "station": "74181"}]}
    if path == "/api/push/key":
        return {"publicKey": "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8"}
    if path == "/api/reports/sync":
        return {"taken": 0, "total": 0, "reports": [], "seq": 0, "more": False}
    if path == "/api/admin/users":
        return {"users": [{"id": "u1", "login_id": "masao", "name": "渡辺", "role": "admin", "created_at": 1762800000000, "last_login": 1762800000000, "disabled_at": None, "reports": 0, "research": None}, {"id": "u2", "login_id": "tanaka", "name": None, "role": "user", "created_at": 1762800000000, "last_login": None, "disabled_at": None, "reports": 3, "research": 1}]}
    if path == "/api/admin/forecast-import":
        return {"first": "2025-01", "last": "2026-11", "next": {"month": "2025-02", "expected": "2025-03-02", "available": False}, "parser": {"telegram": 1, "record": 1}, "months": [{"office": "390000", "month": "2025-01", "commit_sha": "abc", "fetched_at": "2026-11-17T03:00:00Z", "rows": 4791, "issues": 186, "empty_days": [], "overlaps": 0, "differ": 0, "license": "CC BY-SA 4.0"}]}
    if path == "/api/admin/forecast-types/cases":
        # 事例の照らし合わせ（#494、11/29）: made-up — 1日 × 2つ（1日前は記録と同じ、2日前は記録と違う・訂正の発表）。
        cand = lambda i, at, kind, un, order, info="発表": {"issueId": i, "kind": kind, "issuedAt": at, "infoType": info, "revisionOf": None, "source": "jma-xml", "unusable": un, "order": order, "max": 16, "min": 8, "weather": "101", "popDay": 30, "pop6": None}
        c1 = {"target": "2026-11-06", "lead": 1, "explain": {"day": "2026-11-05", "candidates": [cand("d17", "2026-11-05T17:00:00+09:00", "VPFD51", None, 0), cand("d11", "2026-11-05T11:00:00+09:00", "VPFD51", None, 1)], "chosen": {"max": "d17", "min": "d17", "wx": "d17", "pop": "d17"}, "forecast": {"max": 16, "min": 8, "wx": "晴", "pop": 30}},
              "logged": {"max": 16, "min": 8, "wx": "晴", "pop": 30}, "types": [{"id": "A-min-raised-L1", "matched": True, "bigMiss": True}], "observed": {"max": 13, "min": 9, "rainMm": 4.5}}
        c2 = {"target": "2026-11-06", "lead": 2, "explain": {"day": "2026-11-04", "candidates": [cand("w11c", "2026-11-04T11:00:00+09:00", "VPFW50", None, 0, "訂正"), cand("x", "2026-11-04T11:00:00+09:00", "VPFW50", "取り消された", None)], "chosen": {"max": "w11c", "min": "w11c", "pop": "w11c"}, "forecast": {"max": 16, "min": 8, "pop": 30}},
              "logged": {"max": 17, "min": 8, "pop": 30}, "types": [{"id": "B-max-rain-L2-3", "matched": False, "bigMiss": None}], "observed": {"max": 13, "min": 9, "rainMm": 4.5}}
        return {"from": "2026-11-01", "to": "2026-11-07", "cases": [c1, c2]}
    if path == "/api/admin/dry-advisory":
        # 乾燥注意報の仮説の確かめ（2026-12-29）: 1日も溜まっていないときの形。
        return {"from": "2026-12-29", "pass": {"minDays": 20, "minShare": 0.8}, "lines": {"effective": 60, "minimum": 40}, "status": "waiting", "days": 0, "reached": 0, "missed": 0, "expectedOnly": 0, "unknown": 0, "latest": None}
    if path == "/api/admin/forecast-types":
        # 予報が外れやすい型の確かめ（11/24）: made-up — 1回分の記録、型は固定した9つ（答え合わせはまだ）。
        ids = ["A-min-raised-L1", "B-max-rain-L2-3", "B-max-rain-L4-7", "G-rain-summer-cloudy-L2-3", "G-rain-summer-cloudy-L4-7", "E-min-turning-drop-L4-7", "C-max-moved-L2-3", "C-max-moved-L4-6", "W-max-autumn-falling-L1-3"]
        t = lambda i: {"id": i, "stage": "watch" if i.startswith(("W", "E")) or i.endswith("L4-6") else "candidate", "fs05": "A", "item": "min", "leads": [1], "text": "型 " + i, "frozenAt": "2026-11-24",
                       "expected": {"ratio": 2.0, "ci": [1.5, 2.5], "hitRate": 0.2, "baseRate": 0.1}, "judged": 7, "matched": 1, "matchedDays": 1,
                       "inRule": {"n": 0, "miss": 0}, "outRule": {"n": 0, "miss": 0}, "base": {"n": 0, "miss": 0}, "ratio": None, "ci": None, "directionShare": None, "status": "checking"}
        return {"frozenAt": "2026-11-24", "pass": {"minRatio": 1.3, "ciLowAbove": 1, "minDays": 20, "directionShareAbove": 0.5},
                "runs": [{"day": "2026-11-23", "at": "2026-11-23T17:05:00Z", "judged": 56, "checked": 0, "error": None}], "firstJudged": "2026-11-23T17:05:00Z", "types": [t(i) for i in ids]}
    if path == "/api/admin/maintenance":
        st = lambda i, n, r, ok, w, left, needed, why, last=None: {"id": i, "name": n, "reach": r, "lastOk": ok, "waiting": w, "left": left, "available": True, "needed": needed, "why": why, "last": last}
        ser = lambda e, k, p, l, pend=[], lost=[]: {"expected": e, "kept": k, "pendingCount": p, "lostCount": l, "absentCount": 0, "pending": pend, "lost": lost, "absent": [], "watermark": None}
        return {"at": "2026-11-10T03:00:00Z",
            "judged": {"problems": [], "notes": [{"key": "radarStale", "text": "雨雲レーダーの保存が1時間止まっています（手順 R-03・S1）。"}]},
            "refetch": {"perHour": 3, "stages": [
                st("radar", "雨雲レーダー・解析雨量", "雨雲 約3時間・解析雨量 約12時間", "2026-11-10T02:00:00Z", 27, 2, True, ["取り残し 27", "最後に取れてから間が空いている", "まだ取り戻せる欠け 2"], {"at": "2026-11-10T02:50:00Z", "ok": False, "detail": "0枚を保存・残り27枚（一部取れなかった）"}),
                st("forecast", "予報の電文", "7日", "2026-11-10T02:55:00Z", 0, 3, False, []),
                st("warning", "警報・注意報の電文", "7日", "2026-11-10T02:55:00Z", 0, 3, False, []),
                st("typhoon", "台風の電文", "7日", "2026-11-10T02:55:00Z", None, 3, False, [])]},
            "completeness": {"forecast": {"VPFD51": ser(6, 6, 0, 0), "VPFW50": ser(4, 4, 0, 0)}, "radar": {"hrpns": ser(48, 46, 2, 0, ["2026-11-10T11:00:00+09:00", "2026-11-10T11:30:00+09:00"]), "rasrf": ser(48, 48, 0, 0)}, "lostAll": [], "lostLastDay": [], "absentAll": []},
            "errors": [{"at": "2026-11-10T02:50:00Z", "where": "雨雲の保存", "message": "hrpns 20261110023000/8/222/102: HTTP 503"}, {"at": "2026-11-09T14:43:17Z", "where": "アカウント /api/reports/sync", "message": "Error: This promise was created by a request that has since ended, so it can never settle."}],
            "room": {"d1Size": {"bytes": 66480000, "percent": 0.6}, "d1WritesMonth": {"estimate": 635000, "percent": 1.3, "rowsLastDay": 7054}, "r2": {"bytes": 5138000, "percentOfFree": 0}, "cronRunsLastDay": 288, "cronMissing": 0},
            "lastAudit": {"at": "2026-11-10T01:05:00Z", "result": {"tables": [{"name": "forecast_entries", "rows": 182345}, {"name": "reports", "rows": 412}, {"name": "users", "rows": 3}], "links": [{"name": "予報の値で、もとの発表が無い", "n": 0}, {"name": "肌感の記録で、人がいない", "n": 0}]}},
            "weeklyAudit": {"at": "2026-11-09T18:10:00Z", "result": {"latestOk": True, "historyOk": False, "failed": [], "r2": {"checked": 20, "missing": [], "wrongSize": []},
                "holes": [{"source": "radar:hrpns", "lost": 3, "recovered": 1, "absent": 0}],
                "series": [
                    {"id": "amedas", "name": "アメダスの観測（10分値の原本）", "part": "74182", "first": "2026-11-01T00:00:00+09:00", "last": "2026-11-10T09:00:00+09:00", "have": 63, "missing": 2, "gapCount": 1, "gaps": [{"from": "2026-11-08T06:00:00+09:00", "to": "2026-11-08T15:00:00+09:00", "n": 2}], "ageH": 3.2, "freshH": 12, "fresh": True, "note": "気象庁は約10日しか置かないので、それより前の抜けは取り戻せない。"},
                    {"id": "air", "name": "空気質（CAMS のモデル値）", "part": "47893", "first": "2023-01-01T00:00:00+09:00", "last": "2026-11-09T23:00:00+09:00", "have": 33576, "missing": 0, "gapCount": 0, "gaps": [], "ageH": 28.2, "freshH": 72, "fresh": True, "note": ""},
                    {"id": "forecast", "name": "予報の電文", "part": "VPFD51 390000", "first": "2026-11-10T05:00:00+09:00", "last": "2026-11-10T11:00:00+09:00", "have": 1240, "missing": None, "gapCount": 0, "gaps": [], "ageH": 1.2, "freshH": 13, "fresh": True, "note": ""}]}},
            "offsite": {"configured": True, "lastDay": "2026-11-09", "lastAt": "2026-11-09T16:05:00Z", "days": 23, "bytes": 24117248, "pending": 0, "oldestPending": None, "lastError": None},
            "lastDupCheck": {"at": "2026-11-10T01:00:00Z", "result": [{"name": "予報の電文（同じ中身）", "n": 0, "examples": []}, {"name": "予報の電文（同じ発表時刻に2通以上）", "n": 1, "examples": ["VPFD51 11/9 11:00（2通）"], "note": "訂正報で正しく2通のこともある"}, {"name": "肌感の記録（同じ人・時刻・中身が2件以上）", "n": 0, "examples": []}]}}
    if path == "/api/telegram":
        return {"v": 1, "found": True, "id": q.get("id", ""), "kind": "VPFD51", "office": "390000", "url": "https://www.data.jma.go.jp/developer/xml/data/x.xml", "issuedAt": "2026-11-10T11:00:00+09:00", "fetchedAt": "2026-11-10T02:03:00Z", "hash": "abcdef0123456789", "xml": "<?xml version=\"1.0\"?>\n<Report><Control><Title>府県天気予報（Ｒ１）</Title></Control></Report>", "source": "気象庁 防災情報XML（公共データ利用規約）"}
    if path == "/api/rain-now":
        return RAIN_NOW
    if path == "/api/wxchart-at":
        return {"v": 1, "at": q.get("at", ""), "charts": []}
    if path == "/api/lookback-days":
        # 記事がある日（カレンダーの点）：made-up — 2026-11-03 から、きのうまで毎日。
        first = datetime.date(2026, 11, 3)
        have = [(first + datetime.timedelta(n)).isoformat() for n in range((TODAY - first).days)]
        return {"v": 1, "station": "47893", "month": q["month"], "supported": True, "days": [d for d in have if d.startswith(q["month"])]}
    if path == "/api/month-forecast":
        # 向こう1か月の見通し（気象庁の地方１か月予報）：made-up — 気温は高い 60%、雨は平年並か多い、日照ははっきりしない。週ごとの気温つき。
        pr = lambda kind, b, n, a: {"area": "四国地方", "code": "010900", "kind": kind, "below": b, "normal": n, "above": a, "significant": None}
        wk = lambda name, day, dur, b, n, a: {**pr("気温", b, n, a), "week": name, "from": f"{day}T00:00:00+09:00", "duration": dur}
        return {"v": 1, "station": q.get("station", ""), "supported": True, "area": "四国地方", "forecast": {
            "title": "四国地方１か月予報", "reportAt": "2026-11-05T14:30:00+09:00", "from": "2026-11-07T00:00:00+09:00", "duration": "P1M", "area": {"name": "四国地方", "code": "010900"},
            "headline": "期間の前半は気温がかなり高くなる見込みです。", "general": "平年と同様に晴れの日が多いでしょう。",
            "whole": [pr("気温", 10, 30, 60), pr("降水量", 20, 40, 40), pr("日照時間", 33, 34, 33)],
            "weeks": [wk("１週目", "2026-11-07", "P7D", 10, 20, 70), wk("２週目", "2026-11-14", "P7D", 20, 40, 40), wk("３～４週目", "2026-11-21", "P14D", 30, 40, 30)]}}
    if path == "/api/normals":
        # 平年値（気象庁、日ごと）：made-up — 毎日 平均15・最高20・最低10℃、雨4mm、日照5.5時間。
        days = [{"md": f"{m:02d}-{d:02d}", "rain": 4.0, "temp": 15.0, "max": 20.0, "min": 10.0, "sun": 5.5} for m in range(1, 13) for d in range(1, [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] + 1)]
        return {"v": 1, "station": q.get("station", ""), "supported": True, "period": "1991〜2020", "days": days}
    if path == "/api/season-history":
        # 季節の各年の日ごとの値（年の並び、12/11）：made-up — 1990〜2025 年、年ごとに最高 18.5〜21.0℃ の一定、最低・平均は無し。
        st = int(q.get("start", "9")); ms = [12, 1, 2] if st == 12 else [st, st + 1, st + 2]
        days = lambda y: [[f"{m:02d}-{d:02d}", 18.5 + (y % 6) * 0.5, None, None, 0] for m in ms for d in range(1, [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] + 1)]
        return {"v": 1, "station": q.get("station", ""), "start": st, "supported": True, "years": [{"year": y, "days": days(y)} for y in range(1990, 2026)]}
    if path == "/api/rain-asof":
        # 雨の量（参考）の予報（締め切りは選んだ発表・時点。ここでは見ない）：made-up — 10〜11時に 0.5mm ずつ、ほかは 0。受け取ったのは前日 13:52。
        d = q.get("date", "")
        cut = (datetime.date.fromisoformat(d) - datetime.timedelta(days=1)).isoformat() if d else ""
        return {"v": 1, "station": q.get("station", ""), "date": d, "supported": True, "cutoff": f"{cut}T05:00:00.000Z", "source": "open-meteo-forecast",
                "hours": [{"n": n, "value": 0.5 if n in (10, 11) else 0.0, "fetchedAt": f"{cut}T04:52:00.000Z"} for n in range(1, 25)]}
    if path == "/api/forecast-history":
        # 予報の履歴 (R6): made-up — 2026-10 の記録（shiromatz）を日付だけずらした、TODAY を対象日にした1日分。
        if q.get("date") == TODAY.isoformat():
            with open(os.path.join(HERE, "forecast-history.json"), encoding="utf-8") as f:
                h = json.load(f)
            # 風（2026-11-24、電文の読み直し parser 2）：府県天気予報の天気の文に合わせて、その日の風の文を足す。
            # 発表ごとに文を替えて、変わった印が出るように（作ったもの）。
            words = ["北の風", "北の風　後　北西の風", "北西の風　やや強く"]
            texts = [e for e in h["entries"] if e["element"] == "weather_text"]
            for i, e in enumerate(texts):
                h["entries"].append(dict(e, element="wind_text", value=words[min(i, len(words) - 1)], jma_type="風の文"))
            return h
        if q.get("date") == (TODAY - datetime.timedelta(days=1)).isoformat():
            # 前の日（11/29 発表と実績の「雨の量（参考）」：実績のある日で見るため）：made-up — 上と同じ物を、日付だけ1日前へ。
            with open(os.path.join(HERE, "forecast-history.json"), encoding="utf-8") as f:
                txt = f.read()
            back = lambda m: (datetime.date.fromisoformat(m.group(0)) - datetime.timedelta(days=1)).isoformat()
            return json.loads(re.sub(r"\d{4}-\d{2}-\d{2}", back, txt))
        return {"v": 1, "station": "47893", "date": q.get("date"), "supported": True, "places": {"office": "390000", "area": "390010", "point": "74182"}, "issues": [], "entries": [], "fetchLog": []}
    if path == "/api/forecast-issue":
        # その発表の週間天気予報（11/19）: made-up — 上の1日分から、その発表の行を、対象日から先の日へずらして並べる。
        with open(os.path.join(HERE, "forecast-history.json"), encoding="utf-8") as f:
            h = json.load(f)
        iss = next((i for i in h["issues"] if i["issue_id"] == q.get("id")), None)
        if not iss: return {"v": 1, "station": "47893", "supported": True, "found": False}
        def shift(e, n):
            d = lambda t: (datetime.datetime.fromisoformat(t) + datetime.timedelta(days=n)).isoformat()
            return dict(e, valid_from=d(e["valid_from"]), valid_to=d(e["valid_to"]))
        mine = [e for e in h["entries"] if e["issue_id"] == iss["issue_id"]]
        days = 7 if iss["kind"] == "VPFW50" else 3
        weekly = None
        ents = [shift(e, n) for n in range(days) for e in mine]
        if iss["kind"] == "VPFD51":
            weekly = next((i for i in reversed(h["issues"]) if i["kind"] == "VPFW50" and i["issued_at"] <= iss["issued_at"]), None)
            if weekly: ents += [shift(e, n) for n in range(7) for e in h["entries"] if e["issue_id"] == weekly["issue_id"]]
        return {"v": 1, "station": "47893", "supported": True, "found": True, "places": h["places"], "issue": iss, "weekly": weekly, "entries": ents}
    if path == "/api/stations":
        return [{"precNo": 74, "blockNo": "47893", "name": "高知", "prefecture": "高知県", "lat": [33, 33.8], "lon": [133, 33.1]}]
    if path == "/api/daily":
        y, m = map(int, q["month"].split("-"))
        d = datetime.date(y, m, 1); rows = []
        while d.month == m:
            if d < TODAY: rows.append(row(d))
            d += datetime.timedelta(days=1)
        return {"station": "47893", "month": q["month"], "rows": rows, "fixed": True, "source": None, "fetchedAt": ""}
    if path == "/api/air":
        # 空気質（11/25）：CAMS のモデルの値。今日（固定の 11/10）から先は予測、前の日は終わった日の値。
        d = q.get("date", "")
        hours = [{"h": h, "pm2_5": round(9 + 6 * _math.sin((h - 6) / 24 * 2 * _math.pi), 1), "pm10": 14, "dust": (15 if h == 13 else 3), "aod": 0.1} for h in range(24)]
        # ふだん（手前30日の分位、11/25）：PM2.5 は 13時が「多い」くらい、AOD は比べられない（手前が足りない）
        usual = {"from": "2026-10-11", "to": "2026-11-09", "items": {"pm2_5": {"n": 720, "q": [4, 12, 14, 16]}, "pm10": {"n": 720, "q": [5, 14, 18, 22]}, "dust": {"n": 720, "q": [1, 4, 8, 12]}, "aod": None},
                 # 1日の値のふだん（11/25）：日平均 PM2.5 の 90% は 12、日最大の黄砂の 90% は 10（この日の黄砂の最大 15 は多い日）
                 "days": {"pm2_5": {"n": 30, "p90": 12}, "dust": {"n": 30, "p90": 10}}}
        return {"supported": True, "v": 1, "station": q.get("station"), "date": d, "kind": "forecast" if d >= "2026-11-10" else "past", "hours": hours, "fetchedAt": "2026-11-10T02:30:00Z", "usual": usual, "source": "Open-Meteo（CAMS）"}
    if path == "/api/air-days":
        # 比較の空気（11/25）：日ごとのまとめ。2023年より前は無い。前日は黄砂が多い日。
        a = datetime.date.fromisoformat(q["from"]); b = datetime.date.fromisoformat(q["to"]); out = []
        while a <= b:
            ds = a.isoformat()
            k = "none" if ds < "2023-01-01" else ("forecast" if a >= TODAY else "past")
            y = a == TODAY - datetime.timedelta(days=1)
            out.append({"date": ds, "kind": k, "pmMean": None if k == "none" else 9 + (a.day % 5) + (8 if y else 0), "pmHours": 0 if k == "none" else 24,
                        "dustMax": None if k == "none" else (38 if y else 2 + a.day % 3), "dustMaxH": None if k == "none" else 11, "dustHours": 0 if k == "none" else 24,
                        "measuredMean": (11 + a.day % 4) if (k == "past") else None, "measuredHours": 24 if k == "past" else 0})
            a += datetime.timedelta(days=1)
        return {"supported": True, "v": 1, "station": q.get("station"), "from": q["from"], "to": q["to"], "days": out}
    if path == "/api/air-measured":
        d = q.get("date", "")
        usual = {"from": "2026-10-11", "to": "2026-11-09", "items": {"pm2_5": {"n": 700, "q": [5, 12, 15, 18]}, "ox": {"n": 700, "q": [0.01, 0.03, 0.04, 0.05]}, "spm": {"n": 700, "q": [0.005, 0.015, 0.02, 0.03]}, "no2": {"n": 700, "q": [0.002, 0.006, 0.009, 0.012]}, "so2": {"n": 700, "q": [0.001, 0.001, 0.002, 0.003]}}}
        return {"supported": True, "usual": usual, "v": 1, "station": "39201350", "name": "高知市 介良局", "date": d, "hours": [{"hour": k, "pm2_5": 8 + k, "ox": 0.02, "spm": 0.01, "no2": 0.004, "so2": None, "wd": "N", "ws": 1.2, "fetchedAt": "2026-11-10T02:30:00Z"} for k in range(1, 10)], "checkedAt": "2026-11-10T02:30:00Z", "source": "環境省 大気汚染物質広域監視システム（そらまめくん）"}
    if path == "/api/forecast-official":
        # 予報の出典（2026-11-23）: made-up — 今日・明日は府県天気予報の 11時、2〜6日先は週間天気予報の 11時。7日先から
        # は無い（画面は Open-Meteo の「補完」）。
        def src(kind): return {"kind": kind, "issuedAt": f"{TODAY.isoformat()}T11:00:00+09:00", "issueId": f"kari:{kind}", "place": "74182", "placeName": "高知"}
        days = []
        for n in range(0, 7):
            d = TODAY + datetime.timedelta(days=n)
            k = "VPFD51" if n < 2 else "VPFW50"
            base = row0(d, "forecast")
            v = lambda x, lo=None, up=None: {"v": x, "lower": lo, "upper": up, "from": src(k)}
            days.append({"date": d.isoformat(), "weather": {"v": {"code": "101", "label": "晴れ時々くもり", "partial": None}, "from": src(k)},
                         "max": v(round(base["max"]), *( (round(base["max"]) - 2, round(base["max"]) + 2) if k == "VPFW50" else (None, None))),
                         "min": v(round(base["min"])), "popDay": v(30) if k == "VPFW50" else None,
                         "pop6": [v(x) for x in (10, 20, 30, 10)] if k == "VPFD51" else [None, None, None, None],
                         "reliability": v("B") if n >= 3 else None})
        return {"v": 1, "station": "47893", "today": TODAY.isoformat(), "supported": True, "places": {"office": "390000", "area": "390010", "point": "74182"}, "days": days}
    if path == "/api/forecast":
        rows = [dict(row(TODAY + datetime.timedelta(days=i), "forecast"), probability=[10, 30, 70, 50, 20, 0, 40, 60][i % 8], radiation=round(6 + i * 0.7, 1), confidence=("A" if i < 3 else "B" if i < 8 else "C") if i < 15 else None) for i in range(16)]
        import math
        hourly = []
        for i in range(4):
            d = TODAY + datetime.timedelta(days=i); base = row(d)
            for n in range(1, 25):
                t = round(base["min"] + (base["max"] - base["min"]) * math.sin(math.pi * max(0, min(1, (n - 5) / 14))), 1)
                hourly.append({"date": d.isoformat(), "n": n, "type": "forecast", "provider": "Open-Meteo", "temp": t, "humidity": 70, "wind": 2.0,
                               "pressure": 1015.0, "rain": 0, "probability": 20, "solar": round(max(0, 600 * math.sin(math.pi * (n - 6) / 12)), 0) if 6 < n < 18 else 0,
                               # 全雲量（%、正時の瞬時の値、#532）：空の絵（β）の雲の量
                               # WN_NO_COVER=1：全雲量の無い予報（根拠の文の見本を撮るとき）
                               **({} if os.environ.get("WN_NO_COVER") else {"cover": (n * 7) % 101}),
                               "raw": {}, "quality": {}})
        return {"rows": rows, "hourlyRows": hourly}
    if path == "/api/hourly":
        import math
        start = datetime.date.fromisoformat(q["from"]); end = datetime.date.fromisoformat(q["to"])
        days = []
        d = start
        while d <= end:
            if d.year < 2020:
                days.append({"date": d.isoformat(), "rows": [], "fixed": False, "error": "テスト用に取得失敗"})
            else:
                days.append({"date": d.isoformat(), "rows": hourly_day(d), "fixed": True})
            d += datetime.timedelta(days=1)
        return {"station": "47893", "days": days, "fetchedAt": ""}
    if path == "/api/sun":
        return {"date": q["date"], "sunrise": q["date"] + "T06:31", "sunset": q["date"] + "T17:12"}
    if path == "/api/current":
        # 今日の過ぎた 1〜12 時の観測（12/17 rd-26、#1140 の保留：前は空で今日の側が「値が無い」）。最新の 10 分の値は今までどおり無し。
        h = hourly_day(TODAY)
        rows = [dict(r, provider="JMA-amedas", provisional=True, observedAt=f"{r['n']:02d}:00") for r in h if r["type"] == "actual"]
        # 手順 FO だけ、最新の 10 分の値を返す（今日のページの「いま」の 1 行、12/20）。ほかの手順は今までどおり無し。
        return {"rows": rows, "latest": dict(rows[-1], observedAt="11:50") if LATEST["on"] and rows else None}
    if path == "/api/feel-today":
        # 札「体感が変わったわけ」の答え（12/29、計算はサーバー）。上の作りものの 1 時間ごとの値から、shared/claims/feelReason.ts で作った物。形が今の答えと同じかは test/feel-compare.test.ts が見る。
        with open(os.path.join(HERE, "feel-today.json"), encoding="utf-8") as f: return dict(json.load(f), today=TODAY.isoformat())
    if path == "/api/feel-pair":
        # 「比べる」の同じ札（選んだ 2 日）。中身は上の札の「昨日との比べ」と同じ形なので、その答えを使い、日だけを頼まれた 2 日にする。
        with open(os.path.join(HERE, "feel-today.json"), encoding="utf-8") as f: made = json.load(f)
        d0, d1 = (datetime.date.fromisoformat(q[k]) for k in ("base", "target"))
        return {"version": made["version"], "station": "47893", "base": q["base"], "target": q["target"], "reason": made["yesterday"], "refused": None, **{k: made[k] if d1 - d0 == datetime.timedelta(days=1) else None for k in ("previous", "flow", "cozy")}}
    if path == "/api/recent":
        return {"daily": row(datetime.date.fromisoformat(q["date"])), "rows": []}
    return {"error": "nope"}

LATEST = {"on": False}  # /api/current が最新の 10 分の値を返すか（手順 FO だけ）

def with_quality(o):
    """The made-up rows say every number is a 正常値, as JMA's do: the new core takes no unmarked value."""
    if isinstance(o, dict):
        if "quality" in o and isinstance(o["quality"], dict):
            for k, v in o.items():
                if isinstance(v, (int, float)) and not isinstance(v, bool) and k != "n": o["quality"].setdefault(k, "normal")
        for v in o.values(): with_quality(v)
    elif isinstance(o, list):
        for v in o: with_quality(v)
    return o
