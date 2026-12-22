import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AiHire } from '../server/src/aiHire';
import { AutoWar } from '../server/src/autoWar';
import { createApp } from '../server/src/app';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000; const MIN = 60_000;
const op = () => 'op' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
async function world(n: number) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const hire = new AiHire(st, svc, () => clock.t); war.hire = hire; svc.seats = (id) => hire.seats(id); hire.busy = (c) => war.busyOf(c); war.sims = { list: async () => [] };
  const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `kp${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], 'kp0', { name: 'Kadro Klan', tag: 'KDR', joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(us[i], `kp${i}`, c.id);
  const assign = async (l: number[]) => { for (const u of l) expect((await war.setPriority(us[0], u, true) as any).ok).toBe(true); };
  const rosters = async () => ((await st.kvGet(`warclan:${c.id}`)) as any)?.queues?.map((q: any) => q.roster as number[]) ?? [];
  const hireAi = async (count: number) => { const d = await st.kvGet(`clan:${c.id}`); d.balance = 10_000_000; d.centerLevel = 20; await st.kvPut(`clan:${c.id}`, d); const out: number[] = []; for (const t of (await hire.catalog()).filter((x) => x.tier === 'start')) { if (out.length >= count) break; const r: any = await hire.hire(us[0], t.n, true); if (r.ok) out.push(r.hire.uid); else throw new Error(r.error); } return out; };
  return { st, clock, svc, war, hire, us, cid: c.id as number, assign, rosters, hireAi };
}
const has = (roster: number[], l: number[]) => l.every((u) => roster.includes(u));

describe('V4.3.200 öncelikli savaş kadrosu: gerçek eşleştirme kadrosuna yansır', () => {
  it('3 atanmış + 5 atanmamış: ekipte 3 atanmış + 2 diğer, 3 üye bekler', async () => {
    const w = await world(8); const pr = w.us.slice(5); await w.assign(pr); const r: any = await w.war.findWars(w.us[0]); expect(r.teams.length).toBe(1); expect(r.waiting).toBe(3); const [t] = await w.rosters(); expect(t.length).toBe(5); expect(has(t, pr)).toBe(true); expect(t.slice(0, 3).sort()).toEqual([...pr].sort());
  });
  it('5 + 5: iki ekip, ilki atanmışlar', async () => {
    const w = await world(10); const pr = w.us.slice(5); await w.assign(pr); await w.war.findWars(w.us[0]); const t = await w.rosters(); expect(t.length).toBe(2); expect([...t[0]].sort()).toEqual([...pr].sort()); expect(new Set(t.flat()).size).toBe(10);
  });
  it('7 atanmış + 3: ilk ekip 5 atanmış, ikinci ekip kalan 2 atanmış + 3 diğer', async () => {
    const w = await world(10); const pr = w.us.slice(3); await w.assign(pr); await w.war.findWars(w.us[0]); const t = await w.rosters(); expect(t.length).toBe(2); expect(t[0].every((u: number) => pr.includes(u))).toBe(true); expect(t[1].filter((u: number) => pr.includes(u)).length).toBe(2);
  });
  it('atama yoksa sistem aynen çalışır (güce/kimliğe göre sıra)', async () => {
    const a = await world(8); await a.war.findWars(a.us[0]); const b = await world(8); await b.assign([b.us[7]]); await b.war.setPriority(b.us[0], b.us[7], false); await b.war.findWars(b.us[0]); const idx = async (x: any) => (await x.rosters())[0].map((u: number) => x.us.indexOf(u)); expect(await idx(b)).toEqual(await idx(a));
  });
  it('yetki, başkanın kendisi, kalıcılık, çıkarma üyeliği bitirmez, ayrılıp dönen atanmış sayılmaz', async () => {
    const w = await world(6); expect(await w.war.setPriority(w.us[1], w.us[2], true)).toMatchObject({ error: 'forbidden' }); expect(await w.war.setPriority(w.us[0], 999999, true)).toMatchObject({ error: 'not_member' });
    await w.assign([w.us[0], w.us[3]]);
    const again = new WarService(new ClanService(w.st, () => w.clock.t), w.st, () => w.clock.t); again.hire = w.hire; expect(((await again.priorityOf(w.us[0])) as any).ids.sort()).toEqual([w.us[0], w.us[3]].sort()); // yeniden başlatma
    await w.war.setPriority(w.us[0], w.us[3], false); expect((await w.svc.getClan(w.cid))!.members[w.us[3]]).toBeTruthy(); expect(((await w.war.priorityOf(w.us[2])) as any)).toMatchObject({ canManage: false, ids: [w.us[0]] });
    await w.war.setPriority(w.us[0], w.us[4], true); w.clock.t += MIN; await w.svc.leave(w.us[4]); await w.svc.join(w.us[4], 'kp4', w.cid); expect(((await w.war.priorityOf(w.us[0])) as any).ids).not.toContain(w.us[4]);
  });
  it('atanmış ama uygun olmayan (seçilmeye kapalı / yasaklı / savaşta) üye yerine başkası; aynı üye iki ekipte olmaz; kesinleşmiş kadro değişmez', async () => {
    const w = await world(12); await w.assign([w.us[1], w.us[2]]); await w.war.setAutoPick(w.us[1], false); await w.war.findWars(w.us[0]); const t = await w.rosters(); expect(t.flat()).not.toContain(w.us[1]); expect(t[0]).toContain(w.us[2]); expect(new Set(t.flat()).size).toBe(t.flat().length);
    const before = JSON.stringify(t); await w.assign([w.us[11]]); expect(JSON.stringify(await w.rosters())).toBe(before);
    const r: any = await w.war.findWars(w.us[0]); if (r.ok) expect(new Set((await w.rosters()).flat()).size).toBe((await w.rosters()).flat().length);
  });
  it('yapay zekâ ve karışık kadro: atanan AI öncelikli; en az gerçek üye şartı korunur', async () => {
    const w = await world(8); const ai = await w.hireAi(2); await w.assign(ai); await w.war.findWars(w.us[0]); const [t] = await w.rosters(); expect(has(t, ai)).toBe(true); expect(t.filter((u: number) => u > 0).length).toBe(3);
    const x = await world(6); const ai2 = await x.hireAi(4); await x.assign(ai2); const minReal = (await x.hire.cfg()).minReal; await x.war.findWars(x.us[0]); for (const r of await x.rosters()) { expect(r.filter((u: number) => u > 0).length).toBeGreaterThanOrEqual(Math.min(minReal, 5)); expect(await x.hire.rosterCheck(x.cid, r)).toBe('ok'); } expect((await x.rosters()).length).toBeGreaterThanOrEqual(1);
  });
  it('ücretli Otomatik Savaş aynı önceliği kullanır ve maçı kendisi başlatmaz', async () => {
    const w = await world(9); const pr = w.us.slice(6); await w.assign(pr); const aw = new AutoWar(w.st, w.svc as any, () => w.clock.t); w.war.paidHook = { active: () => aw.activeClans(), consume: (c, i) => aw.consume(c, i), rights: (c) => aw.rights(c), status: (c, k, e) => aw.setWhy(c, k, e) };
    await w.st.kvPut(`prof:${w.us[0]}`, { uid: w.us[0], at: w.clock.t, diamonds: 100 }); await aw.buy(w.us[0], { packId: 'p5', opId: op() }); await w.war.paidTick(); const [t] = await w.rosters(); expect(has(t, pr)).toBe(true); expect((await w.war.log.active(w.cid)).length).toBe(0);
  });
  it('API: ata/çıkar/listele; yetkisiz 403; aktif kadro ucu resmî kadro ucundan ayrı', async () => {
    const st: any = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'x-token-boot' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { status: r.status, d }; };
    const reg = async (n: string) => { const u = (await j('POST', '/api/register', { username: n, password: 'secret12' })).d; await st.kvPut(`level:${u.user.id}`, 30); return { id: u.user.id, h: { authorization: `Bearer ${u.token}` } }; };
    const L = await reg('apiL'), M = await reg('apiM'); const c = (await j('POST', '/api/clan', { name: 'Api Klan', tag: 'APK', crest: '01', joinMode: 'open' }, L.h)).d; await j('POST', '/api/clan/join', { clanId: c.id }, M.h);
    expect((await j('POST', '/api/war/priority', { userId: L.id, on: true }, L.h)).d.ids).toContain(L.id); expect((await j('POST', '/api/war/priority', { userId: M.id, on: true }, M.h)).status).toBe(403);
    expect((await j('GET', '/api/war/priority', undefined, M.h)).d).toMatchObject({ canManage: false, ids: [L.id] }); expect((await j('GET', '/api/war/me', undefined, L.h)).d.priority).toEqual([L.id]);
    expect(Array.isArray((await j('GET', '/api/war/in-war', undefined, L.h)).d.ids)).toBe(true); expect((await j('GET', '/api/war/squad', undefined, L.h)).d.players).toBeTruthy();
    expect((await j('POST', '/api/war/priority', { userId: L.id, on: false }, L.h)).d.ids).toEqual([]); server.close();
  }, 60_000);
  it('arayüz: ana sayfaya yönlendirme yok; bildirim ve simge metinleri', () => {
    const ai = readFileSync('web-app/src/screens/clanAiHire.tsx', 'utf8'), ui = readFileSync('web-app/src/ui/ClanBadges.tsx', 'utf8'), cc = readFileSync('web-app/src/screens/clanCenter.tsx', 'utf8');
    expect(ai).not.toContain("go('clanWars')"); expect(cc).toContain('prio.toggle(m.userId)'); expect(ai).toContain('prio.toggle(h.uid)');
    for (const t of ['Savaş kadrosuna atandı', 'Savaş kadrosuna ata', 'Savaş kadrosundan çıkar', 'Klan savaşlarında öncelikli olarak seçilir']) expect(ui).toContain(t);
  });
});
