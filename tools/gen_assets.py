#!/usr/bin/env python3
"""Stadyum görselleri (9 seviye) — özgün, kuş bakışı çizimler."""
import os, math, random
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'stadium-assets'); os.makedirs(OUT, exist_ok=True)
CAP = [2000, 5000, 10000, 20000, 35000, 50000, 75000, 90000, 100000]
S = 2; W, H = 640 * S, 400 * S
def stadium(level):
    rnd = random.Random(level)
    img = Image.new('RGB', (W, H), (18, 26, 44)); d = ImageDraw.Draw(img)
    for y in range(H): d.line([(0, y), (W, y)], fill=(14 + int(18 * y / H), 22 + int(24 * y / H), 40 + int(30 * y / H)))
    # çevre: otopark ve yollar
    d.rectangle((0, int(H * 0.88), W, H), fill=(40, 44, 54))
    for k in range(10 + level * 2):
        x = rnd.randint(0, W - 30); y = int(H * 0.9) + rnd.randint(0, 40)
        d.rectangle((x, y, x + 14 * S, y + 7 * S), fill=rnd.choice([(150, 40, 40), (60, 90, 160), (200, 200, 205), (40, 40, 46)]))
    cx, cy = W // 2, int(H * 0.5)
    t = level / 8.0
    pw, ph = int((150 + 40 * t) * S), int((92 + 24 * t) * S)
    ring = int((14 + 70 * t) * S)
    # tribünler (halka) - seviye arttıkça kalınlık ve kademe
    tiers = 1 + level // 3
    for k in range(tiers, 0, -1):
        grow = ring * k / tiers
        col = (200 - k * 22, 40 + k * 15, 55 + k * 30) if level < 4 else (40 + k * 25, 80 + k * 20, 170 - k * 10)
        r = (cx - pw - grow, cy - ph - grow * 0.8, cx + pw + grow, cy + ph + grow * 0.8)
        d.rounded_rectangle(r, radius=int(30 * S + grow * 0.6), fill=col, outline=(230, 230, 240), width=2 * S)
    if level >= 2:
        for a in range(0, 360, 4):
            x = cx + math.cos(math.radians(a)) * (pw + ring * 0.6); y = cy + math.sin(math.radians(a)) * (ph + ring * 0.5)
            d.ellipse((x - 1.5 * S, y - 1.5 * S, x + 1.5 * S, y + 1.5 * S), fill=(240, 220, 120) if rnd.random() < 0.3 else (210, 80, 70))
    # saha
    d.rectangle((cx - pw, cy - ph, cx + pw, cy + ph), fill=(36, 130, 58))
    for k in range(10): d.rectangle((cx - pw + k * pw / 5, cy - ph, cx - pw + (k + 1) * pw / 5, cy + ph), fill=(36, 130, 58) if k % 2 else (44, 146, 66))
    line = (235, 245, 235); lw = 2 * S
    d.rectangle((cx - pw + 6 * S, cy - ph + 6 * S, cx + pw - 6 * S, cy + ph - 6 * S), outline=line, width=lw)
    d.line([(cx, cy - ph + 6 * S), (cx, cy + ph - 6 * S)], fill=line, width=lw); d.ellipse((cx - 24 * S, cy - 24 * S, cx + 24 * S, cy + 24 * S), outline=line, width=lw)
    for sgn in (-1, 1):
        x0 = cx + sgn * (pw - 6 * S)
        d.rectangle((min(x0, x0 - sgn * 38 * S), cy - 34 * S, max(x0, x0 - sgn * 38 * S), cy + 34 * S), outline=line, width=lw)
    # çatı (seviye 6+) ve ışıklar
    if level >= 5:
        roof = Image.new('RGBA', (W, H), (0, 0, 0, 0)); rd = ImageDraw.Draw(roof)
        g = ring + 14 * S
        rd.rounded_rectangle((cx - pw - g, cy - ph - g * 0.8, cx + pw + g, cy + ph + g * 0.8), radius=int(60 * S), outline=(220, 225, 235, 200), width=int(18 * S))
        img = Image.alpha_composite(img.convert('RGBA'), roof).convert('RGB'); d = ImageDraw.Draw(img)
    if level >= 2:
        gl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(gl)
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = cx + sx * (pw + ring + 10 * S), cy + sy * (ph + ring * 0.8 + 6 * S)
                gd.ellipse((x - 22 * S, y - 22 * S, x + 22 * S, y + 22 * S), fill=(255, 245, 200, 150)); gd.ellipse((x - 6 * S, y - 6 * S, x + 6 * S, y + 6 * S), fill=(255, 255, 255, 255))
        img = Image.alpha_composite(img.convert('RGBA'), gl.filter(ImageFilter.GaussianBlur(8 * S))).convert('RGB')
    if level >= 7:
        gl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); gd = ImageDraw.Draw(gl)
        gd.rounded_rectangle((cx - pw - ring - 20 * S, cy - ph - ring * 0.8 - 18 * S, cx + pw + ring + 20 * S, cy + ph + ring * 0.8 + 18 * S), radius=int(80 * S), outline=(255, 200, 70, 190), width=int(6 * S))
        img = Image.alpha_composite(img.convert('RGBA'), gl.filter(ImageFilter.GaussianBlur(5 * S))).convert('RGB')
    return img.resize((640, 400), Image.LANCZOS)
for i, cap in enumerate(CAP): stadium(i).save(os.path.join(OUT, f'stadium_{i + 1}_{cap}.webp'), quality=84)
print('Stadyum görselleri:', len(CAP))
