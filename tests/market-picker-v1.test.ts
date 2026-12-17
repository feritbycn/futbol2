import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const r = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('14/20 Transfer Pazarı seçim penceresi', () => {
  const mp = r('web-app/src/ui/MarketPicker.tsx'), nav = r('web-app/src/ui/common.tsx'), app = r('web-app/src/App.tsx'), st = r('web-app/src/game/store.ts');
  it('dialog erişilebilirliği: role, aria-modal, Esc, X, backdrop, odak dönüşü', () => {
    expect(mp).toContain('role="dialog"'); expect(mp).toContain('aria-modal="true"'); expect(mp).toContain("'Escape'"); expect(mp).toContain('mkp-x'); expect(mp).toContain('onClick={close}'); expect(mp).toContain('back.current');
  });
  it('iki pazar doğru ekrana yönlenir, yalnız yönlendirir (para/maç yok)', () => {
    expect(mp).toContain("go('transfer')"); expect(mp).toContain("go('gmarket')"); expect(mp).toContain("go('online')");
    expect(mp).not.toMatch(/setPanel|mutate|gold\s*[-+]=/);
  });
  it('durum gerçek: oturum/bağlantı/enabled kontrolü, sahte "Çevrimiçi" yok', () => {
    expect(mp).toContain('getSess()'); expect(mp).toContain('/api/gm/browse'); expect(mp).toContain("'guest'"); expect(mp).toContain("'offline'");
  });
  it('Nav Transfer pazar penceresini açar, App render eder, store durumu var, görseller mevcut', () => {
    expect(nav).toContain("root('gmarket')"); /* V4.3.47: Transfer menüsü doğrudan Global Pazar'a gider */ expect(app).toContain('<MarketPicker />'); expect(st).toContain('marketOpen');
    expect(r('web-app/public/assets/market/online_pazar.webp').length).toBeGreaterThan(1000); expect(r('web-app/public/assets/market/kariyer_pazari.webp').length).toBeGreaterThan(1000);
  });
});
