import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.180 rozet kutusu, paket ekranları, klan bildirimi', () => {
  it('bilgi kutusu ana katmana (portal) taşındı; üstte açılma, taşmama, dışarı dokunma', () => {
    const t = rd('web-app/src/ui/PortalTip.tsx'); for (const k of ['createPortal', 'document.body', 'window.innerHeight', 'pointerdown', 'Escape', 'r.top - 6 - b.height']) expect(t).toContain(k);
    const b = rd('web-app/src/ui/ClanBadges.tsx'); expect(b).toContain('PortalTip'); expect(b).not.toContain('className="rb-tip"'); expect(rd('web-app/src/styles.css')).toMatch(/\.ptip\{position:fixed;z-index:100000/);
  });
  it('paket parlaması alfa maskeli; ödül penceresi kompakt; sonuç düzeni yatay + sabit butonlar', () => {
    const c = rd('web-app/src/styles.css'); expect(c).toMatch(/\.pkc-shine\{-webkit-mask-image:var\(--pimg\)/); expect(c).toContain('.pkc-beam{display:none}');
    const a = rd('web-app/src/ui/AdPackCard.tsx'); for (const k of ['Ödülün Hazır!', 'Paketi Aç', 'adp-rwimg']) expect(a).toContain(k);
    expect(c).toMatch(/\.pk-result \.pk-body\{display:flex/); expect(c).toMatch(/\.pk-result \.pk-acts\{flex:none/); expect(rd('web-app/src/screens/packs.tsx')).toContain('className="pk-body"');
  });
  it('klan maçı olayları MatchToast ile (Tamam penceresi yok), kalkan simgesi, dokununca klan maçına gider', () => {
    const w = rd('web-app/src/game/warBg.ts'); expect(w).toContain('MT.ingest'); expect(w).toContain('clan: true'); expect(w).not.toContain('Klan maçı ${mine');
    const m = rd('web-app/src/ui/MatchToast.tsx'); expect(m).toContain('klan-mac/logo.webp'); expect(m).toContain("go('warLive'");
  });
});
