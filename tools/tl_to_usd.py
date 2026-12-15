#!/usr/bin/env python3
"""Aşama 14: oyun içi para biriminin kullanıcıya görünen etiketini TL → $ çevirir (yalnız etiket; bakiye/defter değerleri 1:1 aynı kalır).
Kullanım: python3 tools/tl_to_usd.py <dosya...>. Kalıplar: '<ifade> TL' → '$<ifade>', '<sayı> TL' → '$<sayı>'. Yorum satırlarına ve TL tipine dokunmaz."""
import re, sys
def match_open(s, i):  # s[i] == '}' → eşleşen '{' konumu
    d = 0
    for k in range(i, -1, -1):
        if s[k] == '}': d += 1
        elif s[k] == '{':
            d -= 1
            if d == 0: return k
    return -1
def conv(s):
    out = s; n = 0
    while True:
        m = None
        for mm in re.finditer(r"(?<![\w'])TL(?![\w'(])|(?<=[})\d]) TL(?![\w'(])", out):
            ln_start = out.rfind('\n', 0, mm.start()) + 1; pre = out[ln_start:mm.start()].lstrip()
            if pre.startswith('//') or pre.startswith('*') or pre.startswith('/*'): continue
            m = mm; break
        if not m: break
        st = m.start(); txt = out[st:m.end()]; had_space = txt.startswith(' ')
        j = st - (0 if not had_space else 0)
        k = st - 1 if had_space else st - 1
        if had_space and k >= 0 and out[k] == '}':
            o = match_open(out, k)
            if o < 0: break
            ins = '$' if (o > 0 and out[o - 1] == '$') else ''  # şablon dizesi: $${..}
            out = out[:o - (1 if (o > 0 and out[o-1]=='$') else 0)] + '$' + out[o - (1 if (o > 0 and out[o-1]=='$') else 0):st] + out[m.end():]
        elif had_space and k >= 0 and (out[k].isdigit()):
            b = k
            while b >= 0 and (out[b].isdigit() or out[b] in '.,'): b -= 1
            out = out[:b + 1] + '$' + out[b + 1:st] + out[m.end():]
        elif had_space and k >= 0 and out[k] == ')':
            d = 0; b = k
            while b >= 0:
                if out[b] == ')': d += 1
                elif out[b] == '(':
                    d -= 1
                    if d == 0: break
                b -= 1
            # çağrının başına kadar geri git (ident/nokta)
            while b > 0 and (out[b - 1].isalnum() or out[b - 1] in '._'): b -= 1
            out = out[:b] + '$' + out[b:st] + out[m.end():]
        else:
            out = out[:st] + '$' + out[m.end():] if not had_space else out[:st] + ' $' + out[m.end():]  # tek başına "TL" sözcüğü
        n += 1
    return out, n
for f in sys.argv[1:]:
    t = open(f, encoding='utf8').read(); r, n = conv(t)
    if n: open(f, 'w', encoding='utf8').write(r); print(f, n)
