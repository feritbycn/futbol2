# Rehber bilgi tabanını kartlardan + chat_kb_extra.py'den üretir → server/src/chatGuideKb.ts
import sys, os, json, re
sys.path.insert(0, os.path.dirname(__file__))
import importlib.util
spec = importlib.util.spec_from_file_location('g', os.path.join(os.path.dirname(__file__), 'gen-chat-content.py')); g = importlib.util.module_from_spec(spec); spec.loader.exec_module(g)
import chat_kb_extra as X
TR = str.maketrans('çğıöşüâî', 'cgiosuai')
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower().translate(TR)).strip('-')
E = []
for c in g.CARDS:
    if c['cat'] in ('futbol_sohbet', 'oyun_yorum'): continue
    o = X.OVR.get(c['topic'], {}); id_ = 'kb-' + slug(c['topic'])
    E.append(dict(id=id_, cat=c['cat'], topic=c['topic'], label=c['topic'], phr=list(dict.fromkeys(c['q'] + o.get('phr', []))), a=o.get('a', c['a'][:2])))
    fq, fa = c['fu']
    E.append(dict(id=id_ + '-f', cat=c['cat'], topic=c['topic'], label=c['topic'], parent=id_, phr=list(dict.fromkeys([fq] + o.get('fphr', []))), a=[o.get('fa', fa)]))
for t, l, ph, a in X.EXTRA:
    E.append(dict(id='kb-' + slug(t), cat=X.XCAT.get(t, 'genel'), topic=t, label=l, phr=ph, a=a, thanks=(t == 'Teşekkür')))
out = '// Oyun rehberi bilgi tabanı (V4.3.20). scripts/gen-guide-kb.py ile üretilir; {yer tutucular} cevap anında sunucu ayarlarından doldurulur.\nexport interface KbSeed { id: string; cat?: string; topic: string; label: string; phr: string[]; a: string[]; parent?: string; thanks?: boolean }\nexport const GUIDE_KB: KbSeed[] = ' + json.dumps(E, ensure_ascii=False, separators=(',', ':')) + ';\nexport const THANKS_WORDS: string[] = ' + json.dumps(X.THANKS, ensure_ascii=False) + ';\n'
open(sys.argv[1], 'w').write(out); print(len(E), 'girdi')
