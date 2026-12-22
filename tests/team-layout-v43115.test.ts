import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const main = readFileSync('web-app/src/screens/main.tsx', 'utf8'), css = readFileSync('web-app/src/styles.css', 'utf8');
describe('V4.3.115 Takımım yerleşimi', () => {
  it('formasyon + Otomatik Kur + En İyi 11 sol sütunda, güç panelinin hemen altında', () => {
    const l = main.indexOf('<div className="tc-l">'), m = main.indexOf('<div className="tc-m">'); const left = main.slice(l, m);
    expect(left.indexOf('o-coach')).toBeGreaterThan(-1); expect(left.indexOf('o-power')).toBeGreaterThan(left.indexOf('o-coach'));
    expect(left.indexOf('o-ctrl')).toBeGreaterThan(left.indexOf('o-power')); expect(left).toContain('tc-ctrl'); expect(left).toContain("team.autoSetup"); expect(left).toContain("team.best11");
    const mid = main.slice(m, main.indexOf('<div className="tc-r')); expect(mid).not.toContain('tc-ctrl');
  });
  it('Disiplin Merkezi başlık satırında (cezalı sayısı dinamik, aynı görünürlük koşulu), eski kopya yalnız dikey ekranda', () => {
    expect(main).toContain('right={<>{discBtn}'); expect(main.split('{discBtn}').length - 1).toBe(1); /* V4.3.204: yalnız başlıkta, sahanın üstünde ikinci düğme yok */ expect(main).toContain('const discBtn = (nSus > 0 || nInj > 0)'); // V4.3.126: tek birleşik düğme
    expect(main).toContain('cezalı'); expect(main).toContain("go('discipline')");
    expect(css).toContain('.tc-m .btn.o-disc:not(.thead-disc){display:none}');
  });
  it('saha büyütüldü: "Kartlar küçük" uyarısı yalnız çok küçük kartta; tam ekran saha korunur', () => {
    expect(main).not.toContain('Kartlar küçük'); expect(main).toContain('team-fsv'); expect(main).toContain('pit-fs');
    expect(css).toContain('minmax(0,25fr) minmax(0,56fr) minmax(0,19fr)'); expect(css).toContain('.o-pitch .bench-i .pc{width:var(--pit-cw,clamp(44px,3.4vw,56px))!important}');
  });
});
