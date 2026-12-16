import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { CareerService } from '../server/src/career';
import * as CT from '../web-app/src/game/careerTime';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const T = Date.UTC(2026, 0, 10, 12);
describe('V4.3.34 seviye bazlı ücretsiz tarih atlama', () => {
  it('sunucu: 1-4 sınırsız, 5-7 günlük 5, 8+ günlük 3 (seviye sunucu kaydından)', async () => {
    const ms = new MemoryStore(); const svc = new CareerService(ms, () => T);
    for (const [lv, max, unl] of [[1, 999999, true], [4, 999999, true], [5, 5, false], [7, 5, false], [8, 3, false], [30, 3, false]] as const) {
      await ms.kvPut('level:9', lv); await ms.kvPut('cjump:9', undefined as any); const st = await svc.state(9); expect(st.jumps.max).toBe(max); expect(!!st.jumps.unlimited).toBe(unl);
    }
    await ms.kvPut('level:9', 3); for (let i = 0; i < 20; i++) expect(await svc.jump(9, `key-${i}-abcd`)).toMatchObject({ ok: true }); expect((await svc.state(9)).jumps.left).toBeGreaterThan(100);
    await ms.kvPut('level:9', 6); await ms.kvPut('cjump:9', undefined as any); for (let i = 0; i < 5; i++) expect(await svc.jump(9, `lv6-${i}-abcd`)).toMatchObject({ ok: true }); expect(await svc.jump(9, 'lv6-x-abcd')).toMatchObject({ error: 'no_jumps_left' });
    await ms.kvPut('level:9', 8); expect((await svc.state(9)).jumps.left).toBe(0); // seviye atlayınca o günün kullanılan hakkı korunur
  });
  it('yönetici sınırları değiştirir', async () => {
    const ms = new MemoryStore(); const svc = new CareerService(ms, () => T); await svc.setCfg({ unlimitedUntil: 2, midUntil: 10, midJumps: 7 }); await ms.kvPut('level:9', 3);
    expect((await svc.state(9)).jumps).toMatchObject({ max: 7, unlimited: false }); await ms.kvPut('level:9', 2); expect((await svc.state(9)).jumps.unlimited).toBe(true);
  });
  it('yerel yedek: seviye kademeleri', () => { const s: any = { managerLevel: 2 }; expect(CT.capOf(s).unlimited).toBe(true); s.managerLevel = 5; expect(CT.capOf(s)).toMatchObject({ unlimited: false, max: 5 }); s.managerLevel = 9; expect(CT.capOf(s).max).toBe(3); });
  it('arayüz: 1-4. seviyede sayaç/etiket yok; yalnız "Maç Tarihine Git"; devam eden maçta atlama engelli; admin alanları', () => {
    const m = rd('web-app/src/screens/matchTimeCard.tsx'); expect(m).toContain("unl ? L('Maç Tarihine Git'"); expect(m).toContain('{!unl && <span><small>'); expect(m).toContain("status === 'IN_PROGRESS') return { ok: false, err: 'in_progress' }"); expect(m).not.toMatch(/∞|sonsuz/i);
    const a = rd('admin-panel/index.html'); for (const k of ['unlimitedUntil', 'midUntil', 'midJumps']) expect(a).toContain(k);
  });
});
