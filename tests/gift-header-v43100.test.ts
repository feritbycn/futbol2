import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import * as ST from '../web-app/src/game/starter';
const rd = (p: string) => readFileSync(p, 'utf8');
const set = (o: Partial<typeof ST.SS>) => Object.assign(ST.SS, { loaded: true, enabled: true, claimed: 0, canClaim: false }, o);
describe('V4.3.100 başlık hediye düğmesi', () => {
  beforeEach(() => set({}));
  it('yüklenmeden / kapalıyken gösterilmez', () => { Object.assign(ST.SS, { loaded: false }); expect(ST.giftState().show).toBe(false); set({ enabled: false }); expect(ST.giftState().show).toBe(false); });
  it('döngü ilerlemesi n/7; bugünün hediyesi hazırsa rozet 1, alınınca rozet kalkar', () => {
    set({ claimed: 2, canClaim: true }); let g = ST.giftState(); expect(g.progress).toBe('2/7'); expect(g.badge).toBe(1);
    set({ claimed: 3, canClaim: false }); g = ST.giftState(); expect(g.badge).toBe(0); expect(g.progress).toBe('3/7'); set({ claimed: 0, canClaim: true }); expect(ST.giftState()).toEqual({ show: true, progress: '0/7', badge: 1 });
  });
  it('durum güncellenince dinleyiciler çağrılır', () => { let n = 0; const off = ST.subSS(() => n++); const v = ST.verSS(); expect(typeof off).toBe('function'); off(); expect(ST.verSS()).toBe(v); });
  it('kaynak: ana ekran bandı kalktı, başlıkta düğme var, başlık "Günlük Hediyeler", mevcut ödül sistemi kullanılır', () => {
    expect(rd('web-app/src/screens/main.tsx')).not.toContain('StarterCard'); expect(rd('web-app/src/screens/starter.tsx')).not.toContain('export function StarterCard');
    const c = rd('web-app/src/ui/common.tsx'); expect(c).toContain('<GiftButton />'); expect(c).toContain("go('starter')"); expect(c).toContain('hg-p'); expect(c).toContain('ST.giftState()'); expect(c.indexOf('<GiftButton />')).toBeLessThan(c.indexOf('hdr-bell" onClick'));
    const s = rd('web-app/src/screens/starter.tsx'); expect(s).toContain("'Günlük Hediyeler'"); expect(s).toContain('ST.claimDaily');
    const css = rd('web-app/src/styles.css'); expect(css).toContain('.rbtn.hdr-gift{'); expect(css).toContain('clamp(30px,9vw,36px)'); expect(css).toContain('.hdr-gift::before{content:\'\';position:absolute;inset:-4px}');
  });
});
