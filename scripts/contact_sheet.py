#!/usr/bin/env python3
"""Tile screenshots into a labelled contact sheet so a whole sweep can be reviewed in one image.
usage: contact_sheet.py OUT.jpg [--cols N] [--tw PX] IMG [IMG ...]
"""
import sys
from PIL import Image, ImageDraw, ImageFont

args = sys.argv[1:]
out = args.pop(0)
cols, tw = 2, 720
while '--cols' in args:
    i = args.index('--cols')
    cols = int(args[i + 1])
    del args[i:i + 2]
while '--tw' in args:
    i = args.index('--tw')
    tw = int(args[i + 1])
    del args[i:i + 2]

tiles = []
for p in args:
    im = Image.open(p).convert('RGB')
    th = round(im.height * tw / im.width)
    tiles.append((p.rsplit('/', 1)[-1], im.resize((tw, th), Image.LANCZOS)))
th = tiles[0][1].height
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new('RGB', (cols * tw, rows * (th + 22)), (24, 24, 26))
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
except Exception:
    font = ImageFont.load_default()
for i, (name, im) in enumerate(tiles):
    x, y = (i % cols) * tw, (i // cols) * (th + 22)
    draw.text((x + 8, y + 3), name, fill=(255, 200, 140), font=font)
    sheet.paste(im, (x, y + 22))
    draw.rectangle([x, y, x + tw - 1, y + th + 21], outline=(70, 70, 74))
sheet.save(out, quality=72)
print(out, sheet.size)
