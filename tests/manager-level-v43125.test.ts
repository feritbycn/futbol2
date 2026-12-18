import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { levelOf } from '../server/src/levelSource';

const mk = () => { let t = Date.UTC(2026, 0, 5, 12); const st = new MemoryStore(); const svc = new ClanService(st, () => t); return { st, svc, day: () => { t += 86_400_000; } }; };
describe('V4.3.125 Aşama 8: yönetici seviyesi tek kaynak', () => {
  it('aynı XP bildirimini tekrar tekrar göndermek XP’yi çoğaltmaz (idempotent, mutlak toplam)', async () => {
    const { svc, st } = mk(); const a = await svc.syncLevel(1, 3, 10); for (let i = 0; i < 20; i++) await svc.syncLevel(1, 3, 10);
    const m: any = await st.kvGet('mxp:1'); expect(m.accepted).toBe(a.accepted); expect(await levelOf(st, 1)).toBe(a.level);
  });
  it('eşzamanlı 30 bildirim de tek sayım: sonuç tek bildirimle aynı', async () => {
    const { svc, st } = mk(); await Promise.all(Array.from({ length: 30 }, () => svc.syncLevel(2, 4, 5))); const one = mk(); await one.svc.syncLevel(2, 4, 5);
    expect(((await st.kvGet('mxp:2')) as any).accepted).toBe(((await one.st.kvGet('mxp:2')) as any).accepted);
  });
  it('tutarsız (seviye, xp) çifti: şişirilmiş XP bir üst seviyeyi aşamaz; günlük tavan uygulanır; seviye geri düşmez', async () => {
    const { svc, st, day } = mk(); const r = await svc.syncLevel(3, 1, 9_000_000); expect(r.accepted).toBeLessThan(S.totalXpToReach(2));
    const big = await svc.syncLevel(3, 200, 0); expect(big.gained).toBeLessThanOrEqual(await (async () => (await (svc as any).cfg()).levelSyncDaily)()); expect(big.level).toBeLessThan(200);
    day(); const before = await levelOf(st, 3); await svc.syncLevel(3, 1, 0); expect(await levelOf(st, 3)).toBeGreaterThanOrEqual(before);
  });
  it('seviye kaynağı: istemcinin profil seviyesi/eski managerLevel alanı dikkate alınmaz; level yoksa mxp’den türetilir', async () => {
    const st = new MemoryStore(); const u: any = await st.createUser({ username: 'x', passHash: 'h', guest: false, managerLevel: 150 } as any); await st.kvPut(`prof:${u.id}`, { level: 99 });
    expect(await levelOf(st, u.id)).toBe(1); await st.kvPut(`mxp:${u.id}`, { accepted: S.totalXpToReach(7) }); expect(await levelOf(st, u.id)).toBe(7); await st.kvPut(`level:${u.id}`, 9); expect(await levelOf(st, u.id)).toBe(9);
  });
});
