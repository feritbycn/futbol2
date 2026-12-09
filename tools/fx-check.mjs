// 14/64 gerçek tarayıcı kabul testi: ışık çerçevede hareket eder, metin sabit kalır, azaltılmış harekette çerçeve sabittir.
// Kullanım: npm i --no-save puppeteer-core && CHROME=/usr/bin/google-chrome node tools/fx-check.mjs
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs'; import { resolve } from 'node:path'; import { tmpdir } from 'node:os';
const css = 'file://' + resolve(new URL('../web-app/src/styles.css', import.meta.url).pathname);
const page = resolve(tmpdir(), 'fx-check.html');
writeFileSync(page, `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${css}"><style>body{background:#050b22;margin:0;padding:20px;width:360px}</style></head><body><div class="fxf gold" id="a"><div class="fxin"><div class="card"><span class="fxc gold"><span style="display:inline-block;width:40px;height:40px"></span></span> <span class="fxp gold" id="n"><b id="t">Imparatorlar</b></span></div></div></div><div class="fxf purple" id="b"><div class="fxin"><div class="card"><b>Mor</b></div></div></div></body></html>`);
const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
const run = async (reduce) => {
  const p = await b.newPage(); await p.setViewport({ width: 420, height: 300 }); await p.goto('file://' + page); if (reduce) await p.evaluate(() => document.body.classList.add('reduce')); await new Promise((r) => setTimeout(r, 300));
  const box = (sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const A = await box('#a'), T = await box('#t'); const ring = { x: A.x, y: A.y, width: A.width, height: 3 }; const shot = async (c) => (await p.screenshot({ clip: c })).toString('base64');
  const s0 = { ring: await shot(ring), text: await shot(T) }; await new Promise((r) => setTimeout(r, 1800)); const s1 = { ring: await shot(ring), text: await shot(T) };
  const anim = await p.evaluate(() => ({ frame: getComputedStyle(document.querySelector('#a')).animationName, purple: getComputedStyle(document.querySelector('#b')).animationName, text: getComputedStyle(document.querySelector('#t')).animationName, inner: getComputedStyle(document.querySelector('#a .fxin')).animationName }));
  await p.close(); return { ringMoved: s0.ring !== s1.ring, textSame: s0.text === s1.text, anim };
};
const normal = await run(false), reduced = await run(true); await b.close();
const ok = normal.ringMoved && normal.textSame && normal.anim.purple === 'none' && normal.anim.text === 'none' && normal.anim.inner === 'none' && !reduced.ringMoved && reduced.textSame;
console.log(JSON.stringify({ ok, normal, reduced })); process.exit(ok ? 0 : 1);
