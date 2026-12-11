#!/usr/bin/env python3
"""V3.1/19 otomatik UI ölçümü (Playwright + Chromium). Kullanım:
  VITE_ENABLE_DEV=1 ile derlenmiş uygulamaya QA kancası eklenmiş build'i sun (bkz. docs/V3_1_TEST_RAPORU.md) → python3 scripts/ui-audit.py http://localhost:8765/
Ölçer: sayfa yatay taşması, güvenli alan dışına taşan tıklanabilir öğe, üst çubuk bileşen örtüşmesi, sol menü konumu (= inset + margin), kesilen metin, konsol hataları.
Cihaz çentik/inset'i CDP Emulation.setSafeAreaInsetsOverride ile simüle edilir (gerçek cihaz testi DEĞİLDİR)."""
import sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'
SIZES = [(640, 360), (720, 360), (780, 360), (800, 360), (880, 360), (960, 432), (907, 408), (1024, 600)]
INSETS = [dict(top=0, left=0, bottom=0, right=0), dict(top=0, left=48, bottom=0, right=24), dict(top=0, left=24, bottom=0, right=48)]
ROUTES = ['home', 'team', 'tactics', 'matches', 'clan', 'centerHub', 'transfer', 'settings', 'fans', 'bank', 'stadium', 'tickets', 'training', 'squad', 'notifications', 'skorx', 'contracts', 'fixtures', 'league', 'cups', 'cupMuseum', 'teamProfile']
JS = """()=>{const W=innerWidth,H=innerHeight;const il=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sal'))||0;
 const out={sx:document.documentElement.scrollWidth>W+1,off:0,clip:0,hdrOverlap:0,navLeft:null,blank:(document.body.innerText||'').length<20};
 const R=(e)=>e.getBoundingClientRect();
 document.querySelectorAll('button,.btn,a,input,select').forEach(e=>{const r=R(e);if(r.width<=0||r.height<=0)return;let p=e.parentElement,sc=false;while(p){const cs=getComputedStyle(p);if(/(auto|scroll)/.test(cs.overflowX)&&p.scrollWidth>p.clientWidth+1){sc=true;break}p=p.parentElement}
   if(!sc&&(r.right>W+1||r.left<-1))out.off++});
 document.querySelectorAll('.card b,.btn,.mbox b,.tt h1').forEach(e=>{if(e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).textOverflow==='clip'&&getComputedStyle(e).overflow!=='visible')out.clip++});
 const hdr=document.querySelector('.hdr');if(hdr){const kids=[...hdr.querySelectorAll(':scope > *, .hlive > *')].map(R).filter(r=>r.width>0&&r.height>0);
   const direct=[...hdr.children].map(R).filter(r=>r.width>0);for(let i=0;i<direct.length;i++)for(let j=i+1;j<direct.length;j++){const a=direct[i],b=direct[j];if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)out.hdrOverlap++}}
 const nav=document.querySelector('.app>.nav');if(nav)out.navLeft=Math.round(R(nav).left);
 return out}"""
def boot(pg):
    pg.goto(URL); pg.wait_for_timeout(2600)
    for t in ('Continue', 'Devam'):
        try: pg.get_by_text(t).first.click(timeout=1500)
        except Exception: pass
    pg.get_by_text('Play as guest').first.click(timeout=5000); pg.wait_for_timeout(400)
    pg.locator('button.btn:not(.sec)').first.click(); pg.wait_for_timeout(400)
    pg.locator('.gcat-M').first.click(); pg.wait_for_timeout(300); pg.locator('button.btn.full').last.click(); pg.wait_for_timeout(2600)
    try: pg.get_by_text('Skip for now').first.click(timeout=1500)
    except Exception: pass
def main():
    bad = []; n = 0
    with sync_playwright() as p:
        b = p.chromium.launch()
        for (w, h) in SIZES:
            for ins in INSETS:
                c = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True); pg = c.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)[:80]))
                cdp = c.new_cdp_session(pg); cdp.send('Emulation.setSafeAreaInsetsOverride', {'insets': ins})
                boot(pg)
                for r in ROUTES:
                    errs.clear()
                    try: pg.evaluate(f"window.__qa.useStore.getState().go('{r}')"); pg.wait_for_timeout(250); m = pg.evaluate(JS)
                    except Exception as e: m = {'err': str(e)[:60]}
                    n += 1; m.update(route=r, w=w, h=h, ins=ins, errs=list(errs))
                    exp = ins['left'] + 6
                    if m.get('navLeft') is not None and abs(m['navLeft'] - exp) > 2: m['navLeftBad'] = f"{m['navLeft']} != {exp}"
                    if m.get('sx') or m.get('off') or m.get('hdrOverlap') or m.get('errs') or m.get('err') or m.get('blank') or m.get('navLeftBad'): bad.append(m)
                c.close()
        b.close()
    print(f'{n} ölçüm, {len(bad)} sorun'); json.dump(bad, open('/tmp/ui-audit.json', 'w'), ensure_ascii=False)
    for m in bad[:25]: print({k: v for k, v in m.items() if v not in (0, False, None, [])})
    sys.exit(1 if bad else 0)
main()
