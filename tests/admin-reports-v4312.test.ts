import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { SocialService } from '../server/src/social';
import { AdminFeed } from '../server/src/adminFeed';
async function w() { const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5, 12); const clans = new ClanService(st, () => t); const soc = new SocialService(st, clans, () => t); const mk = async (n: string) => (await st.createUser({ username: n, passHash: 'x', guest: false } as any) as any).id as number; const A = await mk('ali'); const B = await mk('veli'); return { st, soc, A, B, adv: (ms: number) => { t += ms; }, now: () => t }; }
describe('V4.3.12 şikâyet geliştirmeleri', () => {
  it('susturma süreli; geçersiz süre reddedilir; olay yayınlanır', async () => {
    const x = await w(); const ev: any[] = []; x.soc.onEvent = (e) => ev.push(e); const r: any = await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'küfür' });
    expect(await x.soc.resolve(r.id, 'mute', 'adm', 'küfür', { minutes: 0 } as any)).toEqual({ error: 'invalid_duration' });
    expect(await x.soc.resolve(r.id, 'mute', 'adm', 'küfür', { minutes: 90 })).toEqual({ ok: true });
    expect(Number(await x.st.kvGet(`soc:mute:${x.B}`))).toBe(x.now() + 90 * 60_000); expect(ev[0].type).toBe('mute');
    const d: any = await x.soc.reportDetail(r.id); expect(d.report.durMin).toBe(90); expect(d.target.mutedUntil).toBe(x.now() + 90 * 60_000);
  });
  it('yasak: süreli uygulayıcıya until iletilir, süresiz null', async () => {
    const x = await w(); const calls: any[] = []; x.soc.appliers = { mute: async () => undefined, ban: async (u, until, i) => { calls.push({ u, until, by: i.by }); } };
    const r1: any = await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'hile' }); await x.soc.resolve(r1.id, 'ban', 'ayse', 'hile', { minutes: 60 }); expect(calls[0]).toMatchObject({ u: x.B, until: x.now() + 3_600_000, by: 'ayse' });
    const r2: any = await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'hile2' }); await x.soc.resolve(r2.id, 'ban', 'ayse', 'kalıcı', {}); expect(calls[1].until).toBeNull();
  });
  it('sohbet raporu ayrıntısı mesaj saatini ve metnini içerir; klan raporu klan bilgisini', async () => {
    const x = await w(); const r: any = await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'x' }); const l = ((await x.st.kvGet('soc:reports')) as any[]); l[0].snap = { channel: 'global', msg: { id: 1, uid: x.B, name: 'veli', body: 'merhaba dünya', ts: 1234567 } }; await x.st.kvPut('soc:reports', l);
    const d: any = await x.soc.reportDetail(r.id); expect(d.chat).toMatchObject({ at: 1234567, body: 'merhaba dünya', author: 'veli', channel: 'global' }); expect(d.reporter.name).toBe('ali');
    const c: any = await x.soc.report(x.A, { target: -5, kind: 'clan', reason: 'ad' } as any); if (c.id) { const dc: any = await x.soc.reportDetail(c.id); expect(dc.clan.ai).toBe(true); }
  });
  it('yetkili istatistiği ve bildirim akışı', async () => {
    const x = await w(); const r: any = await x.soc.report(x.A, { target: x.B, kind: 'user', reason: 'a' }); await x.soc.resolve(r.id, 'warn', 'adm', 'uyarı');
    const s = await x.soc.staffStats([{ id: x.A, name: 'ali', role: 'moderator' }]); expect(s[0]).toMatchObject({ total: 1, violation: 1, pct: 100 });
    const f = new AdminFeed(x.st, x.now); await f.push('ban', 'x yasaklandı'); await f.push('report', 'yeni şikâyet'); const l = await f.list(); expect(l.items[0].text).toBe('yeni şikâyet'); expect((await f.list(l.last)).items).toEqual([]);
  });
  it('admin paneli: toggle anahtar CSS, bildirim zili, klan istatistikleri ve yetkili raporları görünümleri', () => {
    for (const f of ['index', 'console']) { const s = readFileSync(`admin-panel/${f}.html`, 'utf8'); expect(s).toContain('input[type=checkbox]{-webkit-appearance:none'); expect(s).toContain('id="bn"'); }
    const i = readFileSync('admin-panel/index.html', 'utf8'); for (const k of ['async clanstats(', 'async staffrep(', 'async feed(', "/detail'", 'minutes']) expect(i).toContain(k);
    expect(i).toContain("founder_account_required");
  });
});
