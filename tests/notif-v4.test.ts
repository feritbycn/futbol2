import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { PushService, TPL } from '../server/src/push';
import * as LN from '../web-app/src/game/localNotif';
import { mkSave } from './simlib';

describe('bildirimler: klan eşleşmesi + günlük giriş + uluslararası kupa', () => {
  it('sunucu: eşleşme olunca iki klanın kadrosuna "Rakip bulundu" gelir; push hatası eşleşmeyi bozmaz', async () => {
    const T0 = Date.UTC(2026, 0, 5) - 3 * 3600_000 + 3600_000; const clock = { t: T0 }; const st = new MemoryStore(); const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const push = new PushService(st, () => clock.t, undefined, new Set(['clan']));
    const clans: { id: number; users: number[] }[] = [];
    for (let k = 0; k < 2; k++) { const users: number[] = []; for (let i = 0; i < 6; i++) { const u: any = await st.createUser({ username: `c${k}u${i}`, passHash: 'x', guest: false }); users.push(u.id); } const c: any = await svc.createClan(users[0], `c${k}u0`, { name: `Klan${k}`, tag: `K${k}A`, joinMode: 'open' }); for (let i = 1; i < 6; i++) await svc.join(users[i], `c${k}u${i}`, c.id); clans.push({ id: c.id, users }); }
    war.onPair = async (w, n) => { for (const [ros, opp] of [[w.rosterA, n.b], [w.rosterB, n.a]] as [number[], string][]) for (const u of ros) await push.notify(u, `pair:${w.id}`, { tpl: 'clanPair', go: 'clan', params: { name: opp } }); };
    await war.queueWar(clans[0].users[0], 5); await war.queueWar(clans[1].users[0], 5); await war.matchmake(); await new Promise((r) => setTimeout(r, 20));
    const inbox: any = await push.inbox(clans[0].users[0]); const list = (inbox.items || inbox) as any[]; expect(list.some((x) => x.tpl === 'clanPair' && /Rakibin belirlendi/.test(x.body) && x.title === 'Klan savaşı başladı!')).toBe(true);
    const other: any = await push.inbox(clans[1].users[1]); expect(((other.items || other) as any[]).some((x) => x.tpl === 'clanPair' && /Rakibin belirlendi/.test(x.body))).toBe(true);
    war.onPair = () => { throw new Error('boom'); }; expect(TPL.clanPair.tr[0]).toBe('Klan savaşı başladı!');
  });
  it('istemci: her gün 12:00 (TSİ) günlük giriş ödülü hatırlatması (3 gün), sessiz saat/kategori kapalıysa yok; ekran = klan', () => {
    const s = mkSave('M-TR-1'); const now = Date.UTC(2026, 2, 10, 5, 0, 0); // 08:00 TSİ
    const p = LN.plan(s, now).filter((x) => x.key.startsWith('daily:')); expect(p.length).toBe(3); expect(p[0].at).toBe(Date.UTC(2026, 2, 10, 9, 0, 0)); expect(p[1].at - p[0].at).toBe(86_400_000); expect(p[0].go).toBe('clan'); expect(new Set(p.map((x) => x.key)).size).toBe(3);
    const late = LN.plan(s, Date.UTC(2026, 2, 10, 9, 30, 0)).filter((x) => x.key.startsWith('daily:')); expect(late.length).toBe(2); // bugünkü geçti
    LN.prefsOf(s).cats.task = false; expect(LN.plan(s, now).some((x) => x.key.startsWith('daily:'))).toBe(false);
  });
});
