#!/usr/bin/env python3
"""Özgün, kurgusal yetişkin futbolcu portreleri üretir (katmanlı vektör tarzı çizim).
Gerçek kişilere benzemesi hedeflenmez. Çıktı: assets/player-portraits/{m|f}_NNN.webp (256x320)."""
import random, math, os, sys
from PIL import Image, ImageDraw, ImageFilter

S = 2
W, H = 256 * S, 320 * S
COUNT = int(os.environ.get('PORTRAITS', 240))
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'player-portraits')
os.makedirs(OUT, exist_ok=True)

SKIN = [(255, 224, 196), (246, 201, 166), (232, 178, 138), (210, 150, 108), (176, 118, 80), (140, 90, 60), (105, 68, 46), (78, 50, 36)]
HAIR = [(18, 16, 16), (44, 30, 22), (78, 52, 32), (122, 84, 46), (190, 150, 80), (214, 176, 110), (160, 70, 38), (150, 150, 150)]
EYES = [(60, 40, 28), (40, 28, 22), (70, 110, 160), (70, 130, 90), (110, 120, 130), (120, 90, 40)]
KITS = [((200, 30, 45), (255, 255, 255)), ((20, 60, 150), (250, 200, 40)), ((20, 130, 80), (255, 255, 255)), ((90, 30, 140), (255, 215, 80)), ((20, 22, 30), (240, 190, 40)), ((235, 120, 20), (20, 20, 30)), ((20, 150, 190), (255, 255, 255)), ((180, 20, 100), (255, 255, 255))]
BGS = [((16, 28, 66), (46, 90, 170)), ((18, 40, 48), (40, 120, 120)), ((40, 20, 70), (110, 70, 190)), ((30, 30, 36), (90, 94, 110)), ((60, 24, 36), (160, 70, 90)), ((16, 48, 34), (50, 130, 90))]

def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)

def rgba(c, a):
    return (*c, a)

def ellipse(d, cx, cy, rx, ry, fill):
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=fill)

