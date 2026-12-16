# V4.3.19: elle yazılmış kartlardan (chat_cards_*.py + chat_more*.py) 2.000 bağımsız mesaj ve 2.115 karşılıklı sohbet senaryosu üretir.
# Rastgele kelime birleştirme yoktur: her cümle elle yazılmıştır; yalnız hafif günlük konuşma önekleri (ya, bence...) bazı satırlara eklenir.
# Kullanım: python3 scripts/gen-chat-content.py server/src
import sys, json, re, hashlib, os
sys.path.insert(0, os.path.dirname(__file__))
import chat_cards_a as A, chat_cards_b, chat_cards_c, chat_cards_d, chat_cards_e, chat_cards_f, chat_cards_g, chat_cards_h
import chat_more1, chat_more2, chat_more3
CARDS = A.C
MORE = {}
for m in (chat_more1, chat_more2, chat_more3): MORE.update(m.MORE)
H = lambda s: int(hashlib.md5(s.encode()).hexdigest()[:8], 16)
QW = re.compile(r'(\bmı\b|\bmi\b|\bmu\b|\bmü\b|\bnasıl\b|\bkaç\b|\bhangi\b|\bkim\b|\bnerde\b|\bnerden\b|\bne\b|\bneden\b|\bnereye\b|\bkimler\b|\bvar mı\b|\bolur mu\b|\bmıyım\b|\bmiyim\b|\bmusunuz\b|\bmüsünüz\b|\bmısınız\b|\bmisiniz\b)')
def norm(t): return re.sub(r'[^a-zçğıöşü0-9 ]', '', t.lower().replace('i̇', 'i')).strip()
def kind(t, src): 
    if src == 'tip': return 'ipucu'
    return 'soru' if (src == 'q' or QW.search(t)) else 'sohbet'
def finish(t, k):
    t = t.strip()
    if k == 'soru' and not t.endswith('?') and H(t) % 10 < 6: t += '?'
    return t
QP = ['arkadaşlar ', 'ya ', 'abi ', 'selam ', 'kardeşler ', 'bi sorum var: ']
SP = ['ya ', 'valla ', 'bu arada ', 'yani ', 'ya arkadaşlar ', 'bi de şu var ']
def pool():
    base = []; seen = set()
    for ci, c in enumerate(CARDS):
        lines = [(t, 'q') for t in c['q']] + [(t, 'tip') for t in c['tip']] + [(t, 'ex') for t in c['ex']] + [(t, 'ex') for t in MORE.get(c['topic'], [])]
        for t, s in lines:
            n = norm(t)
            if n in seen: continue
            seen.add(n); base.append((c, t, s))
    out = []; used = set()
    for c, t, s in base:
        k = kind(t, s); out.append((c, finish(t, k), k)); used.add(norm(t))
    # hedefe ulaşmak için bazı satırlara doğal günlük konuşma öneki eklenir (satır başına en çok 1 varyant, deterministik)
    i = 0; order = sorted(range(len(base)), key=lambda j: H('v' + base[j][1]))
    for j in order:
        if len(out) >= 2000: break
        c, t, s = base[j]; k = kind(t, s)
        pf = (QP if k == 'soru' else SP)[H(t) % 6]; v = pf + t
        if t.startswith(('bu ', 'bi ', 'ya ', 'valla ', 'yani ')) or (k != 'soru' and pf.startswith('bi de') and re.search(r'(yorum|dım|dim|dum|düm|tım|tim|ttım|ıyorum|iyorum)$', t)): continue
        if norm(v) in used or len(v) > 140: continue
        used.add(norm(v)); out.append((c, finish(v, k), k))
    if len(out) < 2000: raise SystemExit('yetersiz havuz: %d' % len(out))
    out = out[:2000]; res = []
    for n, (c, t, k) in enumerate(sorted(out, key=lambda x: H(x[1])), 1):
        res.append(['MSG-%04d' % n, c['cat'], c['topic'], '%s:%03d' % (c['cat'], n % 97), k, '%s_%02d' % (k, (n % 12) + 1), t])
    return res
