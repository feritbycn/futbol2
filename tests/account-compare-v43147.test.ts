import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { checksum } from '@fi/shared';
const realFetch = globalThis.fetch;
const mem = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } };
(globalThis as any).window ??= { addEventListener() {} }; (globalThis as any).document ??= { addEventListener() {}, visibilityState: 'visible', documentElement: {} };
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
// Sahte sunucu: bulutta FARKLI bir kayıt (rev 9) var. force=false → 409; force=true → yazılır.
let cloud: { meta: any; env: any } | null = null; let net: 'ok' | 'down' = 'ok'; let corrupt = false; const puts: any[] = [];
const fakeFetch = async (u: string, init: any) => {
  if (net === 'down') throw new Error('net'); const j = (status: number, d: any) => ({ ok: status < 300, status, json: async () => d });
  if (u.endsWith('/api/cloudsave/meta')) return j(200, { meta: cloud ? cloud.meta : null });
  if (u.endsWith('/api/cloudsave') && init.method === 'PUT') { const b = JSON.parse(init.body); puts.push(b); if (!b.force && cloud && cloud.meta.rev !== b.baseRev) return j(409, { error: 'conflict', remote: cloud.meta }); cloud = { meta: { rev: (cloud?.meta.rev || 0) + 1, sum: b.env.sum, ts: 1, device: 'd', size: 1, savedAt: 5 }, env: b.env }; return j(200, { meta: cloud.meta }); }
  if (u.endsWith('/api/cloudsave') && (!init || !init.method || init.method === 'GET')) { if (!cloud) return j(404, { error: 'none' }); return j(200, { ...cloud.env, sum: corrupt ? 'bozuk' : cloud.env.sum, meta: cloud.meta }); }
  return j(404, {});
};
const seed = async () => {
  const SG = await import('../web-app/src/game/saveguard'); const online = await import('../web-app/src/game/online'); const CS = await import('../web-app/src/game/cloudsave');
  SG.write(JSON.stringify({ username: 'Bulut', club: { name: 'TURKUAZ.FC' }, money: 79_500_000_000 }), { force: true }); cloud = { meta: { rev: 9, sum: SG.localMeta()!.sum, ts: 1, device: 'x', size: 1, savedAt: 7 }, env: JSON.parse(SG.exportText()!) };
  SG.write(JSON.stringify({ username: 'Misafir5069', club: { name: 'Misafir5069 FK' }, money: 154_136 }), { force: true }); online.setSess({ url: 'https://s.test', token: 'T', username: 'Ali', id: 7 });
  return { SG, online, CS, cloudSum: cloud!.meta.sum as string };
};
beforeEach(() => { mem.clear(); cloud = null; net = 'ok'; corrupt = false; puts.length = 0; vi.stubGlobal('fetch', fakeFetch); });

