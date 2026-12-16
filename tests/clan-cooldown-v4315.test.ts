import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
const MIN = 60_000;
async function w() {
  const st = new MemoryStore(); const clock = { t: Date.UTC(2026, 2, 3, 12) }; const svc = new ClanService(st, () => clock.t); const us: number[] = [];
  for (let i = 0; i < 4; i++) us.push(((await st.createUser({ username: `cd${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], 'cd0', { name: 'Klan A', tag: 'KA', joinMode: 'open' }); await svc.join(us[1], 'cd1', c.id); await svc.join(us[2], 'cd2', c.id);
  const c2: any = await svc.createClan(us[3], 'cd3', { name: 'Klan B', tag: 'KB', joinMode: 'open' });
  return { st, svc, clock, us, c, c2 };
}
describe('V4.3.15 Aşama 25 — klan değiştirme bekleme süresi', () => {
  it('gönüllü ayrılış 60 dk başlatır: katılma/kurma/eski klana dönüş engellenir; süre dolunca serbest', async () => {
    const x = await w(); expect(await x.svc.leave(x.us[1])).toEqual({ ok: true }); const i = await x.svc.cdInfo(x.us[1]); expect(i.active).toBe(true); expect(i.leftMs).toBe(60 * MIN);
    expect(await x.svc.join(x.us[1], 'cd1', x.c2.id)).toEqual({ error: 'switch_cooldown' }); expect(await x.svc.join(x.us[1], 'cd1', x.c.id)).toEqual({ error: 'switch_cooldown' });
    expect(await x.svc.createClan(x.us[1], 'cd1', { name: 'Yeni Klan', tag: 'YK', joinMode: 'open' })).toEqual({ error: 'switch_cooldown' });
    x.clock.t += 42 * MIN; expect((await x.svc.cdInfo(x.us[1])).leftMs).toBe(18 * MIN); expect(await x.svc.join(x.us[1], 'cd1', x.c2.id)).toEqual({ error: 'switch_cooldown' });
    x.clock.t += 18 * MIN; expect((await x.svc.cdInfo(x.us[1])).active).toBe(false); expect((await x.svc.join(x.us[1], 'cd1', x.c2.id) as any).status).toBe('joined');
  });
  it('liderce çıkarılan oyuncuya ceza yok; bitişte bildirim tek sefer', async () => {
    const x = await w(); expect(await x.svc.kick(x.us[0], x.us[2])).toEqual({ ok: true }); expect((await x.svc.cdInfo(x.us[2])).active).toBe(false);
    await x.svc.leave(x.us[1]); const sent: number[] = []; expect(await x.svc.cdTick(async (u) => { sent.push(u); })).toBe(0); x.clock.t += 61 * MIN;
    expect(await x.svc.cdTick(async (u) => { sent.push(u); })).toBe(1); expect(await x.svc.cdTick(async (u) => { sent.push(u); })).toBe(0); expect(sent).toEqual([x.us[1]]);
  });
  it('admin: kapatma, süre değiştirme ve oyuncu beklemesini kaldırma', async () => {
    const x = await w(); expect((await x.svc.cdSetCfg({ minutes: 0 }, 'a') as any).error).toBe('invalid'); await x.svc.cdSetCfg({ minutes: 30 }, 'a'); await x.svc.leave(x.us[1]); expect((await x.svc.cdInfo(x.us[1])).leftMs).toBe(30 * MIN);
    expect(await x.svc.cdClear(x.us[1])).toBe(true); expect((await x.svc.cdInfo(x.us[1])).active).toBe(false);
    await x.svc.join(x.us[1], 'cd1', x.c.id); await x.svc.cdSetCfg({ enabled: false }, 'a'); await x.svc.leave(x.us[1]); expect((await x.svc.cdInfo(x.us[1])).active).toBe(false);
  });
  it('arayüz ve sunucu bağlantıları; bildirim tekrarı ve sayaç düzeltmeleri', () => {
    const R = (p: string) => readFileSync(p, 'utf8'); const v = R('web-app/src/screens/clanv2.tsx');
    expect(v).toContain('Klandan ayrılmak istediğine emin misin? Ayrıldıktan sonra 1 saat boyunca herhangi bir klana katılamaz veya yeni klan kuramazsın.'); expect(v).toContain("ok: 'Klandan Ayrıl'");
    expect(R('web-app/src/game/clanCooldown.tsx')).toContain('Tekrar başvurabilirsin'); expect(R('web-app/src/game/clanCooldown.tsx')).toContain('performance.now');
    expect(R('server/src/push.ts')).toContain('Klan değiştirme bekleme süren sona erdi. Artık yeni bir klana katılabilirsin!');
    expect(R('web-app/src/game/alerts.ts')).toContain("a.key.startsWith('srv:')"); expect(R('server/src/app.ts')).toMatch(/\/api\/chat\/unread[\s\S]{0,700}convTick/);
    expect(R('admin-panel/index.html')).toContain('async clancd(el)');
  });
});