THX = ['saol','tamam saol','eyvallah','teşekkürler','sağ ol abi','tamam buldum saol','anladım eyvallah','süper teşekkürler','tamamdır bakıcam','harika saol','çok sağ ol','tmm deneyeceğim','sağ olasın','yardımın için sağ ol','tamam anladım','güzelmiş teşekkürler','hemen bakıyorum saol','tamam o zaman saol','sağ ol kardeşim','eyvallah hocam','teşekkür ederim','tamamdır saolun','anladım sağ ol','süper tamam']
PAT = ['QAT', 'QACT', 'QAFAT', 'QAFACT', 'QACAT', 'QAC', 'QAFA']
def convs(total=2115):
    out = []; seen = set(); k = 0; per = total // len(CARDS) + 3
    for r in range(per * 3):
        for ci, c in enumerate(CARDS):
            if len(out) >= total: break
            if c['cat'] in ('futbol_sohbet', 'oyun_yorum'): continue
            v = r
            q = c['q'][v % 3]; a = c['a'][(v // 3) % 2]; tip = c['tip'][(v // 2 + ci) % 2]; th = THX[(v * 5 + ci * 3) % len(THX)]; fq, fa = c['fu']
            if H(q + str(v)) % 4 == 0: q = QP[H(q + str(v)) % 5] + q
            pat = PAT[(v + ci) % len(PAT)]; lines = []
            for ch in pat:
                if ch == 'Q': lines.append((0, q))
                elif ch == 'A': lines.append((1, a))
                elif ch == 'C': lines.append((2, tip))
                elif ch == 'F': lines.append((0, fq))
                elif ch == 'T': lines.append((0, th))
            if pat in ('QAFAT', 'QAFACT', 'QAFA'): lines[3] = (1, fa)
            if pat == 'QACAT': lines = [(0, q), (1, a), (0, fq), (2, fa), (0, th)]
            if pat == 'QAFACT': lines[4] = (2, tip)
            if any(lines[i][0] == lines[i + 1][0] for i in range(len(lines) - 1)): continue
            key = hashlib.md5(json.dumps(lines, ensure_ascii=False).encode()).hexdigest()
            if key in seen: continue
            seen.add(key); out.append(('CV-%04d' % (len(out) + 1), c['cat'], [[r_, t_] for r_, t_ in lines]))
    if len(out) < total: raise SystemExit('yetersiz senaryo: %d' % len(out))
    return out[:total]
if __name__ == '__main__':
    d = sys.argv[1]; p = pool(); sc = convs()
    for row in p + [(x[0], x[1], '', '', '', '', t) for x in sc for _, t in x[2]]:
        assert not re.search(r'https?:|www\.|@|\d{7}', row[-1]), row[-1]
    with open(os.path.join(d, 'chatPoolData.ts'), 'w') as fh:
        fh.write('// 2.000 elle yazılmış NPC sohbet mesajı (V4.3.19). Sütunlar: id, kategori, konu, konu_grubu, tür, şablon, metin. scripts/gen-chat-content.py ile üretilir.\n')
        fh.write('export const POOL_V3: [string, string, string, string, string, string, string][] = ' + json.dumps(p, ensure_ascii=False, separators=(',', ':')) + ';\n')
        fh.write('/** Eski ad: geriye uyumluluk için aynı veri. */\nexport const POOL_V2 = POOL_V3;\n')
    with open(os.path.join(d, 'chatConvData.ts'), 'w') as fh:
        fh.write('// Karşılıklı sohbet senaryoları (V4.3.19). scripts/gen-chat-content.py ile üretilir. [id, konu, [[karakter(0-2), metin], ...]]\n')
        fh.write('// Otomatik oyun karakterlerinin konuşmasıdır; gerçek oyuncu görüşü olarak sunulmaz. Mevcut bağımsız mesaj havuzundan (chatPoolData.ts) ayrıdır.\n')
        fh.write('export const CONV_V1: [string, string, [number, string][]][] = ' + json.dumps(sc, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('baz', len([1 for _ in p]), 'mesaj', len(sc), 'senaryo')
