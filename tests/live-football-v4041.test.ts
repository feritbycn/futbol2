import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { LiveFootball, pick, htmlSelect } from '../server/src/liveFootball';
import { LiveMatches, pollDelaySec } from '../server/src/liveMatches';
import { validateUrl, isPrivateIp, safeGet } from '../server/src/ssrf';
import { permFor, can } from '../server/src/adminAuth';
import { LF_SEED } from '../server/src/liveSeed';

const MAP = { matches: 'data.events', id: 'id', homeId: 'home.id', homeName: 'home.name', awayId: 'away.id', awayName: 'away.name', homeScore: 'home.score', awayScore: 'away.score', status: 'status', minute: 'minute', startUtc: 'start', league: 'league', statusMap: {} };
const ev = (o: any = {}) => ({ id: 'M1', home: { id: 'P10', name: 'Galatasaray', score: 0 }, away: { id: 'P20', name: 'Bilinmeyen FK', score: 0 }, status: 'live', minute: 10, start: '2026-12-15T17:00:00Z', league: 'X', ...o });
async function mk() {
  let t = Date.parse('2026-12-15T17:30:00Z'); const st = new MemoryStore() as any; let payload: any = { data: { events: [ev()] } }; let calls = 0; let failing = false;
  const fetcher = async () => { calls++; if (failing) return { ok: false, status: 503, ms: 5, body: '', contentType: '', err: 'http_503', retryAfter: 30 }; return { ok: true, status: 200, ms: 5, body: typeof payload === 'string' ? payload : JSON.stringify(payload), contentType: 'application/json' }; };
  const lf = new LiveFootball(st, () => t, fetcher as any); const lm = new LiveMatches(lf, st, () => t, () => 0.5);
  await lf.setCfg({ enabled: true, allowedHosts: ['api.example.com'] }, 'a', 'test kurulum'); await lf.seed();
  const teams = await lf.teams(); const gs = teams.find((x) => x.realName === 'Galatasaray')!;
  const sr: any = await lf.saveSource({ name: 'Örnek JSON', type: 'json', url: 'https://api.example.com/fixtures', mapping: MAP as any, matchBy: 'providerTeamId', permission: { ok: true, note: 'sözleşme #1', playerNames: false }, intervalSec: 30 }, 'a'); const src = sr.source;
  await lf.saveTeam({ id: gs.id, providerIds: { [src.id]: 'P10' }, sourceId: src.id, nameApproved: true, rightsOk: true }, 'a');
  return { st, lf, lm, gs, src, calls: () => calls, setPayload: (p: any) => { payload = p; }, fail: (b: boolean) => { failing = b; }, set: (x: number) => { t = x; }, adv: (ms: number) => { t += ms; }, now: () => t };
}
const publish = async (w: any) => { await w.lf.testSource(w.src.id, w.gs.id, 'a'); expect((await w.lf.publishSource(w.src.id, 'a')).ok).toBe(true); expect((await w.lf.setStatus(w.gs.id, 'yayinda', 'a', 'onay')).ok).toBe(true); };

