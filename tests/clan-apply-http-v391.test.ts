import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

const boot = async () => {
  const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (n: string) => { const r: any = await (await j('POST', '/api/register', { username: n, password: 'secret1' })).json(); await st.kvPut(`level:${r.user.id}`, 30); return { id: r.user.id as number, h: { authorization: `Bearer ${r.token}` } }; };
  return { j, reg, close: () => server.close() };
};
describe('V3.9.1 HTTP', () => {
  it('davet akışı: kişisel bağlantı → çözümleme → notlu başvuru → yetkili listesi (kaynak) → kabul; IDOR/yetki; web yedek sayfası kaçışlı', async () => {
    const w = await boot(); const lead = await w.reg('Lider'), cand = await w.reg('Aday'), other = await w.reg('Diger'), spy = await w.reg('Casus');
    const cr: any = await (await w.j('POST', '/api/clan', { name: 'Test Klan', tag: 'TSB', crest: '01', joinMode: 'approval' }, lead.h)).json(); const cl = await (await w.j('GET', '/api/clan/me', undefined, lead.h)).json() as any; const cid = cl.clan?.id; expect(cid).toBeTruthy(); 
    const inv: any = await (await w.j('GET', '/api/clan/invite/mine', undefined, lead.h)).json(); expect(inv.personal.url).toMatch(/\/davet\/[A-Za-z0-9_-]{30,}$/); expect(inv.general.code).toMatch(/^[A-Z2-9]{6}$/);
    expect((await w.j('GET', '/api/clan/invite/mine', undefined, cand.h)).status).toBe(404);
    const tok = inv.personal.url.split('/davet/')[1]; const res: any = await (await w.j('GET', `/api/invite/resolve?token=${tok}`)).json(); expect(res.inviterName).toBe('Lider'); expect(res.clan.id).toBe(cid);
    expect((await w.j('GET', '/api/invite/resolve?token=' + 'x'.repeat(30))).status).toBe(404);
    const page = await (await w.j('GET', `/davet/${tok}`)).text(); expect(page).toContain('Test Klan'); expect(page).not.toMatch(/<script/i); expect(page).toContain('noindex'); expect((await w.j('GET', '/davet/' + 'z'.repeat(30))).status).toBe(404);
    // link tıklaması üyelik/başvuru üretmez
    expect(((await (await w.j('GET', '/api/clans/' + cid, undefined, cand.h)).json()) as any).viewer.status).toBeNull();
    const ap: any = await (await w.j('POST', '/api/clan/apply', { clanId: cid, token: tok, note: 'Merhaba, aktifim', chips: ['daily'] }, cand.h)).json(); expect(ap.status).toBe('applied');
    expect((await w.j('POST', '/api/clan/apply', { clanId: cid, note: '<script>x</script>' }, other.h)).status).toBe(400); expect((await w.j('POST', '/api/clan/apply', { clanId: cid, note: 'x'.repeat(301) }, other.h)).status).toBe(400);
    expect((await w.j('GET', '/api/clan/applications', undefined, cand.h)).status).toBe(404); expect((await w.j('GET', '/api/clan/applications', undefined, spy.h)).status).toBe(404);
    const l: any = await (await w.j('GET', '/api/clan/applications?status=pending', undefined, lead.h)).json(); expect(l.items[0]).toMatchObject({ name: 'Aday', note: 'Merhaba, aktifim', source: { type: 'personal', inviterName: 'Lider' }, status: 'pending' }); expect(JSON.stringify(l)).not.toContain('token');
    const pub: any = await (await w.j('GET', '/api/clans/' + cid, undefined, other.h)).json(); expect(JSON.stringify(pub)).not.toMatch(/note|passHash|deviceId|balance/);
    expect((await w.j('POST', '/api/clan/applications/decide', { userId: cand.id, accept: true }, spy.h)).status).toBe(404);
    expect((await w.j('POST', '/api/clan/applications/decide', { userId: cand.id, accept: true }, lead.h)).status).toBe(200);
    const hist: any = await (await w.j('GET', '/api/clan/invite/history', undefined, lead.h)).json(); expect(hist.totals).toMatchObject({ applied: 1, joined: 1, stillMember: 1, pending: 0 });
    const mine: any[] = await (await w.j('GET', '/api/clan/applications/mine', undefined, cand.h)).json() as any; expect(mine[0]).toMatchObject({ status: 'accepted', note: 'Merhaba, aktifim' });
    // genel kod araması: tam eşleşme
    const q1: any = await (await w.j('GET', `/api/clans/search?q=${inv.general.code}`, undefined, other.h)).json(); expect(q1.invite).toMatchObject({ kind: 'general', inviterName: null }); expect(q1.items[0].id).toBe(cid);
    const q2: any = await (await w.j('GET', `/api/clans/search?q=${inv.general.code.slice(0, 5)}`, undefined, other.h)).json(); expect(q2.invite).toBeUndefined();
    // yenilenen bağlantı eskisini geçersiz kılar
    const rot: any = await (await w.j('POST', '/api/clan/invite/rotate', { kind: 'personal' }, lead.h)).json(); expect(rot.url).not.toContain(tok); expect((await w.j('GET', `/api/invite/resolve?token=${tok}`)).status).toBe(404);
    expect((await w.j('POST', '/api/clan/invite/rotate', { kind: 'general' }, cand.h)).status).toBe(403);
    w.close();
  });
  it('assetlinks yalnız yapılandırılırsa yayınlanır, uydurma parmak izi yok', async () => {
    const w = await boot(); const r = await w.j('GET', '/.well-known/assetlinks.json'); expect([200, 404]).toContain(r.status); if (r.status === 200) expect(JSON.stringify(await r.json())).not.toMatch(/[0-9A-F]{2}(:[0-9A-F]{2}){31}/); w.close();
  });
});
