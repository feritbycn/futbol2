import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { LiveFootball } from '../server/src/liveFootball';
import { LF_PROVIDERS } from '../server/src/liveProviders';
import { readFileSync } from 'node:fs';

const mk = () => { const store = new MemoryStore(); let t = 1_800_000_000_000; const lf = new LiveFootball(store as any, () => t); return { store, lf }; };
describe('V4.0.4.1 58 takım sağlayıcı listesi', () => {
  it('liste JSON dosyasıyla birebir: 58 takım, tekil sağlayıcı ID ve kısa ad, HTTPS sofascore adresi', () => {
    const j = JSON.parse(readFileSync('tests/fixtures/58_Takim_Kaynaklari.json', 'utf8')); expect(j.length).toBe(58); expect(LF_PROVIDERS.length).toBe(58);
    expect(new Set(LF_PROVIDERS.map((r) => r[5])).size).toBe(58); expect(new Set(LF_PROVIDERS.map((r) => r[2])).size).toBe(58);
    j.forEach((x: any, i: number) => { expect(LF_PROVIDERS[i].slice(0, 7)).toEqual([x.realName, x.displayName, x.shortName, x.countryCode, x.provider, x.providerTeamId, x.sourceUrl]); expect(x.pollingEnabled).toBe(false); expect(x.permissionStatus).toBe('pending'); });
  });
  it('seed + import: 58 Taslak takım, kaynak izin bekliyor/kapalı; tekrar çalıştırmak kayıt çoğaltmaz', async () => {
    const { lf } = mk(); await lf.seed('t'); const a = await lf.importProviders(undefined, { apply: true, actor: 't' }); const ts = await lf.teams(); expect(ts.length).toBe(58); expect(a.errors).toEqual([]); expect(ts.every((t) => t.status === 'taslak' && !!t.refUrl && Object.keys(t.providerIds).length === 1 && t.sourceId === 'src-sofascore')).toBe(true);
    const src = (await lf.source('src-sofascore'))!; expect(src).toMatchObject({ enabled: false, paused: true, permission: { ok: false } }); expect(src.publishedVersion).toBeUndefined();
    const b = await lf.importProviders(undefined, { apply: true, actor: 't' }); expect(b).toMatchObject({ add: 0, update: 0 }); expect((await lf.teams()).length).toBe(58);
  });
  it('mevcut kayıtlar bozulmaz: eski seed + admin düzenlemesi korunur, hiç düzenlenmemiş taslakta kısa ad güncellenir', async () => {
    const { lf } = mk(); await lf.seed('t'); await lf.importProviders(undefined, { apply: true, actor: 't' });
    const gs = (await lf.teams()).find((t) => t.realName === 'Galatasaray')!; await lf.saveTeam({ id: gs.id, publicName: 'Özel Ad FK', nameApproved: true, refUrl: 'https://example.org/x' }, 'a');
    const r = await lf.importProviders(undefined, { apply: true, actor: 't' }); const g2 = (await lf.team(gs.id))!; expect(g2).toMatchObject({ publicName: 'Özel Ad FK', nameApproved: true, refUrl: 'https://example.org/x', status: 'taslak' }); expect(r.add).toBe(0);
    const rows = LF_PROVIDERS.map((x) => [...x] as any); rows[1][2] = 'ZZZ'; const p = await lf.importProviders(rows, { apply: true, actor: 't' }); expect((await lf.teams()).find((t) => t.realName === 'Fenerbahçe')!.publicShort).toBe('ZZZ'); expect(p.errors).toEqual([]);
    const ed = (await lf.teams()).find((t) => t.realName === 'Beşiktaş')!; await lf.saveTeam({ id: ed.id, alts: ['x'] }, 'a'); const rows2 = LF_PROVIDERS.map((x) => [...x] as any); rows2[2][2] = 'QQQ'; const q = await lf.importProviders(rows2, { apply: true, actor: 't' }); expect((await lf.team(ed.id))!.publicShort).toBe(ed.publicShort); expect(q.conflicts.some((c) => c.err === 'short_differs')).toBe(true);
  });
  it('önizleme yazmaz; bozuk satır/URL reddedilir; ham IP/http/userinfo kabul edilmez', async () => {
    const { lf } = mk(); const pv = await lf.importProviders(undefined, { apply: false, actor: 't' }); expect(pv.add).toBe(58); expect((await lf.teams()).length).toBe(0); expect(await lf.source('src-sofascore')).toBeUndefined();
    const bad: any = [['A', 'B FK', 'ABC', 'TR', 'sofascore', 1, 'http://www.sofascore.com/x'], ['A', 'B FK', 'ABD', 'TR', 'sofascore', 2, 'https://evil.com/x'], ['A', 'B FK', 'ABE', 'TR', 'sofascore', 3, 'https://u:p@www.sofascore.com/x'], ['A', 'B FK', 'AB', 'XX', 'sofascore', 4, 'https://www.sofascore.com/x']]; const r = await lf.importProviders(bad, { apply: true, actor: 't' }); expect(r.errors.length).toBe(4); expect((await lf.teams()).length).toBe(0);
    expect((await lf.saveTeam({ realName: 'X', publicName: 'Y FK', publicShort: 'YYY', country: 'Türkiye', refUrl: 'http://10.0.0.1/a' } as any, 'a')).ok).toBe(false);
  });
  it('izin onaylanmadan kaynak testi dış siteye istek atmaz; yayın izin/etkin olmadan reddedilir; public katalogda URL/gerçek ad/sağlayıcı ID yok', async () => {
    const { lf } = mk(); await lf.seed('t'); await lf.importProviders(undefined, { apply: true, actor: 't' }); let called = 0; (lf as any).fetchSource = async () => { called++; return { ok: true, status: 200, ms: 1, body: '{}', contentType: 'application/json' }; };
    const tr = await lf.testSource('src-sofascore', undefined, 'a'); expect(tr).toMatchObject({ ok: false, err: 'permission_required' }); expect(called).toBe(0);
    expect((await lf.publishSource('src-sofascore', 'a')).ok).toBe(false); const t = (await lf.teams())[0]; expect((await lf.setStatus(t.id, 'yayinda', 'a', 'deneme')).ok).toBe(false);
    expect(JSON.stringify(await lf.catalog())).toBe('[]'.length ? JSON.stringify(await lf.catalog()) : ''); const cat = await lf.catalog(); expect(cat.length).toBe(0);
  });
});

