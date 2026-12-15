#!/usr/bin/env python3
"""Futbolcu paketi ambalaj görselleri (özgün, vektörden üretilir → optimize WebP). Çalıştır: python3 tools/gen_pack_art.py
Çıktı: web-app/public/assets/packs/<paket>.webp (360x480). Hiçbir resmî lig/kulüp/oyuncu görseli kullanılmaz."""
import subprocess, os, sys
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '..', 'web-app', 'public', 'assets', 'packs')
W, H = 360, 480
# paket -> (üst renk, orta renk, alt renk, vurgu, yazı rengi, etiket, ikon)
P = {
 'bronze':  ('#e9a96a', '#a8612c', '#5a2f12', '#ffd9b0', '#fff1e0', 'BRONZ', 'ball'),
 'silver':  ('#f4f7fb', '#a9b4c4', '#5b6678', '#ffffff', '#ffffff', 'GÜMÜŞ', 'ball'),
 'gold':    ('#fff0a6', '#f2b51d', '#8a5a00', '#fff9d6', '#fffbe8', 'ALTIN', 'ball'),
 'premium': ('#b57bff', '#5b21b6', '#12061f', '#f0d9ff', '#f6ecff', 'PREMIUM', 'diamond'),
 'gk':      ('#7fe3b0', '#169a63', '#07382a', '#d4ffe9', '#ecfff5', 'KALECİ', 'glove'),
 'def':     ('#8db8ff', '#2955c4', '#0b1f55', '#dbe8ff', '#eef4ff', 'DEFANS', 'shield'),
 'mid':     ('#ffd37a', '#d9822b', '#5c2d05', '#fff0cf', '#fff7e8', 'ORTA SAHA', 'pass'),
 'fwd':     ('#ff9b8f', '#d12f2f', '#520b0b', '#ffe0db', '#fff0ee', 'FORVET', 'goal'),
 'wing':    ('#8ff0ff', '#1296c9', '#053650', '#d9faff', '#eefcff', 'KANAT', 'bolt'),
 'youth':   ('#c8f27a', '#5fae1f', '#1e4308', '#efffc9', '#f6ffe0', 'GENÇ', 'sprout'),
 'veteran': ('#ffe08a', '#c28a12', '#4a3004', '#fff4cc', '#fff9e6', 'TECRÜBELİ', 'star'),
}
def icon(kind, a, t):
    c = 'fill="none" stroke="%s" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"' % a
    f = 'fill="%s"' % a
    if kind == 'ball':
        return f'<circle cx="180" cy="215" r="62" {c}/><polygon points="180,185 205,203 196,232 164,232 155,203" {f}/><path d="M180 185V153M205 203L234 192M196 232L214 257M164 232L146 257M155 203L126 192" {c}/>'
    if kind == 'diamond':
        return f'<polygon points="180,150 232,205 180,285 128,205" {f} opacity=".95"/><polygon points="180,150 232,205 128,205" fill="#ffffff" opacity=".35"/><path d="M128 205H232M180 150V285" stroke="#12061f" stroke-width="3" opacity=".35"/><g stroke="{a}" stroke-width="4" stroke-linecap="round" opacity=".85"><path d="M180 118V100M232 132L244 118M128 132L116 118M262 205H282M98 205H78"/></g>'
    if kind == 'glove':
        return f'<g {f}><rect x="138" y="205" width="84" height="76" rx="26"/><rect x="138" y="150" width="17" height="70" rx="8.5"/><rect x="159" y="138" width="17" height="80" rx="8.5"/><rect x="180" y="134" width="17" height="84" rx="8.5"/><rect x="201" y="144" width="17" height="76" rx="8.5"/><rect x="106" y="212" width="17" height="52" rx="8.5" transform="rotate(-32 114 238)"/></g><rect x="142" y="276" width="76" height="14" rx="5" fill="#ffffff" opacity=".55"/>'
    if kind == 'shield':
        return f'<path d="M180 138 L240 160 V218 C240 252 214 276 180 292 C146 276 120 252 120 218 V160 Z" {f}/><path d="M180 138 L240 160 V218 C240 252 214 276 180 292Z" fill="#000" opacity=".18"/><path d="M180 168V262M146 202H214" stroke="{t}" stroke-width="9" opacity=".55" stroke-linecap="round"/>'
    if kind == 'pass':
        return f'<g {c}><path d="M132 262 L180 172 L228 262"/><path d="M104 214 H256" stroke-dasharray="2 14"/></g><circle cx="132" cy="262" r="15" {f}/><circle cx="180" cy="172" r="15" {f}/><circle cx="228" cy="262" r="15" {f}/><path d="M244 214 l16 0 m-7 -8 l8 8 l-8 8" {c}/>'
    if kind == 'goal':
        return f'<g {c}><path d="M112 282 V176 H248 V282"/><path d="M112 176 L132 154 H228 L248 176"/><path d="M146 176V282M180 176V282M214 176V282M112 214H248M112 248H248" stroke-width="3" opacity=".55"/></g><circle cx="205" cy="244" r="22" {f}/><path d="M205 222V266M183 244H227" stroke="#000" stroke-width="3" opacity=".25"/>'
    if kind == 'bolt':
        return f'<polygon points="204,134 128,230 174,230 152,298 238,192 190,192" {f}/><polygon points="204,134 190,192 238,192" fill="#fff" opacity=".35"/>'
    if kind == 'sprout':
        return f'<path d="M180 292 V206" {c}/><path d="M180 232 C132 236 118 196 124 168 C170 166 184 196 180 232Z" {f}/><path d="M180 212 C226 214 244 174 236 144 C192 144 176 176 180 212Z" {f} opacity=".85"/><path d="M142 292H218" {c}/>'
    if kind == 'star':
        pts = '180,134 201,190 262,194 214,232 230,292 180,258 130,292 146,232 98,194 159,190'
        return f'<polygon points="{pts}" {f}/><polygon points="180,134 201,190 180,258 159,190" fill="#fff" opacity=".28"/><path d="M96 262 C112 300 148 316 180 316 C212 316 248 300 264 262" {c} opacity=".8"/>'
    return ''
