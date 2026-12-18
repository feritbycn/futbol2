from playwright.sync_api import sync_playwright
import sys
w,h=int(sys.argv[1]),int(sys.argv[2])
JS=open('/tmp/ui_scan.py').read().split('JS="""')[1].split('"""')[0]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':w,'height':h}); pg.goto('http://127.0.0.1:4173/'); pg.wait_for_timeout(30000); fr=[f for f in pg.frames if 'nostage' in f.url][0]
    for i in range(7):
        r=fr.evaluate(JS); print(i,'sw',r['sw'],'W',r['W'],'sh',r['sh'],'H',r['H'],'overflow',r['nbad'],r['bad'][:2]); pg.screenshot(path=f'/tmp/shots/f_{w}x{h}_{i}.png')
        btns=fr.evaluate("[...document.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height>0}).map(b=>b.innerText.trim().slice(0,30))"); print('  btns',btns[:10])
        if i==0: print('  tr:',fr.evaluate("(()=>{const e=[...document.querySelectorAll('*')].filter(x=>x.children.length<3&&x.textContent.trim().startsWith('Türkçe')).pop();if(e){e.click();return e.tagName}return null})()")); pg.wait_for_timeout(300)
        ok=fr.evaluate("(()=>{const bs=[...document.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect();return r.width>0&&r.height>0&&!b.classList.contains('sec')});const b=bs[bs.length-1];if(!b)return false;b.click();return true})()")
        if not ok: break
        pg.wait_for_timeout(1500)
    b.close()