describe('V4.0.4.1 test merkezi: golcülü senaryo ve test oyuncusu ataması', () => {
  it('gol/penaltı/VAR iptali oyuncu listesini günceller; test oyuncusu yayında olmayan takımı görür; geri yükleme eski tercihi döndürür; gerçek önbelleğe karışmaz', async () => {
    const { lf, store } = mk(); const { LiveMatches } = await import('../server/src/liveMatches'); const lm = new LiveMatches(lf, store as any, () => 1_800_000_000_000, () => 0.5); await lf.seed('t'); const t = (await lf.teams())[0];
    expect((await lm.testAssign(7, t.id, 'a')).ok).toBe(true); const c = await lm.testCreate({ homeTeamId: t.id }, 'a'); if (!c.ok) throw new Error('x'); await lm.testAction(c.id, 'start', 'a'); await lm.testAction(c.id, 'goal_home', 'a'); await lm.testAction(c.id, 'pen_home', 'a'); await lm.testAction(c.id, 'goal_away', 'a');
    let v: any = await lm.publicView(7); expect(v.visible).toBe(true); expect(v.test).toBe(true); expect(v.match.score).toEqual([2, 1]); expect(v.match.goals.filter((g: any) => !g.cancelled).length).toBe(3); expect(v.match.goals.some((g: any) => g.kind === 'penalty' && g.player)).toBe(true);
    await lm.testAction(c.id, 'cancel_goal_home', 'a'); v = await lm.publicView(7); expect(v.match.score).toEqual([1, 1]); expect(v.match.goals.filter((g: any) => g.cancelled).length).toBe(1);
    expect((await lm.publicView(99)).visible).toBe(false); expect((await store.kvList('lf:view:')).length).toBe(0);
    expect((await lm.testRestore(7, 'a')).ok).toBe(true); expect((await lm.pref(7)).teamId).toBeUndefined(); expect((await lm.testAssign(0, t.id, 'a')).ok).toBe(false);
  });
});
