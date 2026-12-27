#!/usr/bin/env python3
"""Detailed luminance statistics for a screenshot: per-cell mean (0-255), max, percentiles.
Usage: python3 scripts/img_stats.py <img> [--grid WxH] [--crop x0,y0,x1,y1 (fractions)]
"""
import sys
from PIL import Image


def main():
    args = sys.argv[1:]
    path = args[0]
    grid = (8, 6)
    crop = None
    i = 1
    while i < len(args):
        if args[i] == '--grid':
            grid = tuple(int(v) for v in args[i + 1].split('x'))
            i += 2
        elif args[i] == '--crop':
            crop = tuple(float(v) for v in args[i + 1].split(','))
            i += 2
        else:
            i += 1
    im = Image.open(path).convert('RGB')
    W, H = im.size
    if crop:
        im = im.crop((int(crop[0] * W), int(crop[1] * H), int(crop[2] * W), int(crop[3] * H)))
    w, h = im.size
    px = im.load()
    lum = [[0.0] * w for _ in range(h)]
    hist = [0] * 256
    mx = 0
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            l = int(0.2126 * r + 0.7152 * g + 0.0722 * b)
            lum[y][x] = l
            hist[l] += 1
            mx = max(mx, l)
    total = w * h
    print(f'{path}: {w}x{h} max={mx} mean={sum(sum(r) for r in lum) / total:.1f}')
    acc = 0
    pcts = {}
    for v in range(256):
        acc += hist[v]
        for p in (50, 90, 99):
            if p not in pcts and acc >= total * p / 100:
                pcts[p] = v
    print('  percentiles p50/p90/p99:', pcts.get(50), pcts.get(90), pcts.get(99))
    gw, gh = grid
    print('  cell means:')
    for gy in range(gh):
        row = []
        for gx in range(gw):
            x0, x1 = gx * w // gw, (gx + 1) * w // gw
            y0, y1 = gy * h // gh, (gy + 1) * h // gh
            s = sum(sum(lum[y][x0:x1]) for y in range(y0, y1))
            row.append(int(s / ((x1 - x0) * (y1 - y0))))
        print('   ', ' '.join(f'{v:3d}' for v in row))


if __name__ == '__main__':
    main()
