#!/usr/bin/env python3
"""抓 NZTA 路況，寫成 docs/roads.json。只用標準函式庫。
抓取失敗或回應不對：不寫檔、以非零結束碼退出，網頁會自己標示資料變舊。
"""
import json
import math
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://trafficnz.info/service/traffic/rest/4/events/all/10'
OUT = os.path.join(ROOT, 'docs', 'roads.json')
ON_KM = 1.5      # 同公路且離當天路線這麼近才算「路線上」（map.json 的線和實際公路差不到 1 公里）
NEAR_KM = 25     # 再遠就不列

# 日期: (map.json 的路線, 會走的國道)。來自 src/refresh.md，補上市區銜接段（SH73/75/76、SH6A、SH84）。
# 1/23 的 Crown Range 和 1/25 的 Glenorchy 公路是地方道路，NZTA 不會列。
DAYS = {
    '01-17': ('d2', 'SH1 SH73 SH75 SH76'),
    '01-18': ('d3', 'SH1 SH73 SH75 SH76 SH79 SH8'),
    '01-20': ('d5', 'SH8 SH80'),
    '01-21': ('d6', 'SH80 SH8 SH8A SH6 SH84'),
    '01-23': ('d8', 'SH84 SH6 SH6A'),
    '01-24': ('d9', 'SH6 SH6A'),
    '01-25': ('d10', 'SH6 SH6A SH97 SH94'),
    '01-26': ('d11', 'SH94'),
    '01-27': ('d12', 'SH94 SH1'),
    '01-28': ('d13', 'SH1'),
    '01-29': ('d14', 'SH1 SH73 SH75 SH76'),
}
RANK = {'closed': 0, 'delay': 1, 'caution': 2}


def route(path):
    """map.json 的 SVG path → [(經度, 緯度)]，換算和 app.js 的 X()、Y() 相反。"""
    x = y = 0
    cmd, out = 'L', []
    for c, a, b in re.findall(r'([MLml])?\s*(-?[\d.]+)[ ,]?(-?[\d.]+)', path):
        cmd = c or cmd
        x, y = (x + float(a), y + float(b)) if cmd.islower() else (float(a), float(b))
        out.append((x / 713.25 + 166, -40 - y / 1000))
    return out


def lines(wkt):
    """POINT、LINESTRING、MULTILINESTRING → [[(經度, 緯度), ...], ...]"""
    found = [[(float(a), float(b)) for a, b in re.findall(r'(-?\d[\d.]*) (-?\d[\d.]*)', part)]
             for part in re.findall(r'\(([^()]+)\)', wkt or '')]
    return [f for f in found if f]


def point_km(p, line):
    """點到折線的最短距離（公里）。"""
    ky = 111.2
    kx = ky * math.cos(math.radians(p[1]))
    q = [((x - p[0]) * kx, (y - p[1]) * ky) for x, y in line]
    best = min(math.hypot(*v) for v in q)
    for (ax, ay), (bx, by) in zip(q, q[1:]):
        dx, dy = bx - ax, by - ay
        n = dx * dx + dy * dy
        if n:
            t = max(0, min(1, -(ax * dx + ay * dy) / n))
            best = min(best, math.hypot(ax + t * dx, ay + t * dy))
    return best


def chain(parts):
    """把頭尾相接（1 公里內）的線段接成一條，回傳最長的那條；只有點就回傳 None。"""
    length = lambda l: sum(math.dist(a, b) for a, b in zip(l, l[1:]))
    out = []
    for p in (p for p in parts if len(p) > 1):
        for i, o in enumerate(out):
            gap, joined = min(((point_km(a[-1], [b[0]]), a + b)
                               for a in (o, o[::-1]) for b in (p, p[::-1])), key=lambda g: g[0])
            if gap < 1:
                out[i] = joined
                break
        else:
            out.append(p)
    return max(out, key=length) if out else None


def simplify(line, limit=30):
    """Douglas-Peucker，容許誤差一直放大到剩 limit 點以內。"""
    def cut(l, tol):
        if len(l) < 3:
            return l
        km, i = max((point_km(p, [l[0], l[-1]]), i) for i, p in enumerate(l[1:-1], 1))
        return cut(l[:i + 1], tol)[:-1] + cut(l[i:], tol) if km > tol else [l[0], l[-1]]
    tol = .02
    while len(line) > limit:
        line, tol = cut(line, tol), tol * 2
    return line


def place_on_map(parts):
    """地圖標記用：at 是代表點（線段取中間），line 是受影響的路段。"""
    if not parts:
        return {}
    r = lambda p: [round(p[0], 4), round(p[1], 4)]
    line = chain(parts)
    if not line:
        return {'at': r(parts[0][0])}
    half, at = sum(math.dist(a, b) for a, b in zip(line, line[1:])) / 2, line[0]
    for a, b in zip(line, line[1:]):
        d = math.dist(a, b)
        if d and half <= d:
            at = (a[0] + (b[0] - a[0]) * half / d, a[1] + (b[1] - a[1]) * half / d)
            break
        half -= d
    return {'at': r(at), 'line': [r(p) for p in simplify(line)]}


