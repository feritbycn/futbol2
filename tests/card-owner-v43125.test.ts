import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
const others = () => { const out: string[] = []; for (let i = 0; i < 500 && out.length < 2; i++) { const u = `b${i}`; if (S.poolFor(u) !== S.poolFor('s1')) out.push(u); } return out; };
const mk = () => { let t = 1_700_000_040_000; const st = new MemoryStore() as any; const g = new GlobalMarket(st, () => t, () => 0.5); g.strictCards = true; return { g, st, adv: (ms: number) => { t += ms; } }; };
const L = (g: GlobalMarket, uid: string, p: any, o: any = {}) => g.list(uid, { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000, card: p, kind: 'fixed', hours: 24, ...o } as any);
describe('V4.3.125 Aşama 3: kart sahiplik sicili', () => {
  it('ilk beyanda kart sunucu siciline yazılır (eski kart korunur); aynı sahip yeniden ilan verebilir', async () => {
    const { g } = mk(); const p = rngp(70, 1); expect(((await L(g, 's1', p)) as any).ok).toBe(true); const rec = await g.cardRecord(p.id); expect(rec).toMatchObject({ owner: 's1', ovr0: p.ovr, legacy: true });
  });
  it('başkasının kartını satamaz: kayıtlı sahip dışındaki hesap aynı kartı ilana/hızlı satışa çıkaramaz', async () => {
    const { g } = mk(); const [b1] = others(); const p = rngp(70, 2); await L(g, 's1', p); expect(((await L(g, b1, p)) as any).err).toBe('not_owner');
    const q: any = await g.instantSell(b1, { assetId: p.id, source: 'paid_pack', snap: snapOf(p), card: p } as any); expect(q.ok).toBe(false); expect(['not_owner', 'locked', 'level_locked']).toContain(q.err);
  });
  it('satın alınca sahiplik alıcıya geçer; eski satıcı artık satamaz, alıcı satabilir; geçmiş kaydı tutulur', async () => {
    const { g, adv } = mk(); const [b1] = others(); const p = rngp(72, 3); await L(g, 's1', p); adv(310_000); await g.earn(b1, 5_000_000, 'f1'); const it: any = ((await g.browse(b1, { tab: 'fixed' } as any)) as any).items[0]; expect(((await g.buy(b1, it.id, it.price)) as any).ok).toBe(true);
    const rec = await g.cardRecord(p.id); expect(rec.owner).toBe(b1); expect(rec.hist.length).toBeGreaterThanOrEqual(2); expect(rec.hist[rec.hist.length - 1]).toMatchObject({ ev: 'global', to: b1 });
    expect(((await L(g, 's1', p)) as any).err).toBe('not_owner'); const re: any = await L(g, b1, p); expect(['locked', undefined]).toContain(re.err);
  });
  it('uydurma/değiştirilmiş kart: ad/mevki/kimlik değişirse veya GEN aşırı şişirilirse reddedilir', async () => {
    const { g } = mk(); const p = rngp(60, 4); await L(g, 's1', p); const fake = { ...p, ovr: p.ovr + 40 }; expect(((await L(g, 's1', fake, { snap: snapOf(fake) })) as any).ok).toBe(false);
    const ren = { ...p, name: 'Başka Oyuncu' }; expect(((await L(g, 's1', ren, { snap: snapOf(ren) })) as any).err).toBe('bad_card');
  });
  it('aynı kart ikinci kez ilana çıkamaz (kilit) ve kayıtsız kart beyanı günlük sınırlıdır', async () => {
    const { g } = mk(); const p = rngp(66, 5); expect(((await L(g, 's1', p)) as any).ok).toBe(true); expect(((await L(g, 's1', p)) as any).err).toBe('locked');
    const r: string[] = []; for (let i = 0; i < 27; i++) r.push(await (g as any).cardClaim('x1', rngp(60, 200 + i), 'paid_pack')); expect(r.slice(0, 25).every((x) => x === 'ok')).toBe(true); expect(r[25]).toBe('claim_limit');
  });
});
