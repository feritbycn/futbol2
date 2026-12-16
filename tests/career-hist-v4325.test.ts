import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';

async function world() {
  const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5); const svc = new ClanService(st, () => t); const users: number[] = [];
  for (let i = 0; i < 3; i++) { const u: any = await st.createUser({ username: `ch${i}`, passHash: 'x', guest: false }); users.push(u.id); }
  const c: any = await svc.createClan(users[0], 'ch0', { name: 'KariyerKlan', tag: 'KRY', joinMode: 'open' });
  return { st, svc, users, c, tick: (ms: number) => { t += ms; } };
}
describe('V4.3.25 kariyer geçmişi: klan geçmişi sunucuda kalıcı, ekran gerçek verilerle', () => {
  it('katılma/ayrılma kayıtları; ayrılınca silinmez; savaş katkısı puanı; atılan üye kaydı', async () => {
    const w = await world(); const [l, m1, m2] = w.users; await w.svc.join(m1, 'ch1', w.c.id); await w.svc.join(m2, 'ch2', w.c.id);
    const h0 = await w.svc.myHistory(m1); expect(h0.list.length).toBe(1); expect(h0.list[0]).toMatchObject({ clanId: w.c.id, name: 'KariyerKlan', tag: 'KRY', current: true, leftAt: 0, role: 'member' }); expect(h0.current).toBe(w.c.id);
    await w.svc.bumpUserWeek(m1, 3); await w.svc.bumpUserWeek(m1, 2); expect((await w.svc.myHistory(m1)).list[0].pts).toBe(5);
    w.tick(86_400_000); expect(await w.svc.leave(m1)).toMatchObject({}); const h1 = await w.svc.myHistory(m1); expect(h1.current).toBe(0); expect(h1.list.length).toBe(1); expect(h1.list[0]).toMatchObject({ current: false, reason: 'left', pts: 5 }); expect(h1.list[0].leftAt).toBeGreaterThan(h1.list[0].joinedAt);
    await w.svc.kick(l, m2); const h2 = await w.svc.myHistory(m2); expect(h2.list[0]).toMatchObject({ reason: 'kicked', current: false });
    const h3 = await w.svc.myHistory(l); expect(h3.list[0]).toMatchObject({ role: 'leader', current: true }); // kurucu da kayıtlı
  });
  it('eski üyeler (kayıtsız) ilk bakışta gerçek katılma tarihiyle oluşturulur; kayıt tekrarlanmaz', async () => {
    const w = await world(); const u: any = await w.st.createUser({ username: 'old', passHash: 'x', guest: false }); const cl: any = await w.st.kvGet(`clan:${w.c.id}`); cl.members[u.id] = { userId: u.id, name: 'old', role: 'member', joinedAt: 12345, lastActive: 1 }; await w.st.kvPut(`clan:${w.c.id}`, cl); await w.st.kvPut(`userclan:${u.id}`, w.c.id);
    const a = await w.svc.myHistory(u.id); expect(a.list[0].joinedAt).toBe(12345); const b = await w.svc.myHistory(u.id); expect(b.list.length).toBe(1);
  });
  it('ekran: yeni düzen, gerçek veri alanları, son 3 sezon + Tümünü Gör, sezon detayı, kupa müzesi ve klan kartları', () => {
    const mc = readFileSync('web-app/src/screens/managerCareer.tsx', 'utf8'); for (const k of ['Menajer seviyesi', 'Lig şampiyonluğu', 'Toplam kupa', 'Gol yemeden', 'Gol averajı', 'Maç performansı', 'Tümünü Gör', 'slice(0, 3)', 'Kupa Müzesi', 'Klan geçmişi', '/api/clan/myhistory', 'mcx-pc', 'mcx-bar', "go('cupMuseum')", "go('awards')", 'setSel']) expect(mc).toContain(k);
    expect(mc).not.toMatch(/p\.name|players\.map/); expect(mc).toContain('s.club.name'); expect(mc).toContain('s.managerLevel'); expect(mc).toContain('s.season');
    const css = readFileSync('web-app/src/styles.css', 'utf8'); for (const k of ['.mcx-sg', '.mcx-mid', 'repeat(6,1fr)', '.gw{', '.gl{']) expect(css).toContain(k);
    const rt = readFileSync('server/src/clanRoutes.ts', 'utf8'); expect(rt).toContain('/clan/myhistory');
  });
});
