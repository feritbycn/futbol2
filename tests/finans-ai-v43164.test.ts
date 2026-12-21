import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AiHire, isHireUid, HIRE_DEFAULTS } from '../server/src/aiHire';

const DAY = 86_400_000, H = 3_600_000;
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000;
async function world(sizes: number[]) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const hire = new AiHire(st, svc, () => clock.t); war.hire = hire; svc.seats = (id) => hire.seats(id); hire.busy = (cid) => war.busyOf(cid);
  const sent: any[] = []; hire.notify = async (u, key, tpl, text) => { sent.push({ u, key, tpl, text }); };
  const clans: { id: number; users: number[] }[] = [];
  for (const [k, n] of sizes.entries()) { const users: number[] = []; for (let i = 0; i < n; i++) { const u: any = await st.createUser({ username: `h${k}u${i}`, passHash: 'x', guest: false }); users.push(u.id); } const c: any = await svc.createClan(users[0], `h${k}u0`, { name: `HKlan${k}`, tag: `H${k}A`, joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(users[i], `h${k}u${i}`, c.id); clans.push({ id: c.id, users }); }
  const fund = async (id: number, v: number) => { const c = await st.kvGet(`clan:${id}`); c.balance = v; await st.kvPut(`clan:${id}`, c); };
  const bal = async (id: number) => (await st.kvGet(`clan:${id}`)).balance as number;
  const lvl = async (id: number, l: number) => { const c = await st.kvGet(`clan:${id}`); c.centerLevel = l; await st.kvPut(`clan:${id}`, c); };
  return { st, svc, war, hire, clock, clans, sent, fund, bal, lvl };
}
describe('V4.3.164 Finans Merkezi: yapay zekâ takımları maaş/ödeme', () => {
  it('ücretsiz takım: maaş 0, tarih yok, durum "free"; ücretli takım: bakiye/eksik/sonraki ödeme gerçek; işlem no ödeme geçmişinde', async () => {
    const w = await world([1]); const l = w.clans[0].users[0]; const cid = w.clans[0].id; await w.lvl(cid, 10); await w.fund(cid, 1_000_000); const cat = await w.hire.catalog();
    const free = cat.find((t) => t.tier === 'start')!; const mid = cat.find((t) => t.tier === 'mid')!;
    expect(((await w.hire.hire(l, free.n, true)) as any).ok).toBe(true); expect(((await w.hire.hire(l, mid.n, true)) as any).ok).toBe(true);
    let f: any = await w.hire.finance(l); const fr = f.rows.find((r: any) => r.free); expect(fr).toMatchObject({ weekly: 0, nextDue: 0, lastPaid: 0, state: 'free' }); const pr = f.rows.find((r: any) => !r.free); expect(pr.state).toBe('paid'); expect(pr.nextDue).toBeGreaterThan(w.clock.t);
    expect(f.nextAmount).toBe(pr.weekly); expect(f.balance).toMatchObject({ enough: true, shortfall: 0 }); expect(f.balance.afterNext).toBe(f.treasury - pr.weekly); expect(f.totalPeriod).toBe('all');
    const first = f.history.find((h: any) => h.kind === 'first'); expect(first.tx).toMatch(/^K\d+-\d+$/);
    await w.fund(cid, 10); w.clock.t += 8 * DAY; await w.hire.tick(); f = await w.hire.finance(l);
    expect(f.rows.find((r: any) => !r.free).state).toBe('insufficient'); expect(f.balance.enough).toBe(false); expect(f.balance.shortfall).toBe(pr.weekly - 10); expect(f.history[0]).toMatchObject({ ok: false, kind: 'failed' });
  });
  it('aynı dönem iki kez tahsil edilmez: tekrarlı tick ve eşzamanlı ödeme denemeleri tek kesinti', async () => {
    const w = await world([1]); const l = w.clans[0].users[0]; const cid = w.clans[0].id; await w.lvl(cid, 10); await w.fund(cid, 1_000_000); const mid = (await w.hire.catalog()).find((t) => t.tier === 'mid')!;
    await w.hire.hire(l, mid.n, true); const after = await w.bal(cid); w.clock.t += 8 * DAY; await Promise.all([w.hire.tick(), w.hire.tick(), w.hire.tick()]); await w.hire.tick();
    const f: any = await w.hire.finance(l); const weekly = f.rows.find((r: any) => !r.free).weekly; expect(await w.bal(cid)).toBe(after - weekly); expect(f.history.filter((h: any) => h.kind === 'weekly' && h.ok).length).toBe(1);
  });
  it('arayüz: dört kart, ödeme yöntemi şeridi, tablo ve düğmeler; sabit örnek sayılar yok', () => {
    const c = require('node:fs').readFileSync(new URL('../web-app/src/screens/clanAiHire.tsx', import.meta.url), 'utf8');
    for (const x of ['Yapay zekâ takımları – maaş ve ödeme', 'Haftalık maaş gideri', 'Sonraki ödeme', 'Toplam ödenen', 'Ödeme yöntemi', 'Ödeme için bakiye yeterli', 'Bakiye yetersiz', 'Ödeme bekliyor', 'Ücretsiz', 'Kasa hareketleri', 'Ödeme geçmişi']) expect(c).toContain(x);
    expect(c).not.toContain('282.148'); expect(c).not.toMatch(/9\.000 Altın/);
  });
});