describe('V4.0.4.1 katalog', () => {
  it('58 takım idempotent seed, hepsi TASLAK, benzersiz kısa ad; yeniden çalıştırma çift kayıt üretmez; taslak public listede yok; admin düzenlemesi ezilmez', async () => {
    const w = await mk(); const all = await w.lf.teams(); expect(all.length).toBe(58); expect(LF_SEED.length).toBe(58); expect(new Set(all.map((x) => x.publicShort)).size).toBe(58); expect(all.every((x) => x.status === 'taslak' || x.id === w.gs.id)).toBe(true);
    await w.lf.seed(); expect((await w.lf.teams()).length).toBe(58); expect(await w.lf.catalog()).toEqual([]); await w.lf.saveTeam({ id: w.gs.id, publicName: 'Boğaz Kartalları FK' }, 'a'); await w.lf.seed(); expect((await w.lf.team(w.gs.id))!.publicName).toBe('Boğaz Kartalları FK');
  });
  it('CSV önizleme: yinelenen kısa ad/takım çakışması raporlanır, hatalı satır hata listesinde; uygulamada çift kayıt yok', async () => {
    const w = await mk(); const csv = 'gercek_ad_private,gorunen_ad_public,kisaltma,ulke,durum\nYeni Kulüp,Yeni Gökyüzü FK,YGF,Türkiye,TASLAK\nBaşka,Başka Ad,IBF,Türkiye,TASLAK\nGalatasaray,Yine,YYN,Türkiye,TASLAK\nEksik,,ZZZ,Türkiye,TASLAK\nKötü,Kötü Ad,k,Türkiye,TASLAK';
    const p = await w.lf.importCsv(csv, { apply: false, actor: 'a' }); expect(p).toMatchObject({ add: 1, applied: 0 }); expect(p.conflicts.length).toBe(2); expect(p.errors.length).toBe(2); expect((await w.lf.teams()).length).toBe(58);
    expect((await w.lf.importCsv(csv, { apply: true, actor: 'a' })).applied).toBe(1); expect((await w.lf.importCsv(csv, { apply: true, actor: 'a' })).applied).toBe(0); expect((await w.lf.teams()).length).toBe(59);
  });
  it('yayın koşulları: onaylı ad, hak, kaynak izni, doğrulanmış test ve yayınlanmış kaynak olmadan yayınlanamaz; yayında public JSON private alan/secret içermez', async () => {
    const w = await mk(); const other = (await w.lf.teams()).find((x) => x.id !== w.gs.id)!; const r: any = await w.lf.setStatus(other.id, 'yayinda', 'a', 'dene'); expect(r.err).toBe('publish_blocked'); expect(r.missing).toEqual(expect.arrayContaining(['name_not_approved', 'rights_not_confirmed', 'no_source']));
    const r2: any = await w.lf.setStatus(w.gs.id, 'yayinda', 'a', 'dene'); expect(r2.missing).toEqual(expect.arrayContaining(['source_not_verified', 'source_not_published'])); await publish(w);
    const pub = await w.lf.catalog(); expect(pub.length).toBe(1); const j = JSON.stringify(pub); for (const bad of ['Galatasaray', 'realName', 'providerIds', 'sourceId', 'P10', 'api.example.com', 'alts']) expect(j).not.toContain(bad); expect(pub[0]).toMatchObject({ name: 'İstanbul Boğaz FK', short: 'IBF' });
  });
  it('görünen ad değişse de takım kimliği aynı kalır; gizlenince yeni seçime kapanır, mevcut tercih silinmez', async () => {
    const w = await mk(); await publish(w); await w.lm.setPref(7, { teamId: w.gs.id }); await w.lf.saveTeam({ id: w.gs.id, publicName: 'Yeni Görünen Ad FK' }, 'a'); expect((await w.lm.pref(7)).teamId).toBe(w.gs.id);
    expect((await w.lf.setStatus(w.gs.id, 'gizli', 'a', 'gizle')).ok).toBe(true); expect(await w.lf.catalog()).toEqual([]); expect((await w.lm.setPref(8, { teamId: w.gs.id })).ok).toBe(false); expect((await w.lm.pref(7)).teamId).toBe(w.gs.id);
  });
});
describe('V4.0.4.1 SSRF ve kaynak güvenliği', () => {
  const A = ['api.example.com'];
  it('zararlı URL/özel IP/şema/port/kullanıcı bilgisi/onaysız alan adı reddedilir', () => {
    const bad = ['http://api.example.com/x', 'https://localhost/x', 'https://127.0.0.1/x', 'https://10.0.0.5/x', 'https://169.254.169.254/latest/meta-data', 'https://[::1]/x', 'file:///etc/passwd', 'ftp://api.example.com/', 'https://user:pw@api.example.com/x', 'https://api.example.com:8443/x', 'https://evil.com/x', 'https://api.example.com.evil.com/x', 'https://metadata.google.internal/x', 'gopher://api.example.com', 'javascript:alert(1)', 'https://192.168.1.1/'];
    for (const u of bad) expect(validateUrl(u, A).ok, u).toBe(false); expect(validateUrl('https://api.example.com/v1/x?y=1', A).ok).toBe(true); expect(validateUrl('https://sub.api.example.com/v1', A).ok).toBe(true);
    for (const ip of ['127.0.0.1', '10.1.1.1', '172.16.0.1', '172.31.255.255', '192.168.0.1', '169.254.1.1', '0.0.0.0', '100.64.0.1', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1']) expect(isPrivateIp(ip), ip).toBe(true); expect(isPrivateIp('93.184.216.34')).toBe(false);
  });
  it('DNS rebinding: onaylı alan adı özel IP\'ye çözülürse bağlantı kurulmaz', async () => {
    const r = await safeGet('https://api.example.com/x', { allowedHosts: A, lookup: (_h, cb) => cb(null, '10.0.0.8', 4) }); expect(r.ok).toBe(false); expect(r.err).toBe('private_host'); // V4.3.125: kesin sonuç (Node çoklu adres modunda da özel IP engeli doğru raporlanır)
    expect((await safeGet('https://evil.com/x', { allowedHosts: A })).err).toBe('host_not_allowed');
  });
  it('kaynak kaydı: URL alan adı onaylı olmalı; yönetici prototip/kod içeren alan yolu giremez; 15 sn yalnız kaynak izin verirse; izin onayı yoksa yayınlanamaz', async () => {
    const w = await mk(); expect((await w.lf.saveSource({ name: 'x', type: 'json', url: 'https://evil.com/a', mapping: MAP as any }, 'a') as any).err).toBe('host_not_allowed');
    expect((await w.lf.saveSource({ name: 'x', type: 'json', url: 'https://api.example.com/a', mapping: { ...MAP, homeScore: '__proto__.x' } as any }, 'a') as any).err).toBe('bad_mapping_path'); expect((await w.lf.saveSource({ name: 'x', type: 'json', url: 'https://api.example.com/a', mapping: { ...MAP, id: 'a;process.exit()' } as any }, 'a') as any).err).toBe('bad_mapping_path');
    const s15: any = await w.lf.saveSource({ name: 'hızlı', type: 'json', url: 'https://api.example.com/b', mapping: MAP as any, intervalSec: 15 }, 'a'); expect(s15.source.intervalSec).toBe(30); const s15b: any = await w.lf.saveSource({ name: 'hızlı2', type: 'json', url: 'https://api.example.com/c', mapping: MAP as any, intervalSec: 15, minIntervalSec: 15 }, 'a'); expect(s15b.source.intervalSec).toBe(15);
    const s120: any = await w.lf.saveSource({ name: 'yavaş', type: 'json', url: 'https://api.example.com/d', mapping: MAP as any, intervalSec: 30, minIntervalSec: 120 }, 'a'); expect(s120.source.intervalSec).toBe(120);
    const np: any = await w.lf.saveSource({ name: 'izinsiz', type: 'json', url: 'https://api.example.com/e', mapping: MAP as any }, 'a'); await w.lf.testSource(np.source.id, w.gs.id, 'a'); expect(await w.lf.publishSource(np.source.id, 'a')).toMatchObject({ ok: false });
  });
  it('alan yolu çözücü güvenli; HTML adapter sınırlı seçici ile çalışır, bulunamazsa açık hata', () => {
    expect(pick({ a: { b: [{ c: 5 }] } }, 'a.b[0].c')).toBe(5); expect(pick({ a: 1 }, 'constructor')).toBeUndefined(); expect(pick({ a: 1 }, 'a.__proto__')).toBeUndefined(); expect(pick({}, 'toString')).toBeUndefined();
    const html = '<div class="m"><span class="h">2</span><span class="a">1</span><script>alert(1)</script></div>'; expect(htmlSelect(html, 'div.m span.h')).toBe('2'); expect(htmlSelect(html, 'div.m span.zz')).toBeUndefined(); expect(htmlSelect(html, 'a[href]')).toBeUndefined();
  });
});
describe('V4.0.4.1 kaynak testi ve doğrulama', () => {
  it('doğru takım eşleşir; yanlış takım/bozuk JSON/geçersiz skor/maç yok ayrı durum; maç yoksa doğrulanmış sayılmaz; ham veri sanitize', async () => {
    const w = await mk(); let r = await w.lf.testSource(w.src.id, w.gs.id, 'a'); expect(r).toMatchObject({ ok: true, kind: 'ok', matched: true, verified: true }); expect(r.match).toMatchObject({ home: 0, away: 0, status: 'live', minute: 10 });
    w.setPayload({ data: { events: [ev({ home: { id: 'P99', name: 'X', score: 3 }, away: { id: 'P98', name: 'Y', score: 1 } })] } }); r = await w.lf.testSource(w.src.id, w.gs.id, 'a'); expect(r).toMatchObject({ kind: 'no_match', verified: false, matched: false });
    w.setPayload('<html>bozuk'); r = await w.lf.testSource(w.src.id, w.gs.id, 'a'); expect(r.kind).toBe('mapping_error'); expect(r.verified).toBe(false); expect(r.sample).not.toContain('<html>');
    w.setPayload({ data: { events: [ev({ home: { id: 'P10', name: 'G', score: -1 } })] } }); expect((await w.lf.testSource(w.src.id, w.gs.id, 'a')).kind).toBe('invalid_score'); w.setPayload({ data: { events: [ev({ home: { id: 'P10', name: 'G', score: 'abc' } })] } }); expect((await w.lf.testSource(w.src.id, w.gs.id, 'a')).kind).toBe('invalid_score');
    w.setPayload({ data: { events: [] } }); r = await w.lf.testSource(w.src.id, w.gs.id, 'a'); expect(r.ok).toBe(true); expect(r.verified).toBe(false); w.setPayload({ nope: 1 }); expect((await w.lf.testSource(w.src.id, w.gs.id, 'a')).kind).toBe('mapping_error');
  });
  it('yapılandırma değişince önceki test/yayın geçersiz olur; önceki sürüme dönülebilir', async () => {
    const w = await mk(); await publish(w); const v1 = (await w.lf.source(w.src.id))!.version; await w.lf.saveSource({ id: w.src.id, url: 'https://api.example.com/v2' }, 'a'); const s = (await w.lf.source(w.src.id))!; expect(s.publishedVersion).toBeUndefined(); expect(s.lastTest).toBeUndefined();
    expect((await w.lf.rollbackSource(w.src.id, v1, 'a')).ok).toBe(true); expect((await w.lf.source(w.src.id))!.url).toBe('https://api.example.com/fixtures');
  });
});
describe('V4.0.4.1 canlı maç, olaylar ve görünüm', () => {
  it('ilk senkron bazlamadır (olay yok); 0→1 tek gol olayı; tekrar yenileme çift olay üretmez; skor düzeltme gol sayılmaz; bildirim kancası yalnız gerçek olayda', async () => {
    const w = await mk(); await publish(w); const em: string[] = []; w.lm.emit = (_t, e) => em.push(e.kind); await w.lf.setCfg({ enabled: true }, 'a', 'aç'); await w.lm.refreshSource(w.src.id, true); expect((await w.lm.view(w.gs.id))!.events.length).toBe(0); expect(em).toEqual([]);
    w.setPayload({ data: { events: [ev({ home: { id: 'P10', name: 'G', score: 1 } })] } }); w.adv(40_000); await w.lm.refreshSource(w.src.id); await w.lm.refreshSource(w.src.id, true); await w.lm.refreshSource(w.src.id, true); const v = (await w.lm.view(w.gs.id))!; expect(v.events.filter((e) => e.kind === 'goal').length).toBe(1); expect(em).toEqual(['goal']);
    w.setPayload({ data: { events: [ev({ home: { id: 'P10', name: 'G', score: 0 } })] } }); await w.lm.refreshSource(w.src.id, true); const v2 = (await w.lm.view(w.gs.id))!; expect(v2.events.some((e) => e.kind === 'score_fix' || e.kind === 'goal_cancel')).toBe(true); expect(v2.events.filter((e) => e.kind === 'goal').length).toBe(1); expect(em.filter((k) => k === 'goal')).toEqual(['goal']); /* düzeltme gol bildirimi üretmez (uygulama yalnız goal/start/ht/ft gönderir) */
    w.setPayload({ data: { events: [ev({ home: { id: 'P10', name: 'G', score: 1 } })] } }); await w.lm.refreshSource(w.src.id, true); expect((await w.lm.view(w.gs.id))!.events.filter((e) => e.kind === 'goal').length).toBe(1); // aynı skor tekrar gol sayılır mı? aynı olay kimliği → hayır
  });
  it('binlerce takipçi tek dış sorgu: kullanıcı görünümleri kaynağa gitmez; aralık içinde ikinci sorgu yapılmaz; hata → backoff', async () => {
    const w = await mk(); await publish(w); for (let u = 1; u <= 1000; u++) await w.lm.setPref(u, { teamId: w.gs.id }); await w.lm.refreshSource(w.src.id, true); const before = w.calls(); for (let u = 1; u <= 1000; u++) await w.lm.publicView(u); expect(w.calls()).toBe(before);
    expect((await w.lm.refreshSource(w.src.id)).reason).toBe('not_due'); w.adv(10 * 60_000); w.fail(true); expect((await w.lm.refreshSource(w.src.id)).reason).toBe('http_503'); expect((await w.lm.refreshSource(w.src.id)).reason).toBe('backoff'); expect(w.calls()).toBe(before + 1);
  });
  it('görünürlük kuralları: sabitleme kapalı/maç yok gizli; canlıda skor+dakika; maç öncesi yalnız seçilirse 10 dk kala; sonuç 15 dk; tek maç gizleme kalıcı, sonraki maçta yeniden görünür', async () => {
    const w = await mk(); await publish(w); await w.lm.setPref(1, { teamId: w.gs.id }); await w.lm.refreshSource(w.src.id, true); let v: any = await w.lm.publicView(1); expect(v.visible).toBe(true); expect(v.match.score).toEqual([0, 0]); expect(v.match.minute).toBe(10); expect(v.label).toContain('GERÇEK MAÇ');
    await w.lm.setPref(1, { pin: false }); expect((await w.lm.publicView(1)).visible).toBe(false); await w.lm.setPref(1, { pin: true }); await w.lm.hideMatch(1, 'M1'); expect((await w.lm.publicView(1)).visible).toBe(false); expect((await w.lm.publicView(1)).visible).toBe(false);
    w.adv(10 * 60_000); w.setPayload({ data: { events: [ev({ id: 'M2', status: 'planned', minute: null, start: new Date(w.now() + 9 * 60_000).toISOString() })] } }); await w.lm.refreshSource(w.src.id, true); expect((await w.lm.publicView(1)).reason).toBe('no_live_match');
    await w.lm.setPref(1, { onlyLive: false, pre: true }); const pv: any = await w.lm.publicView(1); expect(pv.visible).toBe(true); expect(pv.match.startUtc).toBeGreaterThan(w.now());
    w.setPayload({ data: { events: [ev({ id: 'M2', status: 'live', minute: 5 })] } }); await w.lm.refreshSource(w.src.id, true); expect((await w.lm.publicView(1)).visible).toBe(true); // sonraki maçta yeniden görünür
    w.setPayload({ data: { events: [ev({ id: 'M2', status: 'ft', minute: 90, home: { id: 'P10', name: 'G', score: 2 } })] } }); await w.lm.refreshSource(w.src.id, true); expect((await w.lm.publicView(1)).visible).toBe(true); w.adv(14 * 60_000); expect((await w.lm.publicView(1)).visible).toBe(true); w.adv(2 * 60_000); expect((await w.lm.publicView(1)).visible).toBe(false);
    await w.lm.setPref(1, { showResult: false }); expect((await w.lm.publicView(1)).visible).toBe(false);
  });
  it('bilinmeyen rakip: nötr etiket, marka sızmaz, admin eşleme kuyruğuna düşer; public JSON private ad/sağlayıcı/kaynak içermez; eski veri etiketi', async () => {
    const w = await mk(); await publish(w); await w.lm.setPref(1, { teamId: w.gs.id }); await w.lm.refreshSource(w.src.id, true); w.adv(5 * 60_000); const v: any = await w.lm.publicView(1); expect(v.match.away).toMatchObject({ name: 'Rakip Takım', neutral: true, crest: null }); expect(v.match.home.name).toBe('İstanbul Boğaz FK'); expect(v.match.stale).toBe(true);
    const j = JSON.stringify(v); for (const bad of ['Galatasaray', 'Bilinmeyen', 'P10', 'P20', 'api.example.com', 'realName']) expect(j).not.toContain(bad); expect((await w.lm.rivalQueue()).length).toBe(1);
  });
  it('hata ve eksik gol verisi: golcü yoksa uydurulmaz (oyuncu alanı yok), izin yoksa oyuncu adı gizli', async () => {
    const w = await mk(); const m2: any = { ...MAP, goals: 'goals', goal: { id: 'id', side: 'side', player: 'player', minute: 'minute', kind: 'kind' } }; await w.lf.saveSource({ id: w.src.id, mapping: m2 }, 'a'); await publish(w); await w.lm.setPref(1, { teamId: w.gs.id });
    w.setPayload({ data: { events: [ev({ goals: [{ id: 'g1', side: 'home', player: 'Oyuncu A', minute: 24, kind: 'normal' }] })] } }); await w.lm.refreshSource(w.src.id, true); const v: any = await w.lm.publicView(1); expect(v.match.goals[0].player).toBeUndefined(); expect(v.match.goals[0].minute).toBe(24);
    await w.lf.saveSource({ id: w.src.id, permission: { ok: true, note: 'x', playerNames: true } }, 'a'); expect(JSON.stringify(await w.lm.publicView(1))).not.toContain('Oyuncu A'); // yapılandırma değişti → yeniden test/yayın gerekir
  });
});
describe('V4.0.4.1 admin test merkezi ve yetkiler', () => {
  it('test maçı 0-0 → 1-0, yalnız yetkili test hesabında görünür, gerçek önbelleğe/bildirime/kataloğa sızmaz; sıfırlanınca kaybolur', async () => {
    const w = await mk(); await publish(w); await w.lm.testAssign(1, w.gs.id, 'a'); expect((await w.lm.pref(1)).teamId).toBeUndefined(); await w.lm.setPref(2, { teamId: w.gs.id }); await w.lf.setCfg({ testers: [1], enabled: false }, 'a', 'test hesabı'); const em: string[] = []; w.lm.emit = (_t, e) => em.push(e.kind);
    const c: any = await w.lm.testCreate({ homeTeamId: w.gs.id, status: 'live', minute: 1 }, 'a'); expect(c.ok).toBe(true); await w.lm.testAction(c.id, 'goal_home', 'a'); const v: any = await w.lm.publicView(1); expect(v.visible).toBe(true); expect(v.test).toBe(true); expect(v.match.score).toEqual([1, 0]); expect(v.match.label).toContain('GERÇEK MAÇ');
    expect((await w.lm.publicView(2)).visible).toBe(false); expect(em).toEqual([]); expect(await w.lm.view(w.gs.id)).toBeUndefined(); expect((await w.st.kvList('lf:view:')).length).toBe(0); expect((await w.lm.rivalQueue()).length).toBe(0);
    for (const a of ['minute', 'ht', 'second_half', 'end', 'postpone', 'cancel', 'stale', 'disconnect']) expect((await w.lm.testAction(c.id, a, 'a')).ok).toBe(true); expect((await w.lm.testAction(c.id, 'zzz', 'a')).ok).toBe(false); await w.lm.testAction(c.id, 'reset', 'a'); expect((await w.lm.publicView(1)).visible).toBe(false);
  });
  it('yetki ayrımı: kaynak ekleme, yayın, test ve okuma ayrı izinler; owner hepsi', () => {
    expect(permFor('GET', '/admin/lf/teams')).toBe('live.read'); expect(permFor('POST', '/admin/lf/source')).toBe('live.source'); expect(permFor('POST', '/admin/lf/source/SRC-1/publish')).toBe('live.publish'); expect(permFor('POST', '/admin/lf/team/FT-00001/status')).toBe('live.publish'); expect(permFor('POST', '/admin/lf/tests')).toBe('live.test'); expect(permFor('POST', '/admin/lf/tests/T1/goal_home')).toBe('live.test');
    expect(can(['support'], 'live.test' as any)).toBe(false); expect(can(['ops'], 'live.test' as any)).toBe(true); expect(can(['ops'], 'live.publish' as any)).toBe(false); expect(can(['economy'], 'live.publish' as any)).toBe(true); expect(can(['owner'], 'live.source' as any)).toBe(true);
  });
  it('sorgu aralığı politikası: bilinen maç yok 30 dk (6 saat yalnız maç >24 sa), başlamadan önce kısalt, son 10 dk 60 sn, canlı kaynak ayarı, devre arası ≥60, yavaş kaynak sınırı uygulanır', () => {
    const s = { intervalSec: 30, minIntervalSec: 30 } as any; const n = Date.parse('2026-12-15T12:00:00Z'); expect(pollDelaySec(s, undefined, n)).toBe(1800); expect(pollDelaySec(s, { status: 'planned', startUtc: n + 30 * 3600_000 }, n)).toBe(6 * 3600); expect(pollDelaySec(s, { status: 'planned', startUtc: n + 15 * 60_000 }, n)).toBe(300); expect(pollDelaySec(s, { status: 'planned', startUtc: n - 2 * 60_000 }, n)).toBe(30); expect(pollDelaySec(s, { status: 'planned', startUtc: n + 5 * 3600_000 }, n)).toBe(1800); expect(pollDelaySec(s, { status: 'planned', startUtc: n + 5 * 60_000 }, n)).toBe(60); expect(pollDelaySec(s, { status: 'live' }, n)).toBe(30); expect(pollDelaySec(s, { status: 'ht' }, n)).toBe(60); expect(pollDelaySec({ intervalSec: 120, minIntervalSec: 120 } as any, { status: 'live' }, n)).toBe(120);
  });
});
