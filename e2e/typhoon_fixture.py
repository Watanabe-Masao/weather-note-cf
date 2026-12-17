# e2e.py の台風の作りものの値（12/17 rd-26：e2e.py が行数の上限に当たったので、そのまま移した。中身は変えていない）。
import datetime

# 近づいている台風 (/api/typhoon): one made-up typhoon (台風14号 テスト) south of Kochi, its 強風域 holding
# the station and its 暴風警戒域 ahead over it.
TYPHOON_NOW = {"ok": True, "fetchedAt": "2026-11-10T00:00:00Z", "typhoons": [{
    "tc": "TC2699", "number": 14, "name": "テスト", "category": "台風", "scale": "大型", "intensity": "強い",
    "issued": "2026-11-10T09:45:00+09:00",
    "at": {"lat": 31.8, "lon": 133.4, "location": "足摺岬の南東約120km", "course": "北北東", "speedKmh": 25},
    "pressure": 960, "wind": 40, "gust": 55,
    "gale": {"lat": 31.9, "lon": 133.5, "km": 400}, "storm": {"lat": 31.8, "lon": 133.4, "km": 150},
    "warning": [{"lat": 31.9, "lon": 133.5, "km": 180}, {"lat": 34.0, "lon": 134.5, "km": 220}],
    "warningTimes": ["2026-11-10T09:00:00+09:00", "2026-11-11T21:00:00+09:00"],
    "ahead": [{"validtime": "2026-11-10T21:00:00+09:00", "hours": 12, "center": [33.5, 134.0], "circleKm": 60}]}]}
# 台風の進路 (shared/typhoon.ts, compact): one made-up typhoon (2026年 99号) crossing Kochi on 20 October
# 2026 (UTC), its 強風域 300 km all round and its 暴風域 80 km.
def _ty_hours(y, m, d, h): return int(datetime.datetime(y, m, d, h, tzinfo=datetime.timezone.utc).timestamp() // 3600)
TYPHOON_TRACKS = {"v": 1, "source": "e2e", "built": "2026-11-01T00:00:00Z", "storms": [{"y": 2026, "n": 99, "name": "E2E", "p": [
    [_ty_hours(2026, 10, 19, 18), 5, 310, 1335, 960, [300, 300, -1], [80, 80, -1]],
    [_ty_hours(2026, 10, 20, 0), 5, 335, 1335, 965, [300, 300, -1], [80, 80, -1]],
    [_ty_hours(2026, 10, 20, 6), 5, 360, 1340, 975, [250, 250, -1], []],
]}, {"y": 2025, "n": 98, "name": "E2E2", "p": [
    [_ty_hours(2025, 11, 4, 18), 5, 310, 1335, 970, [300, 300, -1], []],
    [_ty_hours(2025, 11, 5, 0), 5, 335, 1335, 975, [300, 300, -1], []],
    [_ty_hours(2025, 11, 5, 6), 5, 360, 1340, 985, [250, 250, -1], []],
]}]}
