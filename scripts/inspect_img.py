"""Numeric image inspection for screenshots (used when images cannot be viewed directly).

Usage: python scripts/inspect_img.py <image.jpg> [--grid 3x4]
Prints size, luminance stats, a coarse luminance grid (0-9 scale), and colour-class pixel ratios
(black, grey/metal, ivory, orange) so a render can be sanity-checked without viewing it.
"""
import sys
from PIL import Image


def classify(r, g, b):
    if r > 200 and 60 < g < 150 and b < 90:
        return "orange"
    if r > 215 and g > 205 and b > 180:
        return "ivory"
    if r < 22 and g < 22 and b < 24:
        return "black"
    if abs(r - g) < 18 and abs(g - b) < 18 and r > 22:
        return "metal"
    return "other"


def main():
    path = sys.argv[1]
    grid = (4, 3)
    for i, a in enumerate(sys.argv):
        if a == "--grid":
            cols, rows = sys.argv[i + 1].lower().split("x")
            grid = (int(rows), int(cols))
    im = Image.open(path).convert("RGB")
    w, h = im.size
    small = im.resize((160, 100))
    px = small.load()
    counts = {"orange": 0, "ivory": 0, "black": 0, "metal": 0, "other": 0}
    lum = [[0.0] * grid[1] for _ in range(grid[0])]
    rows, cols = grid
    for y in range(100):
        for x in range(160):
            r, g, b = px[x, y]
            counts[classify(r, g, b)] += 1
            lum[y * rows // 100][x * cols // 160] += (0.2126 * r + 0.7152 * g + 0.0722 * b) / (10000 / (rows * cols))
    total = 160 * 100
    print(f"{path}: {w}x{h}")
    print("  colour ratios:", {k: round(v / total, 3) for k, v in counts.items()})
    print("  luminance grid (0-9):")
    for row in lum:
        print("   ", " ".join(f"{min(9, int(v / 25.6)):d}" for v in row))


if __name__ == "__main__":
    main()