def draw_portrait(i, gender):
    rnd = random.Random(i * 7919 + (104729 if gender == 'F' else 1299709))
    female = gender == 'F'
    img = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(img)
    # arka plan
    b1, b2 = rnd.choice(BGS)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(b1[k] * (1 - t) + b2[k] * t) for k in range(3)) + (255,))
    bl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); bd = ImageDraw.Draw(bl)
    for _ in range(14):
        ellipse(bd, rnd.randint(0, W), rnd.randint(0, int(H * 0.6)), rnd.randint(10, 40) * S, rnd.randint(10, 40) * S, (255, 255, 255, rnd.randint(8, 24)))
    img.alpha_composite(bl.filter(ImageFilter.GaussianBlur(6 * S)))
    d = ImageDraw.Draw(img)

    skin = rnd.choice(SKIN[:6] if rnd.random() < 0.8 else SKIN)
    hc = rnd.choice(HAIR) if rnd.random() > 0.08 else rnd.choice(HAIR[:2])
    ec = rnd.choice(EYES)
    if skin[0] < 150 and ec[2] > 140: ec = EYES[0]
    kit, trim = rnd.choice(KITS)
    cx, cy = W // 2, int(H * 0.43)
    fw = rnd.uniform(0.9, 1.1); fh = rnd.uniform(0.95, 1.08)
    if female: fw *= 0.93
    rx, ry = int(86 * S * fw), int(104 * S * fh)

    style = rnd.randint(0, 7)
    # --- arka saç ---
    back = Image.new('RGBA', (W, H), (0, 0, 0, 0)); bk = ImageDraw.Draw(back)
    if female:
        if style in (0, 7, 4): bk.polygon([(cx - rx * 1.25, cy - ry * 0.4), (cx - rx * 1.4, H * 0.82), (cx + rx * 1.4, H * 0.82), (cx + rx * 1.25, cy - ry * 0.4)], fill=hc); ellipse(bk, cx, cy - ry * 0.3, rx * 1.25, ry * 1.15, hc)
        elif style == 2: ellipse(bk, cx, cy + ry * 0.1, rx * 1.22, ry * 1.1, hc)
        elif style == 1: ellipse(bk, cx + rx * 1.15, cy + ry * 0.4, rx * 0.35, ry * 0.8, hc)
        elif style == 5:
            for sgn in (-1, 1):
                for k in range(9): ellipse(bk, cx + sgn * (rx * 1.05 + k * 2), cy + ry * 0.2 + k * 26 * S / 2, 17 * S, 14 * S, shade(hc, 0.85 + 0.03 * (k % 2)))
    else:
        if style == 3: ellipse(bk, cx, cy - ry * 0.55, rx * 1.4, ry * 1.1, hc)
        if style == 5: ellipse(bk, cx, cy - ry * 1.15, rx * 0.32, rx * 0.32, hc)
    img.alpha_composite(back)
    d = ImageDraw.Draw(img)

    # --- gövde / forma ---
    d.ellipse((cx - 190 * S, int(H * 0.72), cx + 190 * S, int(H * 1.5)), fill=kit)
    d.polygon([(cx - 120 * S, int(H * 0.84)), (cx - 60 * S, int(H * 0.74)), (cx - 40 * S, H), (cx - 120 * S, H)], fill=shade(kit, 0.88))
    stripe = rnd.randint(0, 3)
    sl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sd = ImageDraw.Draw(sl)
    if stripe == 1:
        for k in range(-3, 4): sd.rectangle((cx + k * 40 * S - 9 * S, int(H * 0.72), cx + k * 40 * S + 9 * S, H), fill=rgba(trim, 120))
    elif stripe == 2: sd.rectangle((cx - 190 * S, int(H * 0.88), cx + 190 * S, int(H * 0.93)), fill=rgba(trim, 160))
    elif stripe == 3: sd.polygon([(cx - 190 * S, int(H * 0.8)), (cx + 190 * S, int(H * 0.74)), (cx + 190 * S, int(H * 0.8)), (cx - 190 * S, int(H * 0.86))], fill=rgba(trim, 150))
    mask = Image.new('L', (W, H), 0); ImageDraw.Draw(mask).ellipse((cx - 190 * S, int(H * 0.72), cx + 190 * S, int(H * 1.5)), fill=255)
    sl.putalpha(Image.composite(sl.split()[3], Image.new('L', (W, H), 0), mask)); img.alpha_composite(sl)
    d = ImageDraw.Draw(img)
    # boyun
    d.rectangle((cx - 34 * S, int(H * 0.6), cx + 34 * S, int(H * 0.78)), fill=shade(skin, 0.92))
    d.polygon([(cx - 36 * S, int(H * 0.74)), (cx, int(H * 0.86)), (cx + 36 * S, int(H * 0.74)), (cx + 52 * S, int(H * 0.72)), (cx, int(H * 0.78)), (cx - 52 * S, int(H * 0.72))], fill=trim)
    ellipse(d, cx, int(H * 0.74), 40 * S, 14 * S, shade(skin, 0.86))
    d.polygon([(cx - 40 * S, int(H * 0.73)), (cx, int(H * 0.84)), (cx + 40 * S, int(H * 0.73)), (cx + 52 * S, int(H * 0.72)), (cx, int(H * 0.81)), (cx - 52 * S, int(H * 0.72))], fill=trim)

    # --- kulak, kafa ---
    for sgn in (-1, 1): ellipse(d, cx + sgn * (rx - 2 * S), cy + 8 * S, 16 * S, 24 * S, shade(skin, 0.95))
    ellipse(d, cx, cy, rx, ry, skin)
    jaw = 0.55 if female else rnd.uniform(0.6, 0.78)
    d.polygon([(cx - rx * 0.92, cy + ry * 0.15), (cx - rx * jaw, cy + ry * 0.86), (cx, cy + ry * 1.0), (cx + rx * jaw, cy + ry * 0.86), (cx + rx * 0.92, cy + ry * 0.15)], fill=skin)
    # gölge ve ışık
    shl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); sh = ImageDraw.Draw(shl)
    ellipse(sh, cx + rx * 0.55, cy + ry * 0.1, rx * 0.55, ry * 1.0, (0, 0, 0, 38))
    ellipse(sh, cx - rx * 0.25, cy - ry * 0.25, rx * 0.5, ry * 0.4, (255, 255, 255, 22))
    if female: ellipse(sh, cx - rx * 0.5, cy + ry * 0.3, rx * 0.22, ry * 0.12, (255, 90, 120, 55)); ellipse(sh, cx + rx * 0.5, cy + ry * 0.3, rx * 0.22, ry * 0.12, (255, 90, 120, 55))
    mk = Image.new('L', (W, H), 0); md = ImageDraw.Draw(mk); md.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    md.polygon([(cx - rx * 0.92, cy + ry * 0.15), (cx - rx * jaw, cy + ry * 0.86), (cx, cy + ry * 1.0), (cx + rx * jaw, cy + ry * 0.86), (cx + rx * 0.92, cy + ry * 0.15)], fill=255)
    shl.putalpha(Image.composite(shl.split()[3], Image.new('L', (W, H), 0), mk)); img.alpha_composite(shl)
    d = ImageDraw.Draw(img)

    # --- yüz ifadesi ---
    expr = rnd.choice(['neutral', 'smile', 'serious', 'determined', 'grin'])
    ey = cy - ry * 0.02; es = rx * rnd.uniform(0.38, 0.46)
    ew, eh = int(rx * 0.2), int(rx * 0.12 * (1.1 if female else 1.0))
    for sgn in (-1, 1):
        ex = cx + sgn * es
        ellipse(d, ex, ey, ew, eh, (250, 250, 250))
        ellipse(d, ex + sgn * 1, ey, eh * 0.95, eh * 0.95, ec)
        ellipse(d, ex + sgn * 1, ey, eh * 0.5, eh * 0.5, (10, 10, 12))
        ellipse(d, ex - 3 * S + sgn, ey - 3 * S, 2.6 * S, 2.6 * S, (255, 255, 255))
        d.arc((ex - ew, ey - eh, ex + ew, ey + eh), 190, 350, fill=shade(skin, 0.45), width=3 * S)
        if female:
            d.arc((ex - ew - 2, ey - eh - 3, ex + ew + 2, ey + eh), 200, 345, fill=(30, 20, 20), width=4 * S)
            d.line([(ex + sgn * ew, ey - eh * 0.4), (ex + sgn * (ew + 7 * S), ey - eh * 1.1)], fill=(30, 20, 20), width=3 * S)
        # kaş
        by = ey - eh * 2.1; bt = (4 if female else 7) * S
        tilt = {'neutral': 0, 'smile': -3, 'serious': 6, 'determined': 9, 'grin': -4}[expr] * S
        x0, x1 = ex - sgn * ew * 1.1, ex + sgn * ew * 1.2
        d.line([(x0, by + tilt), (x1, by - tilt * 0.4 - (3 * S if female else 0))], fill=shade(hc, 0.75), width=int(bt))
    # burun
    nw = rx * rnd.uniform(0.12, 0.2)
    d.line([(cx, ey + eh * 1.0), (cx - nw * 0.4, cy + ry * 0.33)], fill=shade(skin, 0.8), width=2 * S)
    d.arc((cx - nw, cy + ry * 0.28, cx + nw, cy + ry * 0.4), 20, 160, fill=shade(skin, 0.62), width=3 * S)
    # ağız
    my = cy + ry * 0.58; mw = rx * (0.3 if female else 0.34)
    lip = (190, 70, 90) if female else shade(skin, 0.62)
    if expr in ('smile', 'grin'):
        d.chord((cx - mw, my - 14 * S, cx + mw, my + 20 * S), 0, 180, fill=(245, 245, 245) if expr == 'grin' else lip)
        d.arc((cx - mw, my - 14 * S, cx + mw, my + 20 * S), 0, 180, fill=lip, width=3 * S)
    elif expr == 'neutral': d.line([(cx - mw * 0.8, my), (cx + mw * 0.8, my + 1)], fill=lip, width=4 * S)
    else: d.line([(cx - mw * 0.8, my + 2 * S), (cx, my - 1 * S), (cx + mw * 0.8, my + 2 * S)], fill=lip, width=4 * S)
    if female and expr not in ('smile', 'grin'): d.line([(cx - mw * 0.6, my + 6 * S), (cx + mw * 0.6, my + 6 * S)], fill=(210, 100, 120), width=5 * S)

    # --- sakal (erkek) ---
    if not female:
        beard = rnd.choices([0, 1, 2, 3, 4, 5], [32, 20, 20, 12, 8, 8])[0]
        bl = Image.new('RGBA', (W, H), (0, 0, 0, 0)); b = ImageDraw.Draw(bl)
        poly = [(cx - rx * 0.88, cy + ry * 0.25), (cx - rx * 0.7, cy + ry * 0.88), (cx, cy + ry * 1.02), (cx + rx * 0.7, cy + ry * 0.88), (cx + rx * 0.88, cy + ry * 0.25), (cx + rx * 0.5, cy + ry * 0.5), (cx, cy + ry * 0.46), (cx - rx * 0.5, cy + ry * 0.5)]
        if beard == 1: b.polygon([(cx - rx * 0.9, cy + ry * 0.2), (cx - rx * 0.7, cy + ry * 0.9), (cx, cy + ry * 1.03), (cx + rx * 0.7, cy + ry * 0.9), (cx + rx * 0.9, cy + ry * 0.2), (cx, cy + ry * 0.5)], fill=rgba(hc, 70))
        elif beard in (2, 3):
            b.polygon(poly, fill=rgba(hc, 255))
            ellipse(b, cx, my + 1 * S, mw * 0.95, 12 * S, rgba(skin, 255)); d2 = ImageDraw.Draw(img)
            if beard == 3: ellipse(b, cx, cy + ry * 1.0, rx * 0.5, 22 * S, rgba(hc, 255))
        elif beard == 4: ellipse(b, cx, cy + ry * 0.86, rx * 0.2, 28 * S, rgba(hc, 255)); b.rectangle((cx - mw * 0.9, my - 20 * S, cx + mw * 0.9, my - 10 * S), fill=rgba(hc, 255))
        elif beard == 5: b.rectangle((cx - mw * 1.1, my - 21 * S, cx + mw * 1.1, my - 9 * S), fill=rgba(hc, 255))
        img.alpha_composite(bl)
        d = ImageDraw.Draw(img)
        if beard in (2, 3): ImageDraw.Draw(img).chord((cx - mw, my - 12 * S, cx + mw, my + 14 * S), 0, 180, fill=lip) if expr in ('smile', 'grin') else ImageDraw.Draw(img).line([(cx - mw * 0.7, my), (cx + mw * 0.7, my)], fill=shade(skin, 0.5), width=4 * S)

    # --- ön saç ---
    fr = Image.new('RGBA', (W, H), (0, 0, 0, 0)); f = ImageDraw.Draw(fr)
    top = cy - ry
    if female:
        if style in (0, 2, 7, 4, 1, 3, 6, 5):
            # saç çizgisi
            f.pieslice((cx - rx * 1.05, top - ry * 0.12, cx + rx * 1.05, cy + ry * 0.1), 180, 360, fill=hc)
            f.polygon([(cx - rx * 1.02, cy - ry * 0.35), (cx - rx * 0.5, top + ry * 0.25), (cx + rx * (0.6 if style != 7 else -0.2), top + ry * 0.12), (cx + rx * 1.02, cy - ry * 0.35), (cx + rx * 1.0, cy + ry * 0.1), (cx + rx * 0.7, cy - ry * 0.4), (cx - rx * 0.6, cy - ry * 0.45), (cx - rx * 1.0, cy + ry * 0.1)], fill=hc)
            if style == 3: ellipse(f, cx, top - ry * 0.12, rx * 0.34, rx * 0.34, hc)
            if style == 4:
                for k in range(16): a = math.pi * (1 + k / 15); ellipse(f, cx + math.cos(a) * rx * 1.08, cy - ry * 0.1 + math.sin(a) * ry * 1.05, 20 * S, 20 * S, hc)
            if style == 6: f.polygon([(cx - rx * 1.0, cy), (cx - rx * 0.9, top + ry * 0.3), (cx + rx * 0.9, top + ry * 0.1), (cx + rx * 1.0, cy - ry * 0.1), (cx + rx * 0.2, cy - ry * 0.5), (cx - rx * 0.6, cy - ry * 0.35)], fill=hc)
    else:
        if style == 7:
            ellipse(f, cx - rx * 0.3, top + ry * 0.12, rx * 0.3, ry * 0.07, (255, 255, 255, 36))
        elif style == 0:
            f.pieslice((cx - rx * 1.0, top - ry * 0.06, cx + rx * 1.0, cy - ry * 0.2), 180, 360, fill=rgba(hc, 210))
        elif style == 1:
            f.pieslice((cx - rx * 1.04, top - ry * 0.12, cx + rx * 1.04, cy), 180, 360, fill=hc); f.rectangle((cx - rx * 0.9, cy - ry * 0.6, cx + rx * 0.9, cy - ry * 0.36), fill=hc)
        elif style == 2:
            f.pieslice((cx - rx * 1.06, top - ry * 0.16, cx + rx * 1.06, cy + ry * 0.05), 180, 360, fill=hc)
            f.polygon([(cx - rx * 1.0, cy - ry * 0.1), (cx - rx * 0.9, cy - ry * 0.6), (cx + rx * 0.1, cy - ry * 0.7), (cx + rx * 0.2, cy - ry * 0.55), (cx - rx * 0.5, cy - ry * 0.4)], fill=hc)
            f.line([(cx + rx * 0.15, top + ry * 0.05), (cx + rx * 0.05, cy - ry * 0.55)], fill=shade(hc, 0.6), width=3 * S)
        elif style == 3:
            f.pieslice((cx - rx * 1.05, top - ry * 0.18, cx + rx * 1.05, cy - ry * 0.05), 180, 360, fill=hc); f.rectangle((cx - rx * 1.0, cy - ry * 0.7, cx + rx * 1.0, cy - ry * 0.45), fill=hc)
        elif style == 4:
            for k in range(14): a = math.pi * (1 + k / 13); ellipse(f, cx + math.cos(a) * rx * 0.98, cy - ry * 0.35 + math.sin(a) * ry * 0.82, 24 * S, 24 * S, hc)
            f.pieslice((cx - rx * 1.0, top, cx + rx * 1.0, cy - ry * 0.1), 180, 360, fill=hc)
        elif style == 5:
            f.pieslice((cx - rx * 1.03, top - ry * 0.1, cx + rx * 1.03, cy - ry * 0.02), 180, 360, fill=hc); f.rectangle((cx - rx * 0.95, cy - ry * 0.7, cx + rx * 0.95, cy - ry * 0.45), fill=hc)
        elif style == 6:
            f.polygon([(cx - rx * 0.28, top + ry * 0.2), (cx - rx * 0.14, top - ry * 0.12), (cx + rx * 0.14, top - ry * 0.12), (cx + rx * 0.28, top + ry * 0.2), (cx + rx * 0.2, cy - ry * 0.5), (cx - rx * 0.2, cy - ry * 0.5)], fill=hc)
            f.pieslice((cx - rx * 1.0, top, cx + rx * 1.0, cy - ry * 0.1), 180, 360, fill=rgba(hc, 90))
    img.alpha_composite(fr)
    out = img.convert('RGB').resize((256, 320), Image.LANCZOS)
    return out

if __name__ == '__main__':
    n = 0
    for g in ('M', 'F'):
        for i in range(COUNT):
            draw_portrait(i, g).save(os.path.join(OUT, f'{g.lower()}_{i:03d}.webp'), quality=82, method=4)
            n += 1
    print('Üretilen portre:', n)
    sheet = Image.new('RGB', (128 * 12, 160 * 4))
    for r, g in enumerate(('M', 'F')):
        for k in range(24):
            im = Image.open(os.path.join(OUT, f'{g.lower()}_{k:03d}.webp')).resize((128, 160))
            sheet.paste(im, ((k % 12) * 128, (r * 2 + k // 12) * 160))
    os.makedirs(os.path.join(os.path.dirname(__file__), '..', 'docs'), exist_ok=True)
    sheet.save(os.path.join(os.path.dirname(__file__), '..', 'docs', 'portrait-preview.png'))
