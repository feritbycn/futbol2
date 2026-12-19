import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { PlayerOps } from '../server/src/adminOps';
import { MemoryStore } from '../server/src/store';
import { verifyEarn } from '../server/src/earnCaps';
const mkCard = (ovr: number, i = 0) => S.generatePlayer(S.createRng('c' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
describe('V4.3.131 Aşama 1-2: kazanç doğrulama ve kart sahipliği', () => {
  it('verifyEarn: tanınmayan kategori 0; tanınan kategori eşitleme/gün sınırına kadar; günlük sayaç birikir', async () => {
    const st = new MemoryStore() as any; const t = 1_700_000_000_000;
    let v = await verifyEarn(st, 1, { admin: 9e9, hack: 1, cheat: 5e6 }, t); expect(v.accepted).toBe(0); expect(v.rejected.length).toBe(3);
    v = await verifyEarn(st, 1, { match: 500_000 }, t); expect(v.accepted).toBe(500_000);
    v = await verifyEarn(st, 1, { match: 5_000_000 }, t); expect(v.accepted).toBeLessThanOrEqual(600_000); expect(v.rejected[0].why).toContain('sınır');
    v = await verifyEarn(st, 1, { match: 5_000_000 }, t + 86_400_000); expect(v.accepted).toBeGreaterThan(0); // ertesi sunucu günü
    expect((await verifyEarn(st, 2, { match: 100 }, t)).accepted).toBe(100); // hesaplar bağımsız
  });
  it('sunucu sicilinde olmayan uydurma kart: ilk satış girişimi beklemeye alınır, gerekçeli şüpheli kaydı düşer; yüksek GEN yönetici onayı olmadan listelenemez', async () => {
    const st = new MemoryStore() as any; let t = 1_700_000_040_000; const gm: any = new GlobalMarket(st, () => t, () => 0.5); gm.legacyCfg = { perDay: 5, lifetime: 60, holdMs: 24 * 3_600_000, highOvr: 88 };
    const c = mkCard(80, 1); const o = { assetId: c.id, source: 'paid_pack', snap: snapOf(c), price: 100_000_000, card: c, kind: 'fixed', hours: 24 } as any;
    const r1: any = await gm.list('7', o); expect(r1.ok).toBe(false); expect(r1.err).toBe('claim_hold');
    expect((await st.kvList('susp:')).map((x: any) => x.value.kind)).toContain('legacy_card_claim');
    t += 25 * 3_600_000; const r2: any = await gm.list('7', o); expect(r2.err).not.toBe('claim_hold');
    const hi = mkCard(92, 2); expect(await gm.cardClaim('7', hi, 'paid_pack')).toBe('claim_hold'); t += 48 * 3_600_000; expect(await gm.cardClaim('7', hi, 'paid_pack')).toBe('claim_hold'); // yönetici onayı olmadan açılmaz
    await st.kvUpdate(`cardreg:${hi.id}`, (r: any) => ({ ...r, review: 'cleared' })); expect(await gm.cardClaim('7', hi, 'paid_pack')).toBe('ok'); expect(await gm.cardClaim('8', hi, 'paid_pack')).toBe('not_owner');
    const other: any = await gm.list('8', o); expect(['not_owner', 'bad_card', 'claim_hold']).toContain(other.err); // başkasının kartı satılamaz
  });
});