describe('V4.3.147: takım kurulmadan hesap ekranı', () => {
  it("FREE_SCREENS 'account' içerir; takımsız oyuncu Hesabım'a girebilir, diğer ekranlar kilitli kalır", async () => {
    const { FREE_SCREENS, needsTeam } = await import('../web-app/src/game/manager.ts');
    expect(FREE_SCREENS.has('account')).toBe(true); expect(needsTeam({ pendingClub: true }, 'account')).toBe(false); expect(needsTeam({ pendingClub: true }, 'transfer')).toBe(true); expect(needsTeam({ pendingClub: false }, 'transfer')).toBe(false);
  });
});
describe('V4.3.147: çıkışta 409 → karşılaştırma, seçim olmadan hiçbir şey değişmez', () => {
  it('çakışmada çıkış yapılmaz; uzak kayıt bilgisi döner; yerel/bulut/oturum dokunulmaz', async () => {
    const { SG, online, cloudSum } = await seed(); const { signOutSafely } = await import('../web-app/src/game/accountOps'); const before = SG.localMeta()!.sum;
    const r: any = await signOutSafely(); expect(r).toMatchObject({ ok: false, reason: 'conflict' }); expect(r.remote.rev).toBe(9);
    expect(online.getSess()).not.toBeNull(); expect(SG.localMeta()!.sum).toBe(before); expect(cloud!.meta.sum).toBe(cloudSum); expect(puts.every((p) => p.force === false)).toBe(true);
  });
  it('"Bu cihazdaki kaydı koru": zorla yazılır, sunucudan doğrulanır, sonra çıkış; yerel kayıt ve arşiv kalır', async () => {
    const { SG, online } = await seed(); const { resolveSignOutConflict } = await import('../web-app/src/game/accountOps'); const local = SG.localMeta()!.sum;
    const r = await resolveSignOutConflict('device', 9); expect(r.ok).toBe(true); expect(online.getSess()).toBeNull(); expect(cloud!.meta.sum).toBe(local); expect(SG.localMeta()!.sum).toBe(local); expect(mem.get('fi-signout-archive:7')).toBeTruthy(); expect(puts.at(-1).force).toBe(true);
  });
  it('"Bulut kaydını kullan": yerel kopya arşivlenir, bulut kaydı doğrulanarak yüklenir, sonra çıkış; bulut değişmez', async () => {
    const { SG, online, cloudSum } = await seed(); const { resolveSignOutConflict } = await import('../web-app/src/game/accountOps'); const localRaw = SG.exportText()!;
    const r = await resolveSignOutConflict('cloud', 9); expect(r.ok).toBe(true); expect(online.getSess()).toBeNull();
    expect(JSON.parse(JSON.parse(SG.exportText()!).data).club.name).toBe('TURKUAZ.FC'); expect(JSON.parse(mem.get('fi-conflict-local:7')!).sum).toBe(JSON.parse(localRaw).sum); expect(cloud!.meta.sum).toBe(cloudSum); expect(puts.length).toBe(0);
  });
  it('ağ kesintisi: iki seçimde de oturum açık kalır, yerel kayıt değişmez, hata döner', async () => {
    for (const ch of ['device', 'cloud'] as const) {
      mem.clear(); const { SG, online } = await seed(); const { resolveSignOutConflict } = await import('../web-app/src/game/accountOps'); const before = SG.localMeta()!.sum; net = 'down';
      const r: any = await resolveSignOutConflict(ch, 9); expect(r).toMatchObject({ ok: false, reason: 'offline' }); expect(online.getSess()).not.toBeNull(); expect(SG.localMeta()!.sum).toBe(before); net = 'ok';
    }
  });
  it('bulut kaydı bozuksa yüklenmez: oturum açık, yerel kayıt aynı', async () => {
    const { SG, online } = await seed(); const { resolveSignOutConflict } = await import('../web-app/src/game/accountOps'); const before = SG.localMeta()!.sum; corrupt = true;
    const r: any = await resolveSignOutConflict('cloud', 9); expect(r.ok).toBe(false); expect(online.getSess()).not.toBeNull(); expect(SG.localMeta()!.sum).toBe(before);
  });
  it('başka işlem sürerken ikinci tıklama yok sayılır (çift gönderim yok)', async () => {
    const { online } = await seed(); const { resolveSignOutConflict } = await import('../web-app/src/game/accountOps'); const a = resolveSignOutConflict('device', 9); const b = await resolveSignOutConflict('device', 9); expect(b).toMatchObject({ ok: false, reason: 'busy' }); await a; expect(online.getSess()).toBeNull();
  });
});
describe('V4.3.147: arayüz sözleşmesi (kaynak)', () => {
  it('karşılaştırma penceresi: mavi yerel / altın bulut kart, gerekli alanlar ve düğme metinleri', () => {
    const c = rd('web-app/src/ui/AccountCompare.tsx'), css = rd('web-app/src/styles.css');
    for (const t of ['Takım henüz kurulmadı', "'Seviye'", "'Altın'", "'Elmas'", "'Sezon'", "'Klan'", 'Emblem', 'Vazgeç']) expect(c).toContain(t);
    expect(css).toMatch(/\.acc-card\{[^}]*#2c5bd6/); expect(css).toMatch(/\.acc-cloud\{border-color:#f0b429\}/); expect(css).toMatch(/\.acc-cta\.cloud\{[^}]*#ffd24a/);
    const lc = rd('web-app/src/screens/accountConflict.tsx'); for (const t of ['Mevcut hesapla devam et', 'Bulut hesabıyla devam et', 'Bulut hesabı']) expect(lc).toContain(t);
    const so = rd('web-app/src/ui/SignOutDialog.tsx'); for (const t of ['Kayıt çakışması', 'Bu cihazdaki kaydı koru', 'Bulut kaydını kullan', 'Seçilen kayıt doğrulandıktan sonra çıkış yapılır.']) expect(so).toContain(t);
  });
  it('"Mevcut hesapla devam et" sunucuya dokunmaz; bulut seçimi yedek+doğrulamalı switchAccount kullanır; Vazgeç değişiklik yapmaz', () => {
    const lc = rd('web-app/src/screens/accountConflict.tsx'); const kd = lc.slice(lc.indexOf('const keepDevice'), lc.indexOf('const keepCloud'));
    expect(kd).not.toMatch(/resolve|switchAccount|setSave|cloudPush|setSess/); expect(lc).toContain('O.switchAccount'); expect(lc).toContain('onCancel={onClose}'); expect(lc).not.toMatch(/keep_device/);
    expect(rd('web-app/src/game/oauthClient.ts')).toMatch(/backup_unverified/); // switchAccount: yedek doğrulanmadan geçiş yok
  });
  it('panel ve Hesabım çakışmada doğrudan pencere açar (yalnız bildirim değil); eski satır içi kart kalktı', () => {
    const p = rd('web-app/src/screens/accountPanel.tsx'), a = rd('web-app/src/screens/account.tsx');
    expect(p).toContain('<LoginConflict'); expect(p).not.toContain("go('account'); }"); expect(p).not.toContain('setPendingConflict'); expect(a).toContain('<LoginConflict'); expect(a).not.toContain('keepDevice');
  });
  it('çıkış penceresi 409\'da hata yerine karşılaştırmayı açar', () => {
    const so = rd('web-app/src/ui/SignOutDialog.tsx'); expect(so).toContain("r.reason === 'conflict'"); expect(so).toContain('resolveSignOutConflict'); expect(so).not.toMatch(/window\.confirm|confirm\(/);
  });
});
describe('V4.3.147: sunucu özeti kulüp görünümü + sezon + takım durumu içerir', () => {
  it('buluttaki kayıttan amblem/renk/sezon/pendingClub türetilir; bozuk kayıt özeti bozmaz', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => realFetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
    const reg: any = await (await j('POST', '/api/register', { username: 'Gorunum', password: 'secret1' })).json(); const h = { authorization: `Bearer ${reg.token}` };
    const put = async (data: string, base0: number) => (await j('PUT', '/api/cloudsave', { baseRev: base0, env: { schema: 1, rev: 1, ts: 1, device: 'd', sum: checksum(data), data } }, h)).status;
    expect(await put(JSON.stringify({ season: 3, pendingClub: false, club: { name: 'TURKUAZ.FC', colors: ['#9b1c1c', '#ffcc00'], emblem: { shape: 1, icon: 2, pattern: 1 }, logo: 'x' } }), 0)).toBe(200);
    const s1: any = (await (await j('GET', '/api/me/identities', undefined, h)).json()).summary; expect(s1).toMatchObject({ season: 3, pendingClub: false, colors: ['#9b1c1c', '#ffcc00'], emblem: { shape: 1, icon: 2, pattern: 1 } });
    expect(await put(JSON.stringify({ season: 1, pendingClub: true, club: { name: 'X', colors: ['javascript:1', 'red'], emblem: { shape: 'a' } } }), 1)).toBe(200);
    const s2: any = (await (await j('GET', '/api/me/identities', undefined, h)).json()).summary; expect(s2.pendingClub).toBe(true); expect(s2.colors).toBeUndefined(); expect(s2.emblem).toBeUndefined(); server.close();
  });
});
describe('V4.3.148: giriş sayfası Chrome sekmesi bırakmaz', () => {
  it('uygulamada Custom Tab (@capacitor/browser) kullanılır, giriş bitince kapatılır; web yolu eşzamanlı window.open', () => {
    const o = rd('web-app/src/game/oauthClient.ts'); expect(o).toContain("import('@capacitor/browser')"); expect(o).toContain('Browser.open'); expect(o).toContain('closeExternal()'); expect(o).toMatch(/finally \{ closeExternal\(\); \}/);
    const f = o.slice(o.indexOf('export function openExternal'), o.indexOf('export function closeExternal')); expect(f.indexOf('isNative()')).toBeLessThan(f.indexOf('window.open')); // web'de async öncesi yok: açılır pencere engeli tetiklenmez
    expect(rd('web-app/package.json')).toContain('@capacitor/browser'); expect(rd('.github/workflows/android.yml')).toContain('npx cap sync android');
  });
});
describe('V4.3.148: giriş/bağlama başarı bildirimi', () => {
  const setup = async (idn: any) => { mem.clear(); const online = await import('../web-app/src/game/online'); online.setSess({ url: 'https://s.test', token: 'T', username: 'Ali', id: 7 });
    vi.stubGlobal('fetch', async (u: string) => ({ ok: idn !== null, status: idn ? 200 : 0, json: async () => idn ?? {} })); const m = await import('../web-app/src/game/authToast'); m.useAuthToast.getState().hide(); return m; };
  it('sunucu kimliği geri okunup doğrulanırsa gösterilir; e-posta sunucudan maskeli gelir; giriş/bağlama metinleri ayrı', async () => {
    const m = await setup({ identities: [{ provider: 'google', email: 'fe*****@gmail.com', at: 1 }], summary: { id: 7, username: 'a' } });
    expect(await m.announceAuth('google', 'link')).toBe(true); expect(m.useAuthToast.getState().t).toMatchObject({ kind: 'link', provider: 'google', email: 'fe*****@gmail.com' });
    expect(await m.announceAuth('google', 'login')).toBe(true); expect(m.useAuthToast.getState().t?.kind).toBe('login');
    const ui = rd('web-app/src/ui/AuthToast.tsx'); expect(ui).toContain('Giriş başarılı'); expect(ui).toContain('hesabın bağlandı'); expect(ui).toContain('Bağlı'); expect(ui).toContain('GoogleLogo');
  });
  it('sunucu doğrulamıyorsa (bağlantı yok / sunucuda görünmüyor) başarı bildirimi GÖSTERİLMEZ', async () => {
    let m = await setup({ identities: [], summary: { id: 7 } }); expect(await m.announceAuth('google', 'link')).toBe(false); expect(m.useAuthToast.getState().t).toBeNull();
    m = await setup(null); expect(await m.announceAuth('google', 'link')).toBe(false); expect(m.useAuthToast.getState().t).toBeNull();
  });
  it('düğmesiz, 3 sn kendiliğinden kapanır, dokunuşu engellemez; başarı akışları eski diyaloğu değil bildirimi kullanır; çakışmada başarı gösterilmez', () => {
    const ui = rd('web-app/src/ui/AuthToast.tsx'), css = rd('web-app/src/styles.css'), at = rd('web-app/src/game/authToast.ts'); expect(ui).not.toMatch(/<button|Tamam|Sonraki adım|otomatik olarak kapan/); expect(at).toContain('AUTH_TOAST_MS = 3000'); expect(css).toMatch(/\.aut\{[^}]*pointer-events:none/);
    for (const f of ['screens/accountPanel.tsx', 'screens/account.tsx', 'screens/onboarding.tsx']) { const s = rd('web-app/src/' + f); expect(s).toContain('announceAuth'); expect(s).not.toContain('successSpec'); }
    const p = rd('web-app/src/screens/accountPanel.tsx'); expect(p.indexOf("r.kind === 'conflict'")).toBeGreaterThan(p.indexOf("r.kind === 'linked'")); expect(p).not.toMatch(/yedeklendi/);
    expect(rd('web-app/src/App.tsx')).toContain('<AuthToastHost />');
  });
  it('ilk takım kurulumunda forma renkleri varsayılan kırmızı + beyaz (paletteki seçili değerler)', () => {
    const o = rd('web-app/src/screens/onboarding.tsx'); expect(o).toContain("useState('#c0392b'), [c2, setC2] = useState('#ecf0f1')"); expect(o).toMatch(/PALETTE = \['#c0392b'.*'#ecf0f1'/);
  });
});
describe('V4.3.151: canlı maç ekranında da arka plandaki maç bildirimleri', () => {
  it('bildirim üretimi canlı ekranda kapatılmaz; MatchToast canlı skor şeridine (.lv-score) bağlanır; ses çift çalmaz', () => {
    const m = rd('web-app/src/game/matchservice.ts'); expect(m).not.toMatch(/st\.screen === 'live' \|\| !st\.save/); expect(m).toMatch(/if \(!st\.save\) return; const mode/);
    expect(rd('web-app/src/ui/toastAnchor.ts')).toContain('.lv-score'); expect(rd('web-app/src/ui/MatchToast.tsx')).toMatch(/screenNow !== 'live' && t\.snd/);
  });
});
describe('V4.3.152: Google bağlı hesap artık misafir sayılmaz (arkadaş ekleme vb.)', () => {
  it('sunucu: bağlama misafiri yükseltir (yalnız-OAuth işaretiyle); bağlantısı olmayan misafir yükseltilmez; tekrar çağrı zararsız; son giriş yolu kaldırılamaz', async () => {
    const { OAuth } = await import('../server/src/oauth'); const store = new MemoryStore();
    const o = new OAuth({ store, now: () => 1, sign: () => 't', randomHash: async () => 'h', summary: async (id: number) => ({ id, username: 'u' }), banInfo: async () => null, sid: () => 's' } as any, { publicUrl: 'https://x.test' } as any);
    const g: any = await store.createUser({ username: 'Misafir9', passHash: 'h', guest: true }); expect(await o.promoteGuest(g.id)).toBe(false); expect((await store.byId(g.id))!.guest).toBe(true);
    await o.link(g.id, { provider: 'google', sub: 'G9', email: 'a**@x.com', at: 1 }); expect((await store.byId(g.id))!.guest).toBe(false); expect(await store.kvGet(`oauthonly:${g.id}`)).toBeTruthy();
    expect(await o.promoteGuest(g.id)).toBe(false); expect(await o.unlinkSelf(g.id, 'google')).toBe('last_login');
    const n: any = await store.createUser({ username: 'Normal9', passHash: 'h', guest: false }); await o.link(n.id, { provider: 'google', sub: 'N9', at: 1 }); expect(await store.kvGet(`oauthonly:${n.id}`)).toBeFalsy(); expect(await o.unlinkSelf(n.id, 'google')).toBe('ok');
  });
  it("sunucu: zaten bağlı eski misafir hesap /api/me/identities çağrısında düzelir (özet guest=false)", async () => {
    const store = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => realFetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
    const reg: any = await (await j('POST', '/api/register', { username: 'EskiMis', password: 'secret1', guest: true })).json(); const h = { authorization: `Bearer ${reg.token}` };
    expect(((await (await j('GET', '/api/me/identities', undefined, h)).json()) as any).summary.guest).toBe(true);
    await store.kvPut(`oidl:${reg.user?.id ?? (await store.byName('EskiMis'))!.id}`, [{ provider: 'google', sub: 'S', email: 'a**@x.com', at: 1 }]);
    expect(((await (await j('GET', '/api/me/identities', undefined, h)).json()) as any).summary.guest).toBe(false); server.close();
  });
  it('istemci: sunucu guest=false derse yerel bayrak kalkar; çevrimdışı/hatada değişmez; sunucu hâlâ misafir diyorsa değişmez', async () => {
    const online = await import('../web-app/src/game/online'); const { useStore } = await import('../web-app/src/game/store'); const G = await import('../web-app/src/game/state'); const { reconcileGuest } = await import('../web-app/src/game/accountFlow');
    const setup = (guest: boolean) => { mem.clear(); online.setSess({ url: 'https://s.test', token: 'T', username: 'Ali', id: 7 }); const s: any = G.newSave({ lang: 'tr', username: 'x', guest: true, club: { name: 'A FK', short: 'AFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#c0392b', '#ecf0f1'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } }); useStore.getState().setSave(s); expect((useStore.getState().save as any).guest).toBe(true); };
    const ans = (guest: boolean | 'down') => vi.stubGlobal('fetch', async () => { if (guest === 'down') throw new Error('net'); return { ok: true, status: 200, json: async () => ({ identities: [{ provider: 'google', at: 1 }], summary: { id: 7, username: 'a', guest } }) }; });
    setup(true); ans('down'); expect(await reconcileGuest()).toBe(false); expect((useStore.getState().save as any).guest).toBe(true);
    ans(true); expect(await reconcileGuest()).toBe(false); expect((useStore.getState().save as any).guest).toBe(true);
    ans(false); expect(await reconcileGuest()).toBe(true); expect((useStore.getState().save as any).guest).toBe(false);
    expect(await reconcileGuest()).toBe(false);
  });
  it('arayüz: arkadaşlar ekranı, panel ve girişten sonra doğrulanmış bayrak düzeltmesi çağrılır', () => {
    for (const f of ['screens/friends.tsx', 'screens/accountPanel.tsx', 'game/authToast.ts', 'game/adminSync.ts']) expect(rd('web-app/src/' + f)).toContain('reconcileGuest');
  });
});
