import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { PushService, TPL, CATS } from '../server/src/push';
import * as S from '@fi/shared';
import { ensureEco } from '../web-app/src/game/club';
import * as G from '../web-app/src/game/state';
import * as NL from '../web-app/src/game/notifLog';
import * as P from '../web-app/src/game/push';
import * as LNf from '../web-app/src/game/localNotif';
import { phoneStatus } from '../web-app/src/ui/NotifPrefs';
import { useStore } from '../web-app/src/game/store';
const api = vi.fn(); let sess: any = { id: 1 };
vi.mock('../web-app/src/game/online', async (o) => ({ ...(await o() as any), api: (...a: any[]) => api(...a), getSess: () => sess }));
const T0 = Date.now() - 3600_000;
const mk = (n = 'bm') => { const s = G.newSave({ lang: 'tr', username: n, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); NL.sync(s, T0); return s; };
const raw = (s: any): NL.NEntry[] => s.nlog;
const svc = (sent: any[] = []) => new PushService(new MemoryStore(), Date.now, { send: async (token: string, m: any) => { sent.push(m); return 'ok' as const; } } as any, new Set(['clan', 'clanCalendar', 'globalRank', 'friends', 'matches', 'stadium']));
const tok = 't'.repeat(40);

describe('V4.3.216 sunucu: telefon tercihleri gerçek gönderime bağlı', () => {
  it('klan ayrı kategori: kapatılınca klan bildirimi gitmez, turnuva/mesaj gider; kutu kaydı korunur', async () => {
    const sent: any[] = []; const p = svc(sent); await p.register(1, { token: tok, platform: 'android' }); await p.setPrefs(1, { cats: { clan: false } });
    expect(await p.notify(1, 'c1', { tpl: 'clanWarDone', go: 'clan' })).toMatchObject({ push: 'skipped_pref' }); expect(await p.notify(1, 'c2', { tpl: 'matchResult', go: 'clanCalendar', cat: 'clan', params: { kind: 'war', score: '1-0' } })).toMatchObject({ push: 'skipped_pref' }); expect(sent).toHaveLength(0);
    expect(await p.notify(1, 'w1', { tpl: 'wkReward', go: 'globalRank' })).toMatchObject({ push: 'sent' }); expect(await p.notify(1, 'm1', { tpl: 'dm', go: 'friends' })).toMatchObject({ push: 'sent' }); expect((await p.inbox(1)).map((x) => x.cat)).toEqual(['message', 'tournament', 'clan', 'clan']);
  });
  it('eski kullanıcının tercihi korunur: turnuvayı kapatmış kişide klan da kapalı başlar; sonra bağımsızdır', async () => {
    const st = new MemoryStore(); const p = new PushService(st, Date.now, undefined, new Set(['clan'])); await st.kvPut('pushpref:7', { enabled: true, cats: { match: true, tournament: false } });
    expect((await p.prefs(7)).cats).toMatchObject({ clan: false, tournament: false, match: true }); const r = await p.setPrefs(7, { cats: { clan: true } }); expect(r.cats).toMatchObject({ clan: true, tournament: false }); expect((await p.prefs(9)).cats.clan).toBe(true);
  });
  it('oyun içi tercihler hesapta saklanır ve telefon tercihini etkilemez; hiç kaydedilmediyse null', async () => {
    const p = svc(); expect((await p.prefs(1)).inapp).toBeNull(); await p.setPrefs(1, { inapp: { clan: false } }); const r = await p.prefs(1); expect(r.inapp).toEqual({ match: true, transfer: true, team: true, training: true, finance: true, clan: false, system: true }); expect(r.cats.clan).toBe(true);
    await p.setPrefs(1, { cats: { match: false } }); expect((await p.prefs(1)).inapp!.clan).toBe(false);
  });
  it('her şablonun kategorisi tercihlerde var (aksi halde hiç gönderilmezdi)', () => { for (const [k, v] of Object.entries(TPL)) expect(CATS, k).toContain((v as any).cat); });
});
describe('V4.3.216 istemci: tercihler kalıcı ve işlevsel', () => {
  const on = Object.fromEntries(P.PUSH_CATS.map((c) => [c, true])) as any; const inn = { match: true, transfer: true, team: true, training: true, finance: true, clan: true, system: true };
  it('kaydet → kayıt + hesap; bağlantı yoksa bekletilir ve sonraki eşitlemede gönderilir', async () => {
    useStore.getState().setSave(mk()); sess = { id: 1 }; api.mockReset(); api.mockResolvedValue({ ok: false });
    expect(await P.storePrefs({ phone: { ...on, match: false }, inapp: { ...inn, clan: false } })).toBe('offline'); let s: any = useStore.getState().save; expect(P.phoneOn(s, 'match')).toBe(false); expect(NL.catOn(s, 'clan')).toBe(false); expect(s.settings.prefDirty).toBe(1);
    const acc: any = { enabled: true, cats: { ...on }, inapp: null }; api.mockImplementation(async (m: string, _p: string, b: any) => { if (m === 'PUT') { Object.assign(acc.cats, b.cats); acc.inapp = b.inapp; } return { ok: true, data: JSON.parse(JSON.stringify(acc)) }; });
    await P.syncPrefs(); expect(acc.cats.match).toBe(false); expect(acc.inapp.clan).toBe(false); s = useStore.getState().save; expect(s.settings.prefDirty).toBeUndefined(); expect(P.phoneOn(s, 'match')).toBe(false);
  });
  it('yeni cihazda hesaptaki tercih yüklenir (sıfırlanmaz); eski yerel oyun içi tercih hesaba taşınır', async () => {
    useStore.getState().setSave(mk('b2')); api.mockReset(); api.mockResolvedValue({ ok: true, data: { enabled: true, cats: { ...on, clan: false }, inapp: { ...inn, finance: false } } }); await P.syncPrefs(); let s: any = useStore.getState().save; expect(P.phoneOn(s, 'clan')).toBe(false); expect(NL.catOn(s, 'finance')).toBe(false);
    const old = mk('b3'); NL.catOff(old).system = true; useStore.getState().setSave(old); let put: any; api.mockImplementation(async (m: string, _p: string, b: any) => { if (m === 'PUT') put = b; return { ok: true, data: { enabled: true, cats: on, inapp: m === 'PUT' ? b.inapp : null } }; }); await P.syncPrefs(); expect(put.inapp.system).toBe(false); s = useStore.getState().save; expect(NL.catOn(s, 'system')).toBe(false);
  });
  it('telefon kategorisi kapalıysa cihazda zamanlanan hatırlatma da planlanmaz', () => {
    const s: any = mk('b4'); const now = Date.now(); s.nextMatchAt = now + 3600_000; LNf.prefsOf(s).quiet.on = false; expect(LNf.plan(s, now).some((x) => x.cat === 'match')).toBe(true); s.settings.phone = { enabled: true, cats: { match: false } }; expect(LNf.plan(s, now).some((x) => x.cat === 'match')).toBe(false); expect(LNf.plan(s, now).some((x) => x.cat === 'task')).toBe(true); s.settings.phone = { enabled: false, cats: {} }; expect(LNf.plan(s, now)).toEqual([]);
  });
  it('telefon durumu dürüst yazılır', () => {
    const e = { signedIn: true, perm: 'granted', state: 'unavailable' as const }; expect(phoneStatus({ ...e, fcm: 'fcm_not_configured' }).text).toContain('henüz kurulmadı'); expect(phoneStatus({ ...e, fcm: 'configured' }).tone).toBe('warn'); expect(phoneStatus({ ...e, fcm: 'configured', state: 'registered' }).tone).toBe('ok'); expect(phoneStatus({ ...e, perm: 'denied' })).toMatchObject({ tone: 'warn', ask: true }); expect(phoneStatus({ ...e, perm: 'unavailable' }).text).toContain('Tarayıcıda');
  });
});
describe('V4.3.216 bildirim merkezi: birleştirme, sayaç, yönetim', () => {
  const withMatch = () => { const s: any = mk('m1'); s.history = [{ season: s.season, round: 3, opp: s.clubsInLeague.find((x: string) => x !== G.MY_ID), home: true, gf: 6, ga: 0, ev: [] }]; const n = (key: string, round: number) => S.pushNews(ensureEco(s), { key, tone: 'pos', icon: 'trophy', p: { opp: 'X', score: '6–0', name: 'Ali', n: 2 } } as any, s.season, round, true); n('news.bigWin', 3); n('news.winStreak', 3); n('news.injuryNew', 3); NL.sync(s, T0 + 1000); return s; };
  it('aynı maçın sonuç + farklı galibiyet + seri kayıtları tek satır; sakatlık ayrı kalır; kayıtlar silinmez', () => {
    const s = withMatch(); const g = NL.groupsOf(NL.visible(s)); const m = g.find((x) => x.e.id === `m:${s.season}:3`)!; expect(m.sub.map((x) => x.key).sort()).toEqual(['news.bigWin', 'news.winStreak']); expect(g.some((x) => x.e.key === 'news.injuryNew')).toBe(true); expect(raw(s).filter((x) => x.id.startsWith('n:') || x.id.startsWith('m:')).length).toBeGreaterThanOrEqual(4);
    const c = NL.unreadByCat(s); expect(c.match).toBe(1); NL.markRead(s, [m.e.id]); expect(NL.unreadByCat(s).match).toBe(0); expect(m.sub.every((x) => x.read)).toBe(true);
  });
  it('başka maçın serisi/farklı galibiyeti bu maça katılmaz', () => { const s = withMatch(); S.pushNews(ensureEco(s), { key: 'news.bigWin', tone: 'pos', icon: 'trophy', p: { opp: 'Y', score: '5–0' } } as any, s.season, 4, true); NL.sync(s, T0 + 2000); const x = NL.groupsOf(NL.visible(s)); expect(x.filter((g) => g.e.key === 'news.bigWin')).toHaveLength(1); });
  it('ana kayıt temizlenince ayrıntıları da temizlenir; okunmamış ayrıntı varsa olay korunur', () => {
    const s = withMatch(); const id = `m:${s.season}:3`; raw(s).find((x) => x.id === id)!.read = 1; NL.clearRead(s); expect(raw(s).find((x) => x.id === id)!.arch).toBeUndefined(); NL.markRead(s, [id]); NL.clearRead(s); expect(raw(s).filter((x) => x.id === id || x.grp === id).every((x) => x.arch)).toBe(true);
  });
  it('sunucu kopyası (aynı fikstür / aynı antrenman işi) yerel kayda bağlanır', () => {
    const s: any = mk('m2'); NL.addEntry(s, { id: 'tr:J1', cat: 'training', icon: 'dumbbell', title: 'ANTRENMAN TAMAMLANDI', body: 'Ali · Şut +1' }, T0); NL.importInbox(s, [{ id: 'a', key: 'ev:trainDone:tr:J1', tpl: 'trainDone', cat: 'develop', at: T0, title: 'Antrenman tamamlandı', body: 'Ali' }, { id: 'b', key: 'ev:trainDone:tr:J2', tpl: 'trainDone', cat: 'develop', at: T0, title: 'Antrenman tamamlandı', body: 'Veli' }]); expect(NL.unreadByCat(s).training).toBe(2);
  });
  it('alınmamış ödül ve açık teklif okunsa da silinmez; gerçek sonuçla kapanır; ulaşılamayan kaynak değiştirmez', () => {
    const s: any = mk('m3'); NL.importInbox(s, [{ id: 'r', key: 'wkr:9', tpl: 'wkReward', cat: 'tournament', at: T0, title: 'Haftalık ödül', body: '', read: true }, { id: 'o', key: 'td:D1:open', tpl: 'transfer', cat: 'transfer', at: T0, title: 'Transfer', body: '', read: true }, { id: 'z', key: 'td:D2:completed', tpl: 'transfer', cat: 'transfer', at: T0, title: 'Transfer', body: '', read: true }]);
    NL.clearRead(s); const e = (i: string) => raw(s).find((x) => x.id === `srv:${i}`)!; expect(e('r').arch).toBeUndefined(); expect(e('o').arch).toBeUndefined(); expect(e('z').arch).toBe(1); expect(NL.archive(s, 'srv:r')).toBe(false); expect(NL.prune(s, Date.now() + 90 * 86_400_000)).toBeGreaterThan(0); expect(e('r')).toBeTruthy();
    expect(NL.settleSrv(s, {})).toBe(0); expect(NL.settleSrv(s, { rewards: [{ id: '9', state: 'granted' }], deals: [{ id: 'D1', status: 'open' }] })).toBe(0); expect(NL.settleSrv(s, { rewards: [{ id: '9', state: 'claimed' }], deals: [{ id: 'D1', status: 'rejected' }] })).toBe(2); expect(e('r').pend).toBeUndefined();
  });
  it('gelen kutusu iki kez alınınca kopya olmaz; sunucuda okunan burada da okunur', () => { const s: any = mk('m4'); const L = [{ id: 'k', key: 'q', tpl: 'dm', cat: 'message', at: T0, title: 'Mesaj', body: '' }]; NL.importInbox(s, L); expect(NL.missingInbox(s, L)).toEqual([]); NL.importInbox(s, L); expect(raw(s).filter((x) => x.id === 'srv:k')).toHaveLength(1); const R = [{ ...L[0], read: true }]; expect(NL.missingInbox(s, R)).toHaveLength(1); NL.importInbox(s, R); expect(raw(s).find((x) => x.id === 'srv:k')!.read).toBe(1); });
  it('arayüz: onay kutusu yok, anahtar var; sabit alt düğmeler; "Daha Önce"', () => {
    const a = readFileSync('web-app/src/ui/NotifPrefs.tsx', 'utf8'), n = readFileSync('web-app/src/screens/notifcenter.tsx', 'utf8'); expect(a + n).not.toContain('type="checkbox"'); for (const x of ['role="switch"', 'Tümünü Aç', 'Tümünü Kapat', 'Vazgeç', 'Kaydet']) expect(a).toContain(x); for (const x of ['Daha Önce', 'Tümünü okundu işaretle', 'Okunmuşları temizle', 'İşlem Bekleyen', 'ngear']) expect(n).toContain(x);
  });
});
