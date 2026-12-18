from playwright.sync_api import sync_playwright
import json,sys
VPS=[(640,360),(800,360),(854,390),(960,540),(1280,720),(1366,768),(1920,1080),(915,412)]
JS="""()=>{const W=innerWidth,H=innerHeight;const bad=[];document.querySelectorAll('body *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2)return;const cs=getComputedStyle(e);if(cs.position==='fixed'&&false)return;if(r.right>W+2||r.left<-2){let p=e.parentElement,clipped=false;while(p){const c=getComputedStyle(p);if(/(hidden|auto|scroll|clip)/.test(c.overflowX)){clipped=true;break}p=p.parentElement}if(!clipped)bad.push((e.className&&String(e.className).slice(0,40)||e.tagName)+':'+Math.round(r.left)+'-'+Math.round(r.right))}});return {sw:document.documentElement.scrollWidth,W,H,sh:document.documentElement.scrollHeight,bad:bad.slice(0,6),nbad:bad.length,txt:document.body.innerText.slice(0,80).replace(/\\n/g,' | ')}}"""
out=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w,h in VPS:
        pg=b.new_page(viewport={'width':w,'height':h}); pg.goto('http://127.0.0.1:4173/',wait_until='load'); pg.wait_for_timeout(2500)
        r=pg.evaluate(JS); r['vp']=f'{w}x{h}'; out.append(r); pg.screenshot(path=f'/tmp/shots/home_{w}x{h}.png'); pg.close()
    b.close()
for r in out: print(r['vp'],'scrollW',r['sw'],'W',r['W'],'overflowEls',r['nbad'],r['bad'][:3],'|',r['txt'][:60])