def svg(key):
    top, mid, bot, acc, txt, label, ic = P[key]
    zig = ''.join(f'L{x} {6 if (i%2==0) else 20}' for i, x in enumerate(range(10, 351, 10)))
    zig2 = ''.join(f'L{x} {H-(6 if (i%2==0) else 20)}' for i, x in enumerate(range(350, 9, -10)))
    body = f'M10 22 {zig} L350 22 L350 {H-22} {zig2} L10 {H-22} Z'
    rays = ''.join(f'<path d="M180 215 L{180+420*__import__("math").cos(a)} {215+420*__import__("math").sin(a)} L{180+420*__import__("math").cos(a+0.12)} {215+420*__import__("math").sin(a+0.12)} Z" fill="#fff" opacity=".07"/>' for a in [i*0.5236 for i in range(12)]) if key == 'premium' else ''
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{top}"/><stop offset=".48" stop-color="{mid}"/><stop offset="1" stop-color="{bot}"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="r" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="{acc}" stop-opacity=".55"/><stop offset="1" stop-color="{acc}" stop-opacity="0"/></radialGradient>
<clipPath id="c"><path d="{body}"/></clipPath>
<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity=".5"/></filter>
</defs>
<g filter="url(#sh)"><path d="{body}" fill="url(#g)"/></g>
<g clip-path="url(#c)"><rect width="{W}" height="{H}" fill="url(#r)"/>{rays}
<g transform="rotate(-24 180 240)"><rect x="-60" y="150" width="480" height="64" fill="url(#s)"/><rect x="-60" y="260" width="480" height="22" fill="url(#s)" opacity=".7"/></g>
<rect x="0" y="22" width="{W}" height="26" fill="#000" opacity=".16"/><rect x="0" y="{H-48}" width="{W}" height="26" fill="#000" opacity=".16"/>
<g stroke="#fff" stroke-opacity=".28" stroke-width="2">{''.join(f'<path d="M0 {y}H{W}"/>' for y in (60,66,72,{H-72}.__int__() if False else 408,414,420))}</g>
</g>
<path d="{body}" fill="none" stroke="{acc}" stroke-opacity=".85" stroke-width="3"/>
<g>{icon(ic, acc, bot)}</g>
<text x="180" y="352" text-anchor="middle" font-family="DejaVu Sans, Noto Sans, Arial, sans-serif" font-weight="800" font-size="{34 if len(label) < 8 else 27}" fill="{txt}" stroke="#000" stroke-opacity=".35" stroke-width="1">{label}</text>
<text x="180" y="380" text-anchor="middle" font-family="DejaVu Sans, Noto Sans, Arial, sans-serif" font-weight="600" font-size="17" letter-spacing="6" fill="{txt}" opacity=".9">FUTBOL</text>
</svg>'''
def main():
    os.makedirs(OUT, exist_ok=True); tot = 0
    for k in P:
        s = os.path.join('/tmp', f'pack_{k}.svg'); png = os.path.join('/tmp', f'pack_{k}.png'); open(s, 'w', encoding='utf8').write(svg(k))
        subprocess.run(['rsvg-convert', '-w', str(W), '-h', str(H), '-o', png, s], check=True)
        out = os.path.join(OUT, f'{k}.webp'); Image.open(png).convert('RGBA').save(out, 'WEBP', quality=84, method=6); tot += os.path.getsize(out); print(k, os.path.getsize(out))
    print('toplam', tot)
main()
