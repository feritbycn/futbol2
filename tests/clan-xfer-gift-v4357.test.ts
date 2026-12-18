import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { PlayerOps } from '../server/src/adminOps';
import { ClanService } from '../server/src/clan';

async function mk() {
  const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5, 12); const now = () => t; const clans = new ClanService(st, now); const ops = new PlayerOps(st, now);
  ops.clanHook = (f, to, by, rs, nm) => clans.adminTransferMembership(by, f, to, nm, rs);
  const u = async (n: string) => (await st.createUser({ username: n, passHash: 'x' } as any) as any).id as number;
  return { st, clans, ops, a: await u('Eski'), b: await u('Yeni'), c: await u('Uye'), adv: (ms: number) => { t += ms; } };
}
describe('V4.3.57 profil taşımada klan başkanlığı', () => {
  it('kaynak başkansa hedef başkan olur; kaynak klandan çıkar; önceki klan bilgisi kayıtta durur', async () => {
    const x = await mk(); const cl: any = await x.clans.createClan(x.a, 'Eski', { name: 'Eski Klan', tag: 'ESK', crest: '01' }); expect(cl.id).toBeTruthy();
    const r: any = await x.ops.transfer(x.a, x.b, 'telefon değişti', 'adm', true); expect(r.ok).toBe(true); expect(r.moved.join(' ')).toContain('başkanlık');
    const c: any = await x.clans.getClan(cl.id); expect(c.leaderId).toBe(x.b); expect(c.members[x.b].role).toBe('leader'); expect(c.members[x.a]).toBeUndefined(); expect(await x.clans.clanIdOf(x.a)).toBeUndefined(); expect(await x.clans.clanIdOf(x.b)).toBe(cl.id);
    const rec: any = (await x.ops.transfers())[0]; expect(rec.clan).toMatchObject({ name: 'Eski Klan', tag: 'ESK', level: 1, wasLeader: true, moved: true }); expect(rec.fromName).toBe('Eski'); expect(rec.toName).toBe('Yeni'); expect(rec.moved.join(' ')).toContain('KISMİ');
  });
  it('hedef başka klandaysa klana dokunulmaz ve bu açıkça yazılır; klansız kaynakta klan alanı yok', async () => {
    const x = await mk(); const c1: any = await x.clans.createClan(x.a, 'Eski', { name: 'Klan A', tag: 'KLA', crest: '01' }); await x.clans.createClan(x.b, 'Yeni', { name: 'Klan B', tag: 'KLB', crest: '02' });
    const r: any = await x.ops.transfer(x.a, x.b, 'deneme', 'adm', true); expect(r.moved.join(' ')).toContain('aktarılamadı'); expect(((await x.clans.getClan(c1.id)) as any).leaderId).toBe(x.a);
    const r2: any = await x.ops.transfer(x.c, x.b, 'klansız', 'adm', true); expect(r2.ok).toBe(true); expect((await x.ops.transfers())[0].clan).toBeUndefined();
  });
});
describe('V4.3.57 hediye bildirimi ve arayüz', () => {
  it('hediye uyarısı hediyeyi otomatik teslim alır (tekrar bildirim ve Altın eksikliği biter)', () => {
    const a = readFileSync('web-app/src/ui/AlertHost.tsx', 'utf8'); expect(a).toContain("'/api/promo/claim'"); expect(a).toContain('applyRewards'); expect(a).toContain('giftBusy');
    const c = readFileSync('admin-panel/console.html', 'utf8'); expect(c).toContain('Önceki klan');
  });
});
