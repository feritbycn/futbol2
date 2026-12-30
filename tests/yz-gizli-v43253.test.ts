import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
const FORBID = /"ai":|"aiMembers":\[\{|yapay zek|aihire|"tierName"|"hires"|ai_rules/i;
describe('V4.3.253 yapay zekâ takımlarını yalnız başkan ve finans yetkilisi görür', () => {
  it('gerçek API: üye onları normal üye satırı olarak alır; başkan yönetim listesini görür', async () => {
    const st: any = new MemoryStore(); const app = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'adm' } as any) as any; await new Promise<void>((r) => app.server.listen(0, r)); const B = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, h: any, b?: any) => { const r = await fetch(B + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let d: any = t; try { d = JSON.parse(t); } catch { /* csv */ } return { s: r.status, d }; };
    const reg = async (n: string) => { const u = (await j('POST', '/api/register', {}, { username: n, password: 'secret12' })).d; await st.kvPut(`level:${u.user.id}`, 30); return { id: u.user.id as number, h: { authorization: `Bearer ${u.token}` } }; };
    try {
      const L = await reg('Baskan1'), M = await reg('Uyebir'), D = await reg('Yardimci'), F = await reg('Finansci'), X = await reg('Disarida'); expect((await j('POST', '/api/clan', L.h, { name: 'Deneme Klanı', tag: 'DNM', crest: '01', joinMode: 'open' })).s).toBe(200); const cid = (await j('GET', '/api/clan/me', L.h)).d.clan.id;
      for (const u of [M, D, F]) expect((await j('POST', '/api/clan/apply', u.h, { clanId: cid })).s).toBe(200); const c = await st.kvGet(`clan:${cid}`); c.centerLevel = 15; c.balance = 100_000; c.members[D.id].role = 'deputy'; c.members[F.id].role = 'finance'; await st.kvPut(`clan:${cid}`, c);
      const list = (await j('GET', '/api/clan/ai/list', L.h)).d; const pick = ['mid', 'start'].map((t) => list.teams.find((x: any) => x.tier === t && !x.reason)); for (const t of pick) expect((await j('POST', '/api/clan/ai/hire', L.h, { n: t.n, confirm: true })).s).toBe(200); const nw = (await st.kvGet(`clannews:${cid}`)) || []; await st.kvPut(`clannews:${cid}`, [...nw, { id: 900, ts: Date.now(), type: 'ai_rules', data: { level: 15, changes: [] } }]); expect(JSON.stringify((await j('GET', '/api/clan/news', L.h)).d)).toContain('ai_rules');
      const names = pick.map((t: any) => t.name); const at = Date.now() + 1000; await st.kvPut(`aihire:log:${pick[0].n}`, [{ at, res: 'w', war: '1', opp: '' }, { at, res: 'l', war: '2', opp: '' }, { at: 5, res: 'w', war: '0', opp: '' }]); /* son kayıt klana girmeden önce → sayılmaz */
      for (const u of [M, D]) {
        const me = (await j('GET', '/api/clan/me', u.h)).d.clan; expect(me.aiView).toBe(false); expect(me.memberCount).toBe(6); expect(me.members).toHaveLength(6); expect(me.aiCount).toBe(0); const real = me.members.find((m: any) => m.userId === M.id); for (const n of names) { const r = me.members.find((m: any) => m.name === n); const { stat, ...rest } = r; expect(Object.keys(rest).sort()).toEqual(Object.keys(real).sort()); expect(stat).toEqual({ pts: 0, win: n === names[0] ? 1 : 0 }); expect(r.role).toBe('member'); }
        expect((await j('GET', '/api/clan/ai/members', u.h)).d).toEqual({ canManage: false, hires: [], rules: null }); for (const p of ['/api/clan/ai/finance', '/api/clan/ai/list', `/api/clan/ai/info/${pick[0].n}`]) expect((await j('GET', p, u.h)).s, p).toBe(403);
        const war = (await j('GET', '/api/war/me', u.h)).d; expect(war.aiView).toBe(false); expect(war.members).toHaveLength(6); for (const x of [me, war.members, war.counts, (await j('GET', '/api/clan/ledger?period=all', u.h)).d, (await j('GET', '/api/clan/ledger/export', u.h)).d, (await j('GET', '/api/clan/news', u.h)).d]) expect(JSON.stringify(x)).not.toMatch(FORBID);
      }
      const rows = async (h: any, q = '') => (await j('GET', `/api/clan/ledger?period=all${q}`, h)).d; const a = await rows(L.h), b = await rows(M.h); expect(a.rows.some((r: any) => r.cat === 'ai')).toBe(true); expect(b.rows.map((r: any) => r.amount)).toEqual(a.rows.map((r: any) => r.amount)); expect(b.summary).toEqual(a.summary); expect((await rows(M.h, '&q=yapay')).rows).toHaveLength(0); expect((await rows(M.h, '&filter=ai')).rows).toHaveLength(0);
      for (const u of [X, M]) { const p = (await j('GET', `/api/clans/${cid}`, u.h)).d; expect(p.memberCount).toBe(6); expect(p.members).toHaveLength(6); expect(JSON.stringify(p)).not.toMatch(/aiCount|realCount|yapay zek/i); expect(p.aiMembers).toEqual([]); }
      for (const u of [L, F]) { const me = (await j('GET', '/api/clan/me', u.h)).d.clan; expect(me).toMatchObject({ aiView: true, aiCount: 2, memberCount: 6 }); expect(me.members).toHaveLength(4); expect((await j('GET', '/api/clan/ai/members', u.h)).d.hires).toHaveLength(2); expect((await j('GET', '/api/war/me', u.h)).d.members.filter((m: any) => m.ai)).toHaveLength(2); expect((await j('GET', '/api/clan/ai/finance', u.h)).s).toBe(200); }
      expect((await j('GET', `/api/clans/${cid}`, L.h)).d).toMatchObject({ realCount: 4, aiCount: 2 });
    } finally { app.server.close(); }
  }, 60_000);
});
