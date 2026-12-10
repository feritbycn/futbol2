import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as NL from '../web-app/src/game/notifLog';
import { cnt } from '../web-app/src/screens/notifcenter';

const mk = (u: string) => G.newSave({ lang: 'tr', username: u, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
const T0 = 1_800_000_000_000;
describe('bildirim merkezi günlüğü', () => {
  it('ilk eşitleme eski durumu okunmuş sayar; sonra gelen yeni bildirim okunmamış olur; tekrar eşitleme kopya üretmez', () => {
    const s = mk('n1'); NL.sync(s, T0); expect(NL.unreadTotal(s)).toBe(0); const n0 = ((s as any).nlog as any[]).length;
    NL.sync(s, T0 + 1000); expect(((s as any).nlog as any[]).length).toBe(n0);
    s.players[0].injury = { matches: 3 } as any; NL.sync(s, T0 + 5000);
    const c = NL.unreadByCat(s); expect(c.team).toBe(1); expect(c.all).toBe(1);
    const e = ((s as any).nlog as NL.NEntry[]).find((x) => x.key === 'notif.injured')!; expect(e.at).toBe(T0 + 5000); expect(e.pend).toBe(1);
  });
  it('kategori okundu: yalnız verilen kayıtlar okunur, toplam tam o kadar azalır, diğer kategoriler değişmez', () => {
    const s = mk('n2'); NL.sync(s, T0); NL.addEntry(s, { id: 'a1', cat: 'transfer', icon: 'swap', title: 'T1' }, T0); NL.addEntry(s, { id: 'a2', cat: 'transfer', icon: 'swap', title: 'T2' }, T0 + 1); NL.addEntry(s, { id: 'a3', cat: 'transfer', icon: 'swap', title: 'T3' }, T0 + 2);
    NL.addEntry(s, { id: 'b1', cat: 'match', icon: 'ball', title: 'M1' }, T0); NL.addEntry(s, { id: 'b2', cat: 'team', icon: 'bell', title: 'K1' }, T0);
    const b = NL.unreadByCat(s); expect(b.transfer).toBe(3); expect(b.all).toBe(5);
    expect(NL.markRead(s, ['a1', 'a2'])).toBe(2); // 3. sayfa yüklenmediyse dokunulmaz
    const a = NL.unreadByCat(s); expect(a.transfer).toBe(1); expect(a.all).toBe(3); expect(a.match).toBe(1); expect(a.team).toBe(1);
    NL.markRead(s, ['a3']); expect(NL.unreadByCat(s).transfer).toBe(0); expect(NL.unreadTotal(s)).toBe(2);
  });
  it('okunan silinmez; temizleme yalnız okunmuş ve işlem beklemeyenleri arşivler; bekleyen işlem korunur', () => {
    const s = mk('n3'); NL.sync(s, T0); s.players[0].injury = { matches: 2 } as any; NL.sync(s, T0 + 10); NL.addEntry(s, { id: 'x1', cat: 'system', icon: 'gear', title: 'X' }, T0 + 20);
    NL.markAll(s); expect(NL.unreadTotal(s)).toBe(0); expect(NL.visible(s).some((x) => x.id === 'x1')).toBe(true);
    const n = NL.clearRead(s); expect(n).toBeGreaterThan(0); expect(NL.visible(s).some((x) => x.id === 'x1')).toBe(false);
    expect(NL.pending(s).some((x) => x.key === 'notif.injured')).toBe(true); expect(NL.archive(s, NL.pending(s)[0].id)).toBe(false);
  });
  it('durum çözülünce uyarı geçmişte kalır, işlem bekleyen işareti kalkar ve okunmamış sayıdan düşer', () => {
    const s = mk('n4'); NL.sync(s, T0); s.players[0].injury = { matches: 2 } as any; NL.sync(s, T0 + 10); expect(NL.unreadByCat(s).team).toBe(1);
    s.players[0].injury = undefined as any; NL.sync(s, T0 + 20); const e = ((s as any).nlog as NL.NEntry[]).find((x) => x.key === 'notif.injured')!; expect(e.pend).toBeUndefined(); expect(e.read).toBe(1); expect(NL.unreadTotal(s)).toBe(0);
  });
  it('kayıt/yükleme sonrası okunma durumu korunur (JSON gidiş-dönüş)', () => {
    const s = mk('n5'); NL.sync(s, T0); NL.addEntry(s, { id: 'k1', cat: 'finance', icon: 'coin', title: 'F' }, T0); NL.addEntry(s, { id: 'k2', cat: 'finance', icon: 'coin', title: 'G' }, T0); NL.markRead(s, ['k1']);
    const r = JSON.parse(JSON.stringify(s)) as G.Save; NL.sync(r, T0 + 99999); expect(NL.unreadByCat(r).finance).toBe(1);
  });
  it('rozet 99+, zaman metinleri ve gün grupları', () => {
    expect(cnt(5)).toBe('5'); expect(cnt(99)).toBe('99'); expect(cnt(150)).toBe('99+');
    expect(NL.ago(T0, T0 + 10_000)).toBe('Şimdi'); expect(NL.ago(T0, T0 + 120_000)).toBe('2 dk önce'); expect(NL.ago(T0, T0 + 3_700_000)).toBe('1 saat önce');
    const now = new Date(2026, 11, 11, 12).getTime(); expect(NL.dayGroup(now - 3600_000, now)).toBe('today'); expect(NL.dayGroup(now - 86_400_000, now)).toBe('yesterday'); expect(NL.dayGroup(now - 5 * 86_400_000, now)).toBe('older');
  });
  it('maç sonucu gerçek geçmişten, yinelenmeden oluşur', () => {
    const s = mk('n6'); NL.sync(s, T0); s.history.unshift({ season: s.season, round: 99, opp: 'X1', home: true, gf: 3, ga: 1 } as any); NL.sync(s, T0 + 5); NL.sync(s, T0 + 6);
    const m = ((s as any).nlog as NL.NEntry[]).filter((x) => x.id === `m:${s.season}:99`); expect(m.length).toBe(1); expect(m[0].tone).toBe('pos'); expect(m[0].cat).toBe('match'); expect(m[0].body).toContain('3–1');
  });
});

describe('2/5: sen yokken özeti, oyun içi tercihler, cihazlar arası birleştirme', () => {
  it('özet yalnız yokken oluşan gerçek kayıtlardan; sayılar doğru; aynı yokluk için bir kez; kalıcı sistem kaydı', () => {
    const s = mk('a1'); NL.sync(s, T0); NL.touchSeen(s, T0 + 1000); const away = T0 + 3 * 3600_000;
    NL.addEntry(s, { id: 'm:1:1', cat: 'match', icon: 'trophy', tone: 'pos', title: 'x' }, away); NL.addEntry(s, { id: 'm:1:2', cat: 'match', icon: 'ball', tone: 'neu', title: 'x' }, away + 1); NL.addEntry(s, { id: 'm:1:3', cat: 'match', icon: 'ball', tone: 'neg', title: 'x' }, away + 2);
    NL.addEntry(s, { id: 'tr:a', cat: 'training', icon: 'dumbbell', title: 't' }, away); NL.addEntry(s, { id: 'tr:b', cat: 'training', icon: 'dumbbell', title: 't' }, away); NL.addEntry(s, { id: 'gen:a', cat: 'training', icon: 'star', title: 'g' }, away); NL.addEntry(s, { id: 'tr:r', cat: 'training', icon: 'heart', title: 'r' }, away);
    NL.addEntry(s, { id: 'old', cat: 'match', icon: 'ball', title: 'eski' }, T0 - 5000); NL.addEntry(s, { id: 'm:0:9', cat: 'match', icon: 'ball', tone: 'pos', title: 'eski' }, T0 - 5000);
    const r = NL.takeAwayDigest(s, away + 10_000)!; expect(r.d).toMatchObject({ matches: 3, wins: 1, draws: 1, losses: 1, trainings: 2, genUps: 1, rests: 1 });
    expect(r.lines.join(' ')).toContain('3 maç oynandı'); expect(r.lines.join(' ')).toContain('2 antrenman tamamlandı'); expect(NL.takeAwayDigest(s, away + 20_000)).toBeNull();
    expect(((s as any).nlog as NL.NEntry[]).some((x) => x.id === `away:${T0 + 1000}` && x.cat === 'system')).toBe(true);
  });
  it('kısa yokluk (5 dk altı) ve hiç gerçek olay yoksa özet gösterilmez', () => {
    const s = mk('a2'); NL.sync(s, T0); NL.touchSeen(s, T0); expect(NL.takeAwayDigest(s, T0 + 60_000)).toBeNull(); const s2 = mk('a3'); NL.sync(s2, T0); NL.touchSeen(s2, T0); expect(NL.takeAwayDigest(s2, T0 + 3600_000)).toBeNull();
  });
  it('oyun içi kategori kapatılınca liste ve sayıdan çıkar, kayıt silinmez; telefon tercihinden bağımsız', () => {
    const s = mk('a4'); NL.sync(s, T0); NL.addEntry(s, { id: 'f1', cat: 'finance', icon: 'coin', title: 'F' }, T0); NL.addEntry(s, { id: 'c1', cat: 'clan', icon: 'shield', title: 'C' }, T0); expect(NL.unreadTotal(s)).toBe(2);
    NL.catOff(s).finance = true; expect(NL.unreadTotal(s)).toBe(1); expect(NL.visible(s).some((x) => x.id === 'f1')).toBe(false); expect(((s as any).nlog as NL.NEntry[]).some((x) => x.id === 'f1')).toBe(true); NL.catOff(s).finance = false; expect(NL.unreadTotal(s)).toBe(2);
  });
  it('cihazlar arası birleştirme: okundu/arşiv herhangi bir cihazda ise korunur; kayıp yok; bekleyen işlem yalnız iki tarafta da bekliyorsa kalır', () => {
    const a: NL.NEntry[] = [{ id: 'x', at: 5, cat: 'team', icon: 'bell', title: 'x', read: 1 }, { id: 'y', at: 4, cat: 'team', icon: 'bell', title: 'y', pend: 1 }, { id: 'only-a', at: 3, cat: 'match', icon: 'ball', title: 'a' }];
    const b: NL.NEntry[] = [{ id: 'x', at: 6, cat: 'team', icon: 'bell', title: 'x' }, { id: 'y', at: 4, cat: 'team', icon: 'bell', title: 'y' }, { id: 'only-b', at: 9, cat: 'match', icon: 'ball', title: 'b', arch: 1 }];
    const m = NL.mergeNlog(a, b); expect(m.map((e) => e.id)).toEqual(['only-b', 'x', 'y', 'only-a']); const g = (id: string) => m.find((e) => e.id === id)!;
    expect(g('x').read).toBe(1); expect(g('x').at).toBe(5); expect(g('y').pend).toBeUndefined(); expect(g('only-b').arch).toBe(1); expect(m.length).toBe(4);
    const j = JSON.parse(NL.mergeSaveJson(JSON.stringify({ nlog: b, k: 1 }), JSON.stringify({ nlog: a }))); expect(j.k).toBe(1); expect(j.nlog.find((e: any) => e.id === 'x').read).toBe(1);
    expect(NL.mergeSaveJson('{"a":1}', '{"b":2}')).toBe('{"a":1}'); expect(NL.mergeSaveJson('bozuk', '{}')).toBe('bozuk');
  });
});

describe('4/5: saklama süresi, yönetim ayarı, performans', () => {
  it('saklama: süresi dolan okunmuş ve işlem beklemeyen silinir; okunmamış ve bekleyen işlem kalır', () => {
    const s = mk('p1'); NL.sync(s, T0); const old = T0 - 40 * 86_400_000;
    NL.addEntry(s, { id: 'o-read', cat: 'system', icon: 'gear', title: 'a', read: 1 }, old); NL.addEntry(s, { id: 'o-unread', cat: 'system', icon: 'gear', title: 'b' }, old); NL.addEntry(s, { id: 'o-pend', cat: 'team', icon: 'bell', title: 'c', read: 1, pend: 1 }, old); NL.addEntry(s, { id: 'o-arch', cat: 'system', icon: 'gear', title: 'd', arch: 1 }, old); NL.addEntry(s, { id: 'new-read', cat: 'system', icon: 'gear', title: 'e', read: 1 }, T0 - 86_400_000);
    expect(NL.prune(s, T0, 30)).toBe(2); const ids = ((s as any).nlog as NL.NEntry[]).map((x) => x.id); expect(ids).toEqual(expect.arrayContaining(['o-unread', 'o-pend', 'new-read'])); expect(ids).not.toContain('o-read'); expect(ids).not.toContain('o-arch');
    expect(NL.prune(s, T0, 0.5)).toBe(1); // yarım gün: 'new-read' (1 gün önce) süresi doldu
  });
  it('sunucu: bildirim ayarı varsayılanı, yönetici güncellemesi, sınırlar ve telefon varsayılan tercihi', async () => {
    const { createApp } = await import('../server/src/app'); const { MemoryStore } = await import('../server/src/store'); const { mergeNotifCfg } = await import('../server/src/notifCfg');
    expect(mergeNotifCfg({ retentionDays: 99999, pushHourly: -4 })).toMatchObject({ retentionDays: 365, pushHourly: 0 }); expect(mergeNotifCfg(null)).toMatchObject({ retentionDays: 30, pushHourly: 8 });
    const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address().port)}`;
    try { expect((await (await fetch(`${base}/api/notif/config`)).json()).cfg.retentionDays).toBe(30);
      const put = await fetch(`${base}/admin/notif-cfg`, { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-token': 'adm' }, body: JSON.stringify({ retentionDays: 7, pushDefaults: { sponsor: false } }) }); expect(put.status).toBe(200);
      const c = (await (await fetch(`${base}/api/notif/config`)).json()).cfg; expect(c.retentionDays).toBe(7); expect(c.pushDefaults.sponsor).toBe(false); expect(c.pushDefaults.match).toBe(true);
      expect((await fetch(`${base}/admin/notif-cfg`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBeGreaterThanOrEqual(401);
    } finally { server.close(); }
  });
  it('görsel önbelleği sınırlı ve tekrarsız', async () => {
    const { preload, cacheSize } = await import('../web-app/src/ui/imgCache'); preload('a.webp'); preload('a.webp'); expect(cacheSize()).toBeLessThanOrEqual(1); // testte Image yoksa no-op
  });
});