def distance(event, line):
    """事件到路線的最短距離；兩邊的頂點都量，長路段中間經過也算得到。"""
    return min(min([point_km(p, line) for p in e] + [point_km(p, e) for p in line]) for e in event)


def highway(e):
    m = re.match(r'\s*SH\s*(\d+[A-Z]?)', e.get('locationArea') or '')
    if m:
        return 'SH' + m[1]
    m = re.match(r'0*(\d+[A-Z]?)', (e.get('way') or {}).get('name') or '')
    return 'SH' + re.sub(r'^1[NS]$', '1', m[1]) if m else ''


def impact(e):
    s = (e.get('impact') or '').lower()
    return 'closed' if 'clos' in s else 'delay' if 'delay' in s else 'caution'


def when(t):
    return datetime.fromisoformat(re.sub(r'\.\d+', '', t).replace('Z', '+00:00')) if t else None


def period(a, b):
    f = lambda t: f'{t.month}/{t.day}'
    if a and b:
        return f'{f(a)} {a:%H:%M}–{b:%H:%M}' if a.date() == b.date() else f'{f(a)} 到 {f(b)}'
    return f'{f(a)} 起，結束時間未定' if a else '時間未定'


def convert(raw, now, routes):
    events, nearby, milford = [], [], []
    for e in raw:
        if e.get('eventIsland') == 'North Island' or e.get('status') == 'Resolved':
            continue
        hw, imp, geo = highway(e), impact(e), lines(e.get('geometry'))
        start, end = when(e.get('startDate')), when(e.get('endDate'))
        if end and end < now:      # 過了預定結束時間還在清單上：當作還沒結束
            end = None
        place = re.sub(r'^\s*SH\s*\d+[A-Z]?[\s,]*', '', e.get('locationArea') or '').strip()
        text = f"{period(start, end)}。{(e.get('eventComments') or '').strip()}"
        item = {'hw': hw or '公路', 'place': place, 'impact': imp, 'text': text, **place_on_map(geo)}
        if not geo:                # 沒有座標就無法判斷，走得到的公路才列出來
            if any(hw in hws.split() for _, hws in DAYS.values()):
                nearby.append({**item, 'text': 'NZTA 沒給座標，無法判斷是否在路線上。' + text})
            continue
        km = {d: distance(geo, routes[r]) for d, (r, _) in DAYS.items()}
        on = [d for d, (_, hws) in DAYS.items() if hw in hws.split() and km[d] <= ON_KM]
        days = [d for d in on if (not start or f'{start:%Y-%m-%d}' <= '2027-' + d)
                and (not end or f'{end:%Y-%m-%d}' >= '2027-' + d)]
        if '01-26' in on and hw == 'SH94' and (not start or start <= now):
            milford.append((item, e.get('eventModified')))
        if days:
            events.append({**item, 'days': days})
        elif on:
            nearby.append({**item, 'text': '在你們的路線上，但日期碰不到。' + text})
        elif min(km.values()) <= NEAR_KM:
            nearby.append(item)
    order = lambda x: (RANK[x['impact']], x.get('days', []), x['hw'], x['place'])
    return sorted(events, key=order), sorted(nearby, key=order), milford


def milford_state(found):
    if not found:
        return {'state': 'unknown', 'text': 'NZTA 清單目前沒有 SH94 事件，不代表暢通。出發前請看官方頁。',
                'weather': '', 'next': ''}
    item, modified = min(found, key=lambda f: RANK[f[0]['impact']])
    m = when(modified)
    return {'state': item['impact'], 'text': item['place'], 'weather': item['text'],
            'next': (f'NZTA {m.month}/{m.day} {m:%H:%M} 更新。' if m else '')
            + (f'同一條路共有 {len(found)} 則，這是最嚴重的一則。' if len(found) > 1 else '')
            + '出發前請看官方頁。',
            **{k: item[k] for k in ('at', 'line') if k in item}}


def main():
    now = datetime.now(timezone.utc)
    req = urllib.request.Request(URL, headers={'Accept': 'application/json', 'User-Agent': 'roads.py'})
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = json.load(r)['response']['roadevent']
    if not isinstance(raw, list) or not raw:   # 全國一則都沒有不合理，當作來源壞了
        raise ValueError('NZTA 回應裡沒有事件清單')
    with open(os.path.join(ROOT, 'src', 'map.json'), encoding='utf-8') as f:
        routes = {k: route(p) for k, p in json.load(f)['routes'].items()}
    events, nearby, found = convert(raw, now, routes)
    data = {'checkedAt': f'{now:%Y-%m-%dT%H:%M:%SZ}', 'milford': milford_state(found),
            'events': events, 'nearby': nearby, 'news': []}
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write('\n')
    os.replace(tmp, OUT)
    print(f"{len(raw)} 則 → events {len(events)}、nearby {len(nearby)}、Milford {data['milford']['state']}")


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        sys.exit(f'抓取失敗，沒有寫檔：{type(e).__name__}: {e}')
