"""產生 App 圖示 icon-*.png：南島輪廓加全程路線。只用標準函式庫。改了設計才要重跑。"""
import json
import os
import re
import struct
import zlib

B = os.path.dirname(os.path.abspath(__file__))
M = json.load(open(os.path.join(B, 'map.json'), encoding='utf-8'))
SEA, LAND, ROUTE = (0x27, 0xa5, 0xb6), (255, 255, 255), (0xc4, 0x17, 0x5c)  # style.css 的顏色
S = 3  # 每邊超取樣倍數，讓邊緣平滑


def paths(p):
    x = y = 0
    c, out = 'L', []
    for cmd, a, b in re.findall(r'([MLml])?\s*(-?[\d.]+)[ ,]?(-?[\d.]+)', p):
        c = cmd or c
        x, y = (x + float(a), y + float(b)) if c.islower() else (float(a), float(b))
        if cmd in ('M', 'm'):
            out.append([])
        out[-1].append((x, y))
    return out


def icon(n):
    N = n * S
    coast = paths(M['coast'])
    main = max(coast, key=len)
    xs, ys = [p[0] for p in main], [p[1] for p in main]
    k = N * .8 / max(max(xs) - min(xs), max(ys) - min(ys))
    tx, ty = N / 2 - (min(xs) + max(xs)) / 2 * k, N / 2 - (min(ys) + max(ys)) / 2 * k
    fit = lambda l: [(x * k + tx, y * k + ty) for x, y in l]
    px = [bytearray(SEA * N) for _ in range(N)]

    def span(y, a, b, c):
        a, b = max(0, round(a)), min(N, round(b))
        if 0 <= y < N and a < b:
            px[y][a * 3:b * 3] = bytes(c) * (b - a)
    for l in map(fit, coast):
        for y in range(N):
            cut = sorted(a[0] + (y + .5 - a[1]) / (b[1] - a[1]) * (b[0] - a[0])
                         for a, b in zip(l, l[1:] + l[:1]) if (a[1] <= y + .5) != (b[1] <= y + .5))
            for a, b in zip(cut[::2], cut[1::2]):
                span(y, a, b, LAND)
    r = N * .014
    for p in M['routes'].values():
        for l in map(fit, paths(p)):
            for a, b in zip(l, l[1:]):
                m = max(1, int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) / (r / 3)))
                for i in range(m + 1):
                    x, y = a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m
                    for j in range(int(y - r), int(y + r) + 1):
                        h = r * r - (j + .5 - y) ** 2
                        if h > 0:
                            span(j, x - h ** .5, x + h ** .5, ROUTE)
    raw = bytearray()
    for y in range(n):
        raw.append(0)
        rows = px[y * S:y * S + S]
        for x in range(n):
            for c in range(3):
                raw.append(sum(row[(x * S + i) * 3 + c] for row in rows for i in range(S)) // (S * S))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    with open(os.path.join(B, f'icon-{n}.png'), 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))


for size in (180, 192, 512):
    icon(size)
