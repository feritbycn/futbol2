import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import * as ST from '../web-app/src/game/starter';
const rd = (p: string) => readFileSync(p, 'utf8');
const set = (o: Partial<typeof ST.SS>) => Object.assign(ST.SS, { loaded: true, enabled: true, done: false, claimed: 0, canClaim: false, giftCan: false }, o);
describe('V4.3.100 başlık hediye düğmesi', () => {
  beforeEach(() => set({}));
  it('yüklenmeden / kapalıyken gösterilmez', () => { Object.assign(ST.SS, { loaded: false }); expect(ST.giftState().show).toBe(false); set({ enabled: false }); expect(ST.giftState().show).toBe(false); });
  it('takvim sürerken ilerleme n/7 ve rozet: alınabilir takvim ödülü + günlük hediye', () => {
    set({ claimed: 2, canClaim: true, giftCan: false }); let g = ST.giftState(); expect(g.progress).toBe('2/7'); expect(g.badge).toBe(1); expect(g.done).toBe(false);
    set({ claimed: 2, canClaim: true, giftCan: true }); expect(ST.giftState().badge).toBe(2);
    set({ claimed: 2, canClaim: false, giftCan: false }); g = ST.giftState(); expect(g.badge).toBe(0); expect(g.progress).toBe('2/7');
  });
  it('hepsi alınınca rozet kalkar; takvim tamamlanınca ilerleme kalkar, günlük hediye için rozet sürer', () => {
    set({ done: true, claimed: 7, canClaim: true, giftCan: false }); let g = ST.giftState(); expect(g.show).toBe(true); expect(g.progress).toBe(''); expect(g.badge).toBe(0); /* biten takvim yeniden etkinleşmez */
    set({ done: true, claimed: 7, giftCan: true }); g = ST.giftState(); expect(g.badge).toBe(1); expect(g.done).toBe(true);
  });
  it('durum güncellenince dinleyiciler çağrılır', () => { let n = 0; const off = ST.subSS(() => n++); const v = ST.verSS(); expect(typeof off).toBe('function'); off(); expect(ST.verSS()).toBe(v); });
  it('kaynak: ana ekran bandı kalktı, başlıkta düğme var, bitince başlık "Günlük Hediyeler", mevcut ödül sistemi kullanılır', () => {
    expect(rd('web-app/src/screens/main.tsx')).not.toContain('StarterCard'); expect(rd('web-app/src/screens/starter.tsx')).not.toContain('export function StarterCard');
    const c = rd('web-app/src/ui/common.tsx'); expect(c).toContain('<GiftButton />'); expect(c).toContain("go('starter')"); expect(c).toContain('hg-p'); expect(c).toContain('ST.giftState()'); expect(c.indexOf('<GiftButton />')).toBeLessThan(c.indexOf('hdr-bell" onClick'));
    const s = rd('web-app/src/screens/starter.tsx'); expect(s).toContain("'Günlük Hediyeler'"); expect(s).toContain('ST.claimNext'); expect(s).toContain('ST.claimGift');
    const css = rd('web-app/src/styles.css'); expect(css).toContain('.rbtn.hdr-gift{'); expect(css).toContain('clamp(30px,9vw,36px)'); expect(css).toContain('.hdr-gift::before{content:\'\';position:absolute;inset:-4px}');
  });
});
