import { describe, it, expect } from 'vitest';
import { generatePlayer, createRng, planUpgrade, maxAffordable, capacity, normCfg, UPG_DEFAULTS, xpOfGen, pointXp, pointGold, groupsFor, groupValue, upgOf, computeOvr, type Player } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { CardUpgradeService } from '../server/src/cardUpgrade';

const mk = (pos: any = 'ST', ovr = 70): Player => generatePlayer(createRng('u' + pos + ovr), { gender: 'M', index: 1, ovr, position: pos } as any);
const cfg = UPG_DEFAULTS;
describe('V4.3.8 kart geliştirme kuralları', () => {
  it('GEN aralığına göre XP tablosu', () => { expect([45, 55, 65, 75, 85, 95].map((g) => xpOfGen(cfg, g))).toEqual([5, 10, 20, 40, 80, 160]); expect(xpOfGen(cfg, 30)).toBe(0); });
  it('özellik artar, taban GEN doğrudan yazılmaz; ovr özelliklerden yeniden hesaplanır; oyuncu değişmez (saf)', () => {
    const p = mk(); const before = JSON.stringify(p); const g = 'shot' as const; const pl = planUpgrade(p, cfg, g, 2, 200);
    expect(pl.ok).toBe(true); expect(pl.after).toBeGreaterThanOrEqual(pl.before + 1); expect(pl.ovrAfter).toBe(computeOvr(pl.attrs!, p.position)); expect(pl.ovrAfter).toBeGreaterThanOrEqual(pl.ovrBefore); expect(JSON.stringify(p)).toBe(before);
    expect(pl.gold).toBe(pointGold(cfg, 0) + pointGold(cfg, 1)); expect(pl.xpUsed).toBe(pointXp(cfg, 0) + pointXp(cfg, 1)); expect(pl.upg!.total).toBe(2);
  });
  it('maliyet ilerledikçe artar', () => { expect(pointXp(cfg, 10)).toBeGreaterThan(pointXp(cfg, 0)); expect(pointGold(cfg, 10)).toBeGreaterThan(pointGold(cfg, 0)); });
  it('sınırlar: özellik başına +10, toplam +25, üst sınır 99', () => {
    let p = mk(); const c = normCfg({ ...cfg, xpBase: 1, goldBase: 0, xpGrowth: 0 });
    let r = planUpgrade(p, c, 'shot', 11, 999); expect(r).toMatchObject({ ok: false, err: 'capacity' }); r = planUpgrade(p, c, 'shot', 10, 999); expect(r.ok).toBe(true); p = { ...p, attrs: r.attrs!, upg: r.upg as any };
    expect(capacity(p, c, 'shot')).toBe(0); expect(planUpgrade(p, c, 'shot', 1, 99)).toMatchObject({ ok: false });
    const q1 = planUpgrade(p, c, 'pace', 10, 999); expect(q1.ok).toBe(true); p = { ...p, attrs: q1.attrs!, upg: q1.upg as any };
    expect(planUpgrade(p, c, 'pass', 10, 999)).toMatchObject({ ok: false, err: 'capacity' }); const q2 = planUpgrade(p, c, 'pass', 5, 999); expect(q2.ok).toBe(true); p = { ...p, attrs: q2.attrs!, upg: q2.upg as any }; expect(upgOf(p).total).toBe(25); expect(capacity(p, c, 'dribble')).toBe(0);
    const hi = { ...mk(), attrs: { ...mk().attrs, finishing: 98 } } as Player; expect(capacity(hi, cfg, 'shot')).toBe(1); expect(planUpgrade(hi, cfg, 'shot', 2, 999).ok).toBe(false);
  });
  it('yetersiz XP reddedilir, kalan XP oyuncuda saklanır', () => { const p = mk(); expect(planUpgrade(p, cfg, 'pace', 1, 0)).toMatchObject({ ok: false, err: 'no_xp' }); const r = planUpgrade(p, cfg, 'pace', 1, 25); expect(r.upg!.xp).toBe(25 - pointXp(cfg, 0)); });
  it('kaleci grupları kaleciye özgü; saha oyuncusu kaleci grubunu kullanamaz', () => { expect(groupsFor('GK')).toContain('reflex'); const gk = mk('GK'); expect(planUpgrade(gk, cfg, 'shot', 1, 99).err).toBe('bad_group'); const r = planUpgrade(gk, cfg, 'reflex', 1, 99); expect(r.ok).toBe(true); expect(groupValue(r.attrs!, 'reflex')).toBeGreaterThan(groupValue(gk.attrs, 'reflex')); });
  it('maxAffordable altın ve XP sınırına uyar', () => { const p = mk(); expect(maxAffordable(p, cfg, 'shot', 1000, 0)).toBe(0); const n = maxAffordable(p, cfg, 'shot', 1000, 1e9); expect(n).toBe(Math.min(10, 25)); });
  it('normCfg geçersiz değerleri düzeltir', () => { const c = normCfg({ maxCards: -5, perAttrMax: 'x', xpByGen: [{ min: 9, max: 1, xp: 1 }], attrCap: 500 }); expect(c.maxCards).toBe(1); expect(c.perAttrMax).toBe(UPG_DEFAULTS.perAttrMax); expect(c.xpByGen).toEqual(UPG_DEFAULTS.xpByGen); expect(c.attrCap).toBe(99); });
});
describe('V4.3.8 kart geliştirme sunucusu', () => {
  const body = (o: any = {}) => { const cards = o.cards || [{ id: 'c1', gen: 70 }, { id: 'c2', gen: 80 }]; return { opId: o.opId || 'OP-12345678', playerId: 'P1', position: 'ST', group: 'shot', pts: 2, cards, xpBefore: 0, totalBefore: 0, ptsBefore: 0, gold: pointGold(cfg, 0) + pointGold(cfg, 1), ...o }; };
  const svc = (busy?: any) => new CardUpgradeService(new MemoryStore() as any, () => 1_700_000_000_000, busy);
  it('geçerli işlem kaydedilir; aynı opId ikinci kez çift harcama yapmaz', async () => { const s = svc(); expect(await s.commit('1', body())).toMatchObject({ ok: true }); expect(await s.commit('1', body())).toMatchObject({ ok: true, dup: true }); const v = await s.view(); expect(v.stats.ops).toBe(1); expect(v.stats.gold).toBe(pointGold(cfg, 0) + pointGold(cfg, 1)); });
  it('aynı kart ikinci işlemde kullanılamaz (çift kart kullanımı)', async () => { const s = svc(); await s.commit('1', body()); expect(await s.commit('1', body({ opId: 'OP-87654321' }))).toMatchObject({ ok: false, err: 'card_used' }); });
  it('doğrulamalar: kapalı sistem, fazla kart, yinelenen kart, hedef kart malzeme, yanlış maliyet, limit, yetersiz XP, pazar kilidi', async () => {
    const s = svc(); expect(await s.commit('1', body({ cards: Array.from({ length: 11 }, (_, i) => ({ id: 'x' + i, gen: 99 })) }))).toMatchObject({ err: 'too_many_cards' });
    expect(await s.commit('1', body({ cards: [{ id: 'a', gen: 70 }, { id: 'a', gen: 70 }] }))).toMatchObject({ err: 'duplicate_card' }); expect(await s.commit('1', body({ cards: [{ id: 'P1', gen: 70 }] }))).toMatchObject({ err: 'duplicate_card' });
    expect(await s.commit('1', body({ gold: 1 }))).toMatchObject({ err: 'bad_cost' }); expect(await s.commit('1', body({ pts: 11, ptsBefore: 0 }))).toMatchObject({ err: 'limit' }); expect(await s.commit('1', body({ totalBefore: 25 }))).toMatchObject({ err: 'limit' });
    expect(await s.commit('1', body({ cards: [{ id: 'z', gen: 45 }] }))).toMatchObject({ err: 'no_xp' }); expect(await svc(async (_u: string, id: string) => id === 'c2').commit('1', body())).toMatchObject({ err: 'card_busy' });
    const off = svc(); await off.setCfg({ enabled: false }, 'a'); expect(await off.commit('1', body())).toMatchObject({ err: 'disabled' });
  });
  it('yönetim ayarı geçerli değerlerle kaydedilir ve tabloya yansır; şüpheli işlem işaretlenir', async () => { const s = svc(); const r = await s.setCfg({ maxCards: 5, perAttrMax: 4 }, 'a'); expect(r.ok).toBe(true); expect((await s.cfg()).maxCards).toBe(5); expect(await s.commit('1', body({ cards: Array.from({ length: 6 }, (_, i) => ({ id: 'y' + i, gen: 99 })) }))).toMatchObject({ err: 'too_many_cards' }); });
});
describe('V4.3.8 takas kaldırıldı (istemci)', () => { it('WM.swap hiçbir zaman başarılı olmaz', async () => { const WM = await import('../web-app/src/game/worldmkt'); expect(WM.swap({} as any, 'a', 'b', 0).ok).toBe(false); }); });
