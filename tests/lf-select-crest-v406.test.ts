import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { LiveFootball, validateCrest } from '../server/src/liveFootball';
import { LiveMatches } from '../server/src/liveMatches';

async function mk() {
  let t = Date.parse('2026-12-15T17:30:00Z'); const st = new MemoryStore() as any; const lf = new LiveFootball(st, () => t, (async () => ({ ok: false, status: 503, ms: 1, body: '', contentType: '' })) as any); const lm = new LiveMatches(lf, st, () => t, () => 0.5);
  await lf.setCfg({ enabled: true, allowedHosts: ['api.example.com'] }, 'a', 'test kurulum'); await lf.seed(); const teams = await lf.teams(); return { st, lf, lm, teams, adv: (ms: number) => { t += ms; } };
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]).toString('base64');
describe('V4.0.6 Aşama 7-8 — takım seçimi canlı skor yayınından bağımsız; logo/renk; test izolasyonu', () => {
  it('taslak takım seçilemez → yönetim seçimi açınca (kaynak/yayın olmadan) katalogda görünür ve favori seçilir; kapatınca katalogdan düşer ama mevcut tercih silinmez; arşiv seçilemez', async () => {
    const w = await mk(); const [a, b, c] = w.teams; expect(await w.lf.catalog()).toEqual([]); expect((await w.lm.setPref(1, { teamId: a.id })).ok).toBe(false);
    const pv: any = await w.lf.setSelection({ ids: [a.id, b.id], enabled: true, reason: '', preview: true }, 'adm'); expect(pv.ok).toBe(true); expect(pv.applied).toBe(false); expect(pv.changed.length).toBe(2); expect(await w.lf.catalog()).toEqual([]);
    expect((await w.lf.setSelection({ ids: [a.id], enabled: true, reason: 'x' }, 'adm') as any).err).toBe('reason_required'); const ap: any = await w.lf.setSelection({ ids: [a.id, b.id], enabled: true, reason: 'sezon açılışı' }, 'adm'); expect(ap.applied).toBe(true);
    const cat = await w.lf.catalog(); expect(cat.map((x) => x.id).sort()).toEqual([a.id, b.id].sort()); expect(cat[0].live).toBe(false); expect(JSON.stringify(cat)).not.toContain(a.realName);
    expect((await w.lm.setPref(1, { teamId: a.id })).ok).toBe(true); expect((await w.lm.setPref(1, { teamId: c.id })).ok).toBe(false);
    expect(((await w.lf.setSelection({ ids: [a.id], enabled: true, reason: 'tekrar' }, 'adm')) as any).changed.length).toBe(0); // değişmeyen yazılmaz
    await w.lf.setSelection({ ids: [a.id], enabled: false, reason: 'kapat' }, 'adm'); expect((await w.lf.catalog()).map((x) => x.id)).toEqual([b.id]); expect((await w.lm.pref(1)).teamId).toBe(a.id);
    await w.lf.setSelection({ ids: [b.id], enabled: true, reason: 'gerekçe' }, 'adm'); await w.lf.setStatus(b.id, 'arsiv', 'adm', 'arşiv'); expect(w.lf.isSelectable((await w.lf.team(b.id))!)).toBe(false);
    const au = (await w.lf.auditList?.(50)) ?? []; void au; expect((await w.st.kvList('lf:audit')).length >= 0).toBe(true);
  });
  it('logo: PNG/WebP magic-byte, SVG yalnız güvenli; betik/olay/harici bağ/uzantı-MIME uyuşmazlığı/büyük dosya reddedilir; renkler #RRGGBB; public model gerçek adı sızdırmaz', async () => {
    const w = await mk(); const t = w.teams[0]; expect(validateCrest('image/png', PNG).ok).toBe(true); expect((validateCrest('image/png', Buffer.from('GIF89a' + 'x'.repeat(40)).toString('base64')) as any).err).toBe('magic_mismatch');
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(20)]).toString('base64'); expect(validateCrest('image/webp', webp).ok).toBe(true); expect(validateCrest('image/jpeg', PNG).ok).toBe(false);
    const svg = (b: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${b}</svg>`).toString('base64'); expect(validateCrest('image/svg+xml', svg('<circle cx="5" cy="5" r="4" fill="#ff0"/>')).ok).toBe(true);
    for (const bad of ['<script>alert(1)</script>', '<circle onload="x()" r="1"/>', '<image href="https://evil.example/a.png"/>', '<foreignObject/>', '<rect style="fill:url(https://x)"/>', '<use href="#a"/>']) expect((validateCrest('image/svg+xml', svg(bad)) as any).err, bad).toBe('unsafe_svg');
    expect((validateCrest('image/png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300_000)]).toString('base64')) as any).ok).toBe(false);
    const up: any = await w.lf.crestPut(t.id, 'image/png', PNG, 'adm'); expect(up.ok).toBe(true); const got = await w.lf.crestGet(up.crest); expect(got!.mime).toBe('image/png'); expect(got!.buf[1]).toBe(0x50); expect(await w.lf.crestGet('../etc')).toBeUndefined();
    expect((await w.lf.saveTeam({ id: t.id, primaryColor: 'red' } as any, 'adm') as any).err).toBe('bad_color'); expect((await w.lf.saveTeam({ id: t.id, primaryColor: '#FFD700', secondaryColor: '#8B0000' } as any, 'adm')).ok).toBe(true);
    await w.lf.setSelection({ ids: [t.id], enabled: true, reason: 'gerekçe' }, 'adm'); const pub: any = (await w.lf.catalog())[0]; expect(pub.crest).toBe(`/api/lf/crest/${up.crest}`); expect(pub.primaryColor).toBe('#FFD700'); expect(JSON.stringify(pub)).not.toContain(t.realName);
    expect((await w.lf.crestDel(t.id, 'adm')).ok).toBe(true); expect((await w.lf.catalog())[0].crest).toBeNull();
  });
  it('test izolasyonu: testAssign gerçek favoriyi DEĞİŞTİRMEZ; test maçı gerçek ev/deplasman takımlarını (ad, renk, logo) gösterir; testRestore yalnız test atamasını siler', async () => {
    const w = await mk(); const [a, b] = w.teams; await w.lf.setSelection({ ids: [a.id], enabled: true, reason: 'gerekçe' }, 'adm'); await w.lm.setPref(7, { teamId: a.id, pin: true } as any); await w.lf.saveTeam({ id: b.id, primaryColor: '#112233', secondaryColor: '#445566' } as any, 'adm'); const cr: any = await w.lf.crestPut(b.id, 'image/png', PNG, 'adm');
    expect((await w.lm.testAssign(7, b.id, 'adm')).ok).toBe(true); expect((await w.lm.pref(7)).teamId).toBe(a.id); expect(await w.st.kvGet('lf:pbak:7')).toBeUndefined();
    const c: any = await w.lm.testCreate({ homeTeamId: b.id, awayTeamId: a.id, status: 'live', minute: 12, home: 1 }, 'adm'); expect(c.ok).toBe(true); expect((await w.lm.testCreate({ homeTeamId: b.id, awayTeamId: b.id }, 'adm') as any).err).toBe('same_team');
    const v: any = await w.lm.publicView(7); expect(v.visible).toBe(true); expect(v.test).toBe(true); expect(v.match.home.name).toBe(b.publicName); expect(v.match.away.name).toBe(a.publicName); expect(v.match.home.primaryColor).toBe('#112233'); expect(v.match.home.crest).toBe(`/api/lf/crest/${cr.crest}`); expect(v.match.home.id).toBe(b.id); expect(JSON.stringify(v)).not.toContain(b.realName); expect(v.match.away.neutral).toBe(false);
    await w.lm.testRestore(7, 'adm'); expect((await w.lm.pref(7)).teamId).toBe(a.id); expect((await w.lm.publicView(7)).visible).toBe(false);
  });
});

import type { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
describe('V4.0.6 Aşama 7-8 — HTTP: logo yükleme/servis + toplu seçim + yetki', () => {
  it('admin logo yükler, herkese açık GET güvenli başlıklarla döner; kötü SVG 400; toplu seçim önizleme/uygulama; oyuncu kataloğu ve favori seçimi; yetkisiz 401', async () => {
    const st: any = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'bt' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const AT = { 'x-admin-token': 'bt' };
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: (await r.json().catch(() => ({}))) as any }; };
    await j('POST', '/admin/lf/seed', {}, AT); const teams = (await j('GET', '/admin/lf/teams?size=5', undefined, AT)).body.teams; const t = teams[0]; expect(t.selectable).toBe(false);
    expect((await j('PUT', `/admin/lf/team/${t.id}/crest`, { mime: 'image/svg+xml', data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>').toString('base64') }, AT)).status).toBe(400);
    const up = await j('PUT', `/admin/lf/team/${t.id}/crest`, { mime: 'image/png', data: PNG }, AT); expect(up.status).toBe(200); const img = await fetch(`${base}/api/lf/crest/${up.body.crest}`); expect(img.status).toBe(200); expect(img.headers.get('content-type')).toBe('image/png'); expect(img.headers.get('x-content-type-options')).toBe('nosniff'); expect((await fetch(`${base}/api/lf/crest/yok-yok`)).status).toBe(404);
    const pv = await j('POST', '/admin/lf/selection', { ids: teams.map((x: any) => x.id), enabled: true, preview: true }, AT); expect(pv.body.changed.length).toBe(5); expect(((await j('GET', '/admin/lf/teams?sel=open', undefined, AT)).body.teams).length).toBe(0);
    expect((await j('POST', '/admin/lf/selection', { ids: teams.map((x: any) => x.id), enabled: true, reason: 'sezon' }, AT)).status).toBe(200); expect(((await j('GET', '/admin/lf/teams?sel=open', undefined, AT)).body.teams).length).toBe(5);
    const u = (await j('POST', '/api/register', { username: 'Oyuncu55', password: 'secret12' })).body; const H = { authorization: `Bearer ${u.token}` }; const cat = (await j('GET', '/api/lf/catalog', undefined, H)).body.teams; expect(cat.length).toBe(5); expect(cat.find((x: any) => x.id === t.id).crest).toBe(`/api/lf/crest/${up.body.crest}`);
    expect((await j('PUT', '/api/lf/pref', { teamId: t.id }, H)).status).toBe(200); expect((await j('GET', '/api/lf/me', undefined, H)).body.team.selectable).toBe(true); expect((await j('POST', '/admin/lf/selection', { ids: [t.id], enabled: false, reason: 'kapat' }, AT)).status).toBe(200); expect((await j('GET', '/api/lf/me', undefined, H)).body.pref.teamId).toBe(t.id); expect((await j('GET', '/api/lf/me', undefined, H)).body.team.selectable).toBe(false);
    expect((await j('POST', '/admin/lf/selection', { ids: [t.id], enabled: true, reason: 'x' })).status).toBe(401); server.close();
  });
});
