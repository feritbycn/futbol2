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
    expect(main).toMatch(/right=\{<>\{s\.players\.some\(\(p\) => p\.suspension > 0\) && <button className="btn sm sec o-disc thead-disc"/);
    expect(main).toContain("cezalı)"); expect(main).toContain("onClick={() => go('discipline')}");
    expect(css).toContain('.tc-m .btn.o-disc:not(.thead-disc){display:none}');
  });
  it('saha büyütüldü: "Kartlar küçük" uyarısı yalnız çok küçük kartta; tam ekran saha korunur', () => {
    expect(main).toContain('L.cw < 34 && <button type="button" className="pit-more"'); expect(main).toContain('team-fsv'); expect(main).toContain('pit-fs');
    expect(css).toContain('minmax(0,25fr) minmax(0,56fr) minmax(0,19fr)'); expect(css).toContain('.o-pitch .bench-i .pc{width:clamp(44px,3.4vw,56px)!important}');
  });
});
