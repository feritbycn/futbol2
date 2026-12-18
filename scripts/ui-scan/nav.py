from playwright.sync_api import sync_playwright
import sys
w,h=int(sys.argv[1]),int(sys.argv[2])
JS=open('/tmp/ui_scan.py').read().split('JS="""')[1].split('"""')[0]
CLK="(t)=>{const e=[...document.querySelectorAll('button,[role=button],a')].find(x=>{const r=x.getBoundingClientRect();return r.width>0&&x.innerText&&x.innerText.trim().startsWith(t)});if(e){e.click();return true}return false}"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); pg=b.new_page(viewport={'width':w,'height':h}); pg.goto('http://127.0.0.1:4173/'); pg.wait_for_timeout(30000); fr=[f for f in pg.frames if 'nostage' in f.url][0]
    fr.evaluate("(()=>{const e=[...document.querySelectorAll('*')].filter(x=>x.children.length<3&&x.textContent.trim().startsWith('Türkçe')).pop();e&&e.click()})()")
    for t in ['Devam','Misafir']:
        fr.evaluate(CLK,t); pg.wait_for_timeout(1800)
    for t in ['Ana Sayfa','Takımım','Maçlar','Sıralamalar','Klan','Arkadaşlar','Kulüp Merkezi','Ayarlar']:
        ok=fr.evaluate(CLK,t); pg.wait_for_timeout(1400); r=fr.evaluate(JS); print(f'{w}x{h}',t,'click' if ok else 'NOCLICK','sw',r['sw'],'W',r['W'],'overflow',r['nbad'],r['bad'][:3]); pg.screenshot(path=f'/tmp/shots/n_{w}x{h}_{t}.png')
    b.close()
