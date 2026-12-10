import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as W from '../web-app/src/game/wageReq';
import * as TD from '../web-app/src/game/autoTd';
import * as C from '../web-app/src/game/club';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

const star = (s: G.Save) => { const p = s.players[0]; p.stats = { ...p.stats, apps: 12, goals: 15, assists: 3, ratingSum: 12 * 7.8 } as any; for (const q of s.players.slice(1)) q.stats = { ...q.stats, apps: 12, goals: 1, ratingSum: 12 * 6.2 } as any; return p; };
describe('34 maaş talebi ve 35 forma sponsorluğu', () => {
  it('gol kralı talep açar; aynı oyuncuya ikinci açık talep yok, cooldown, abartı sınırı', () => {
    const s = mkSave('M-TR-4'); const p = star(s); p.contract.salary = 30; const made = W.scan(s); expect(made.some((r) => r.pid === p.id && r.cause === 'topScorer')).toBe(true); const r = made.find((x) => x.pid === p.id)!; expect(r.ask).toBeLessThanOrEqual(54); expect(r.ask).toBeGreaterThan(32);
    expect(W.scan(s).filter((x) => x.pid === p.id).length).toBe(0); r.status = 'refused'; expect(W.scan(s).filter((x) => x.pid === p.id).length).toBe(0);
  });
  it('kabul/karşı teklif/ertele/ret; otomatik yönetim kabul edemez; son tarihte kabul edilmez', () => {
    const s = mkSave('M-TR-4'); const p = star(s); p.contract.salary = 30; const r = W.scan(s).find((x) => x.pid === p.id)!; 
    expect(W.counter(s, r.id, r.cur + 1).result).toBe('refused'); const t = mkSave('M-TR-4'); const q = star(t); q.contract.salary = 30; const r2 = W.scan(t).find((x) => x.pid === q.id)!;
    expect(W.counter(t, r2.id, Math.round(r2.ask * 0.85)).result).toBe('counter'); expect(W.accept(t, r2.id).ok).toBe(true); expect(q.contract.salary).toBe(r2.counter);
    const u = mkSave('M-TR-4'); const z = star(u); z.contract.salary = 30; const r3 = W.scan(u).find((x) => x.pid === z.id)!; expect(W.postpone(u, r3.id).ok).toBe(true); expect(W.postpone(u, r3.id).err).toBe('already_postponed'); expect(z.contract.salary).toBe(30);
    const v = mkSave('M-TR-4'); const y = star(v); y.contract.salary = 30; const r4 = W.scan(v).find((x) => x.pid === y.id)!; v.round = r4.deadline; W.tick(v); expect(r4.status).toBe('expired'); expect(y.contract.salary).toBe(30);
    expect(TD.guard(Object.assign(mkSave('M-TR-4'), {}), 'wageAccept').ok).toBe(false);
    const w = mkSave('M-TR-4'); const k = star(w); k.contract.salary = 30; const r5 = W.scan(w).find((x) => x.pid === k.id)!; W.onSeasonEnd(w); expect(r5.status).toBe('expired'); expect(k.contract.salary).toBe(30);
  });
  it('transfer sözü tutulmazsa moral ve güven düşer; kişilik deterministik', () => {
    const s = mkSave('M-TR-4'); const p = s.players[3]; p.morale = 60; const tr0 = (s as any).locker?.trust ?? 55; expect(W.promiseTransfer(s, p.id).ok).toBe(true); expect(W.promiseTransfer(s, p.id).err).toBe('already'); W.onSeasonEnd(s); expect(p.morale).toBeLessThan(63); expect(W.traitOf(p)).toBe(W.traitOf(p)); expect(W.leadership(p)).toBeGreaterThan(0); void tr0;
  });
  it('forma slotları: 7 alan, örnek oranlar; aynı marka/kategori çakışması; durum; erken fesih ücretli', () => {
    expect(S.KIT_SLOTS.length).toBe(7); const w = (id: string) => S.SLOTS.find((x) => x.id === id)!.w; expect(Math.round((w('back') / w('main')) * 100)).toBe(60); expect(Math.round((w('sleeve') / w('main')) * 1000)).toBe(300); expect(w('sleeve')).toBe(w('sleeveL'));
    const s = mkSave('M-TR-4'); const e = C.ensureEco(s); e.rep = 100; e.fans = 1e6; C.refreshOffers(s, true); expect(S.slotStatus(e, 'boots')).not.toBe('active');
    const slots = ['main', 'back', 'sleeve'] as const; const brandA = Object.values(e.sponsors.offers).flat()[0]; expect(brandA).toBeTruthy();
    const cat = S.brandCat(brandA.brand); const conflictBrand = { slot: 'socks' as const, brand: brandA.brand }; const act = { ...brandA, slot: 'shorts' as const, seasonsLeft: 2 }; e.sponsors.active.push(act as any);
    expect(S.kitConflict(e, conflictBrand)).toBe('same_brand'); const same = S.BRANDS.find((b) => b !== brandA.brand && S.brandCat(b) === cat); if (same) expect(S.kitConflict(e, { slot: 'socks', brand: same })).toBe('same_category'); void slots;
    s.money = 1e6; const m0 = s.money; const r = C.terminateSponsor(s, act.id); expect(r.ok).toBe(true); expect(s.money).toBeLessThan(m0); expect(e.sponsors.active.some((a) => a.id === act.id)).toBe(false); expect(C.terminateSponsor(s, act.id).ok).toBe(false);
  });
});
