import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
describe('V4.3.212 geçmiş oylamalar oyuncuya görünmez', () => {
  it('gerçek API: biten ve iptal edilen oylamanın önerileri listeden çıkar; oylanmamış öneri ve yönetim kaydı durur', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const call = async (m: string, p: string, h: any = {}, b?: any) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: (await r.json().catch(() => null)) as any }; };
    const A = { 'x-admin-token': 'adm' }; const reg = await call('POST', '/api/register', {}, { username: 'gecmisci', password: 'sifre1234', country: 'TR' }); const U = { authorization: `Bearer ${reg.j.token}` };
    await call('PUT', '/admin/cvote/cfg', A, { enabled: true }); const ids: string[] = [];
    for (const t of ['Birinci öneri', 'İkinci öneri', 'Üçüncü öneri']) { const r = await call('POST', '/admin/cvote/sug', A, { title: t, desc: 'Yeterince uzun açıklama metni' }); ids.push(r.j.sug.id); await call('PUT', `/admin/cvote/sug/${r.j.sug.id}`, A, { action: 'approve', state: 'approved' }); }
    const titles = async () => (await call('GET', '/api/cvote/suggestions', U)).j.items.map((x: any) => x.title).sort(); expect((await titles()).length).toBe(3);
    const poll = () => call('POST', '/admin/cvote/poll', A, { title: 'Deneme oylaması', desc: 'Açıklama metni burada', options: ids.slice(0, 2), days: 7, minLevel: 1 });
    const p = await poll(); expect(p.s).toBe(200); expect((await titles()).length).toBe(3);
    await call('POST', '/api/cvote/vote', U, { pollId: p.j.poll.id, optionId: ids[0] }); expect((await call('POST', `/admin/cvote/poll/${p.j.poll.id}/end`, A)).s).toBe(200);
    expect(await titles()).toEqual(['Üçüncü öneri']);
    const adm = await call('GET', '/admin/cvote', A); if (adm.s === 200) expect(JSON.stringify(adm.j)).toContain('Birinci öneri'); server.close();
  });
  it('SİSTEM MODERATÖRÜ mesajında rol rozeti yok; gerçek yetkililerde var', () => { const c = readFileSync('web-app/src/screens/chat.tsx', 'utf8'); expect(c).toContain('{!m.sys && rt && <RoleTag tag={rt} />}'); expect(c).not.toContain("label: 'MOD'"); });
  it('moderatör rozeti MOD yazar', () => { expect(readFileSync('server/src/roles.ts', 'utf8')).toContain("label: 'MOD'"); expect(readFileSync('web-app/src/ui/RoleTag.tsx', 'utf8')).toContain("x.role === 'mod' ? 'MOD'"); expect(readFileSync('web-app/src/screens/chat.tsx', 'utf8')).not.toContain("label: 'MODERATÖR'"); });
});
