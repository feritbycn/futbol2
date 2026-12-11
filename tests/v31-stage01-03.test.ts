import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const css = readFileSync('web-app/src/styles.css', 'utf8');
const main = readFileSync('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/MainActivity.java', 'utf8');
describe('V3.1/1-3 güvenli alan tek sefer', () => {
  it('yatay/dokunmatik yerleşimde sol/sağ inset yalnızca .app köküne verilir; hdr/thead/content/nav/grid sütununa eklenmez', () => {
    const lines = css.split('\n'); const bad: string[] = [];
    lines.forEach((l, i) => { if (/env\(safe-area-inset-(left|right)\)/.test(l) && !/\.splash|\.modal|\.sheet|max\(8px,env/.test(l) && !/^\s*\.app\{height:100dvh;padding-left:min\(env/.test(l)) bad.push(`${i + 1}: ${l.slice(0, 100)}`); });
    expect(bad).toEqual([]);
    expect(css).toMatch(/\.app\{height:100dvh;padding-left:min\(env\(safe-area-inset-left\),36px\);padding-right:min\(env\(safe-area-inset-right\),36px\)/);
  });
  it('nav sütun genişliği değişkenle (inset eklenmeden), Kulüp Merkezi iki satıra kırılabilir', () => {
    expect(css).toContain('grid-template-columns:var(--navw,76px) minmax(0,1fr)'); expect(css).toMatch(/\.nl\{white-space:normal/);
  });
  it('Android: yatay kilit, immersive, edge-to-edge, çentik shortEdges', () => {
    const man = readFileSync('web-app/android/app/src/main/AndroidManifest.xml', 'utf8'); expect(man).toContain('sensorLandscape'); expect(main).toContain('setDecorFitsSystemWindows(w, false)'); expect(main).toContain('BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE');
    expect(readFileSync('web-app/android/app/src/main/res/values/styles.xml', 'utf8')).toContain('shortEdges');
  });
});
import { realLeftText } from '../web-app/src/game/headerState';
describe('V3.1/4-7 üst çubuk', () => {
  const src = readFileSync('web-app/src/ui/common.tsx', 'utf8');
  it('gerçek kalan süre biçimi mm:ss / s:dd:ss, oyun günü farkı değil', () => { expect(realLeftText(0)).toBe('00:00'); expect(realLeftText(61_000)).toBe('01:01'); expect(realLeftText(3_725_000)).toBe('1:02:05'); });
  it('"Maç Merkezi" butonu yok (yalnız ok); şeridin tamamı tıklanır', () => { expect(src).not.toMatch(/hl-ctxt">\{tr \? 'Maç Merkezi'/); expect(src).toContain('hlive-go'); expect(src).toContain('hl-arrow'); });
  it('zil: 99+ sınırı, 9+ yok; nav rozeti de', () => { expect(src).toContain("n > 99 ? '99+' : n"); expect(src).not.toContain("'9+'"); });
  it('kırmızı kart yalnız canlı motordaki sentOff oyunculardan (geçmiş ceza dahil değil)', async () => { const { redsOf } = await import('../web-app/src/game/headerState'); expect(redsOf({ sides: { home: { live: [{ sentOff: true }, { sentOff: false }] }, away: { live: [{}, {}] } } })).toEqual([1, 0]); expect(redsOf(undefined)).toEqual([0, 0]); });
  it('CSS: skor bileşenleri kendi genişliğinde (min-width:max-content), tarih dar alanda container query ile gizlenir', () => { expect(css).toContain('.hlive .hl-score{flex:none;min-width:max-content'); expect(css).toContain('@media (max-width:940px){.hlive .hl-date'); });
});
