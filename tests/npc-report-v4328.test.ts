import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { SocialService } from '../server/src/social';

async function world() {
  const st = new MemoryStore(); let t = Date.UTC(2026, 0, 7, 12); const clans = new ClanService(st, () => t); const svc = new SocialService(st, clans, () => t);
  const u1: any = await st.createUser({ username: 'r1', passHash: 'x', guest: false }); const u2: any = await st.createUser({ username: 'r2', passHash: 'x', guest: false });
  const msgs = [{ id: 1, ts: t - 1000, uid: -7, name: 'Kartal FK', body: 'bu hafta maç çok güzeldi', sim: true }, { id: 2, ts: t - 900, uid: -8, name: 'Aslan FK', body: 'ara 05321234567 yaz', sim: true }, { id: 3, ts: t - 800, uid: 0, name: 'SİSTEM', body: 'x', sys: true }];
  for (const m of msgs) await st.kvPut(`gchat:m:${String(m.id).padStart(10, '0')}`, m);
  const lookup = { global: async () => (await st.kvList('gchat:m:')).map((x: any) => x.value), clan: async () => null };
  const rep = (uid: number, id: number, category = 'abuse', note = '') => svc.reportChat(uid, { channel: 'global', msgId: id, category, note }, lookup as any);
  return { st, svc, u1: u1.id as number, u2: u2.id as number, rep, tick: (ms: number) => { t += ms; } };
}
describe('V4.3.28 otomatik karakter mesajı raporlama', () => {
  it('NPC mesajı raporlanır; durum "İnceleme bekliyor"; sistem mesajı raporlanamaz; aynı mesaj ikinci kez raporlanmaz', async () => {
    const w = await world(); const r: any = await w.rep(w.u1, 1); expect(r.ok).toBe(true);
    const l = await w.svc.myReports(w.u1); expect(l[0].stateTr).toBe('İnceleme bekliyor'); expect(l[0].against).toContain('otomatik karakter');
    expect((await w.rep(w.u1, 1) as any).error).toBe('duplicate'); expect((await w.rep(w.u1, 3) as any).error).toBe('not_reportable');
    const rec = (((await w.st.kvGet('soc:reports')) as any[]) || [])[0]; expect(rec.evidence[0].body).toContain('maç'); expect(rec.by).toBe(w.u1); expect(rec.at || rec.createdAt).toBeTruthy();
  });
  it('ihlal yoksa 10-20 dk sonra sonuç bildirilir (erken değil); gerçek hesap raporu etkilenmez', async () => {
    const w = await world(); await w.rep(w.u1, 1); expect(await w.svc.settleNpc()).toBe(0); w.tick(9 * 60_000); expect(await w.svc.settleNpc()).toBe(0);
    w.tick(11 * 60_000 + 1000); expect(await w.svc.settleNpc()).toBe(1); const l = await w.svc.myReports(w.u1); expect(l[0].state).toBe('no_violation');
    expect(l[0].userMsg).toBe('Rapor incelemen tamamlandı. Mesajda herhangi bir kural ihlali tespit edilmedi.'); expect(await w.svc.settleNpc()).toBe(0); // idempotent
  });
  it('gerçek ihlal (telefon no): sonuç ihlal, mesaj gizlenir, silinmez', async () => {
    const w = await world(); await w.rep(w.u1, 2, 'inappropriate'); w.tick(21 * 60_000); await w.svc.settleNpc(); const l = await w.svc.myReports(w.u1); expect(l[0].state).toBe('violation');
    const m = (await w.st.kvList('gchat:m:')).map((x: any) => x.value).find((x: any) => x.id === 2); expect(m.hidden).toBe(true); expect(m.body).toContain('0532');
  });
  it('belirsiz (diğer + açıklama) yöneticiye düşer; otomatik inceleme kapalıyken manuel; süreler ayarlanır', async () => {
    const w = await world(); await w.rep(w.u1, 1, 'other', 'bence uygunsuz bir ifade'); w.tick(21 * 60_000); await w.svc.settleNpc(); expect((await w.svc.myReports(w.u1))[0].state).toBe('awaiting_staff');
    expect((await w.svc.setNpcCfg({ enabled: true, minMin: 5, maxMin: 3 }, 'a') as any).error).toBe('bad_input'); const ok: any = await w.svc.setNpcCfg({ enabled: false, minMin: 1, maxMin: 2 }, 'a'); expect(ok.cfg.enabled).toBe(false);
    await w.rep(w.u2, 1); expect((await w.svc.myReports(w.u2))[0].state).toBe('awaiting_staff');
  });
});
