import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { creditVerified } from '../server/src/trust';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';

async function mk() {
  const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5, 12); const clans = new ClanService(st, () => t);
  const u = await st.createUser({ username: 'lider1', password: 'x12345678' } as any).catch(() => null) as any;
  return { st, clans, now: () => t, adv: (ms: number) => { t += ms; }, u };
}
describe('V4.3.55 klan adı/arması Altın karşılığı', () => {
  it('yalnız başkan; Altın yoksa reddedilir; ücret düşer; bekleme süresi uygulanır', async () => {
    const x = await mk(); const uid = (x.u as any)?.id ?? 1;
    const c: any = await x.clans.createClan(uid, 'Lider', { name: 'Eski Klan', tag: 'ESK', crest: '01' }); expect(c.id).toBeTruthy();
    expect(await x.clans.rebrand(uid, { name: 'Yeni Klan' })).toEqual({ error: 'insufficient' });
    await x.st.kvPut(`prof:${uid}`, { money: 5_000_000 }); await creditVerified(x.st, uid, 5_000_000, 'rb-1');
    const r: any = await x.clans.rebrand(uid, { name: 'Yeni Klan', tag: 'YNK', crest: '05' }); expect(r.ok).toBe(true); expect(r.cost).toBe(3_000_000); expect(r.fromBank).toBe(3_000_000);
    expect(((await x.st.kvGet(`prof:${uid}`)) as any).money).toBe(2_000_000);
    const nc: any = await x.clans.getClan(c.id); expect(nc).toMatchObject({ name: 'Yeni Klan', tag: 'YNK', crest: '05' });
    expect(await x.clans.rebrand(uid, { crest: '07' })).toEqual({ error: 'rebrand_cooldown' });
    x.adv(8 * 24 * 3600_000); const r2: any = await x.clans.rebrand(uid, { crest: '07' }); expect(r2.cost).toBe(1_000_000);
    x.adv(8 * 24 * 3600_000); expect(await x.clans.rebrand(uid, {})).toEqual({ error: 'no_change' });
  });
  it('başkan olmayan reddedilir; geçersiz ad ve geçersiz arma reddedilir, Altın düşmez', async () => {
    const x = await mk(); const uid = (x.u as any)?.id ?? 1; await x.clans.createClan(uid, 'Lider', { name: 'Klan Bir', tag: 'KLB', crest: '01' }); await x.st.kvPut(`prof:${uid}`, { money: 9_000_000 }); await creditVerified(x.st, uid, 9_000_000, 'rb-2');
    expect(await x.clans.rebrand(uid, { name: '!!' })).toEqual({ error: 'invalid' }); expect(await x.clans.rebrand(uid, { crest: '99' })).toEqual({ error: 'invalid_crest' });
    expect(((await x.st.kvGet(`prof:${uid}`)) as any).money).toBe(9_000_000); expect(await x.clans.rebrand(999, { name: 'Baska Klan' })).toEqual({ error: 'no_clan' });
  });
});
describe('V4.3.55 sohbet sayaç ve kaydırma', () => {
  it('sayaç NPC gizliyken NPC mesajı saymaz; sohbet açılışta ve yeni mesajda alta iner', () => {
    const app = readFileSync('server/src/app.ts', 'utf8'); expect(app).toContain('aiOff && m.sim');
    const ch = readFileSync('web-app/src/screens/chat.tsx', 'utf8'); expect(ch).toContain('onLoadCapture'); expect(ch).toContain('setTimeout(() => { if (stick.current) toBottom(); }, 450)');
    const rt = readFileSync('server/src/clanRoutes.ts', 'utf8'); expect(rt).toContain("'/clan/rebrand'"); expect(rt).toContain('confirm_required');
  });
});
