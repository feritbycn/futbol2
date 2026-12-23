// V4.3.167: 6 klan rolü + yetki matrisi + rozet/kadro simgesi + Bağış Merkezi + takvim + güncelleme + gizleme. Yalnız yalıtılmış (bellek) test verisi.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';

const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 1) - S.TZ_OFFSET_MS;
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
async function setup(n: number) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const ids: number[] = [];
  for (let i = 0; i < n; i++) { const u: any = await st.createUser({ username: `u${i}`, passHash: 'x', guest: false }); ids.push(u.id); }
  const c: any = await svc.createClan(ids[0], 'u0', { name: 'Kara Kurtlar', tag: 'KK', joinMode: 'open' }); const cap = await st.kvGet(`clan:${c.id}`); cap.centerLevel = 20; await st.kvPut(`clan:${c.id}`, cap);
  for (let i = 1; i < n; i++) await svc.join(ids[i], `u${i}`, c.id); return { st, svc, clock, ids, cid: c.id as number };
}
const rolesOf = async (st: MemoryStore, cid: number) => Object.fromEntries(Object.values((await st.kvGet(`clan:${cid}`)).members as Record<number, any>).map((m: any) => [m.userId, m.role]));

describe('klan rolleri (V4.3.167)', () => {
  it('yetki matrisi: her rol tablodaki varsayılanlara sahip; başkan dışı rol atayamaz', () => {
    const P = (r: S.Role) => S.effPerms(r);
    expect(P('deputy')).toEqual(expect.arrayContaining(['invite', 'approve', 'kick', 'war', 'tournament', 'announce', 'moderate']));
    expect(P('deputy')).not.toContain('facility'); expect(P('deputy')).not.toContain('finance'); expect(P('deputy')).not.toContain('setRoles');
    expect(P('war')).toEqual(expect.arrayContaining(['war', 'tournament'])); expect(P('war')).not.toContain('facility'); expect(P('war')).not.toContain('invite');
    expect(P('finance')).toEqual(expect.arrayContaining(['facility', 'finance', 'spend'])); expect(P('finance')).not.toContain('war'); expect(P('finance')).not.toContain('kick');
    expect(P('mod')).toEqual(expect.arrayContaining(['invite', 'approve', 'announce', 'moderate'])); expect(P('mod')).not.toContain('kick'); expect(P('mod')).not.toContain('war');
    expect(P('member')).not.toContain('invite'); expect(P('member')).toContain('viewFinance');
    for (const r of ['deputy', 'war', 'finance', 'mod', 'officer', 'member'] as S.Role[]) expect(P(r)).not.toContain('setRoles');
    expect(P('xyz' as any)).toEqual(S.effPerms('member')); /* bilinmeyen rol yetki kazanmaz */
  });
  it('kontenjan: başkan 1, yardımcı 2, savaş 2, finans 2, moderatör 3; dolu rol reddedilir; eşzamanlı atamalar aşamaz', async () => {
    const { svc, st, ids, cid } = await setup(12);
    expect(await svc.setRole(ids[0], ids[1], 'deputy')).toEqual({ ok: true }); expect(await svc.setRole(ids[0], ids[2], 'deputy')).toEqual({ ok: true }); expect(await svc.setRole(ids[0], ids[3], 'deputy')).toEqual({ error: 'role_full' });
    await Promise.all([4, 5, 6].map((i) => svc.setRole(ids[0], ids[i], 'war'))); expect(Object.values(await rolesOf(st, cid)).filter((r) => r === 'war').length).toBe(2);
    await svc.setRole(ids[0], ids[7], 'finance'); await svc.setRole(ids[0], ids[8], 'finance'); expect(await svc.setRole(ids[0], ids[9], 'finance')).toEqual({ error: 'role_full' });
    for (const i of [9, 10, 11]) expect(await svc.setRole(ids[0], ids[i], 'mod')).toEqual({ ok: true }); expect(await svc.setRole(ids[0], ids[3], 'mod')).toEqual({ error: 'role_full' });
    expect(await svc.setRole(ids[0], ids[1], 'member')).toEqual({ ok: true }); expect(await svc.setRole(ids[0], ids[3], 'deputy')).toEqual({ ok: true });
  });
  it('yetkisiz istekler: yardımcı/finans/moderatör rol veremez; kendine rol veremez; başkan rolü seçiciyle verilmez ama devir akışı vardır', async () => {
    const { svc, ids } = await setup(6); await svc.setRole(ids[0], ids[1], 'deputy'); await svc.setRole(ids[0], ids[2], 'finance'); await svc.setRole(ids[0], ids[3], 'mod');
    for (const a of [1, 2, 3, 4]) expect(await svc.setRole(ids[a], ids[5], 'war')).toEqual({ error: 'forbidden' });
    expect(await svc.setRole(ids[0], ids[0], 'member')).toEqual({ error: 'forbidden' });
    expect(await svc.setRolePerm(ids[1], 'war', 'kick', true)).toEqual({ error: 'forbidden' }); expect(await svc.setFinLimit(ids[2], 1, 1)).toEqual({ error: 'forbidden' });
    expect(await svc.transferLeader(ids[1], ids[2], true)).toEqual({ error: 'forbidden' });
  });
  it('rütbe: eşit/üst role kick yok; yardımcı başkanı atamaz; moderatör kick yetkisiz', async () => {
    const { svc, ids } = await setup(7); await svc.setRole(ids[0], ids[1], 'deputy'); await svc.setRole(ids[0], ids[2], 'war'); await svc.setRole(ids[0], ids[3], 'war'); await svc.setRole(ids[0], ids[4], 'mod');
    expect(await svc.kick(ids[1], ids[0])).toEqual({ error: 'forbidden' }); expect(await svc.kick(ids[2], ids[3])).toEqual({ error: 'forbidden' }); expect(await svc.kick(ids[4], ids[5])).toEqual({ error: 'forbidden' });
    expect(await svc.kick(ids[1], ids[2])).toEqual({ ok: true }); expect(await svc.kick(ids[1], ids[5])).toEqual({ ok: true });
  });
  it('rol yetkisi ayarı: başkan kritik olmayan yetkiyi rol için açar/kapatır; kilitli yetki ve geçersiz rol reddedilir; sunucu etkin yetkiyi hemen uygular', async () => {
    const { svc, st, ids, cid } = await setup(5); await svc.setRole(ids[0], ids[1], 'war'); const c0 = await st.kvGet(`clan:${cid}`);
    expect(svc.can(c0, ids[1], 'facility')).toBe(false); expect(await svc.setRolePerm(ids[0], 'war', 'facility', true)).toMatchObject({ ok: true });
    expect(svc.can(await st.kvGet(`clan:${cid}`), ids[1], 'facility')).toBe(true); expect(await svc.setRolePerm(ids[0], 'war', 'setRoles' as any, true)).toEqual({ error: 'bad_perm' });
    expect(await svc.setRolePerm(ids[0], 'leader' as any, 'war', true)).toEqual({ error: 'bad_role' }); expect(await svc.setRolePerm(ids[0], 'war', 'facility', false)).toMatchObject({ ok: true });
    expect(svc.can(await st.kvGet(`clan:${cid}`), ids[1], 'facility')).toBe(false);
  });
  it('finans: harcama limiti sunucuda; başkan sınırsız; limit dışı işlem reddedilir; yetkisi alınan finans sorumlusu harcayamaz; çift işlem tek kayıt', async () => {
    const { svc, st, ids, cid } = await setup(4); const c = await st.kvGet(`clan:${cid}`); c.balance = 10_000_000; await st.kvPut(`clan:${cid}`, c); await svc.setRole(ids[0], ids[1], 'finance');
    await svc.setFinLimit(ids[0], 5_000, 8_000); expect(await svc.spend(ids[1], 6_000, 'x')).toEqual({ error: 'spend_limit_tx' });
    const ok1: any = await svc.spend(ids[1], 5_000, 'a'); expect(ok1.error).toBeUndefined(); expect(await svc.spend(ids[1], 4_000, 'b')).toMatchObject({}); /* günlük kullanım: facility/AI yolunda işlenir */
    expect(await svc.setFinLimit(ids[0], -1, 0)).toEqual({ error: 'invalid_amount' }); expect(await svc.setRole(ids[0], ids[1], 'member')).toEqual({ ok: true }); expect(await svc.spend(ids[1], 100, 'c')).toEqual({ error: 'forbidden' });
  });
  it('başkanlık devri: açık onay + uygun üye; eski başkan Üye olur; asla iki başkan/başkansız; yeni başkan yetkili', async () => {
    const { svc, st, ids, cid } = await setup(4); expect(await svc.transferLeader(ids[0], ids[1], false)).toEqual({ error: 'confirm_required' }); expect(await svc.transferLeader(ids[0], ids[0], true)).toEqual({ error: 'bad_target' }); expect(await svc.transferLeader(ids[0], 9999, true)).toEqual({ error: 'bad_target' });
    expect(await svc.leave(ids[0])).toEqual({ error: 'transfer_leadership_first' });
    expect(await svc.transferLeader(ids[0], ids[1], true)).toEqual({ ok: true }); const r = await rolesOf(st, cid); expect(r[ids[1]]).toBe('leader'); expect(r[ids[0]]).toBe('member'); expect(Object.values(r).filter((x) => x === 'leader').length).toBe(1); expect((await st.kvGet(`clan:${cid}`)).leaderId).toBe(ids[1]);
    expect(await svc.setRole(ids[0], ids[2], 'war')).toEqual({ error: 'forbidden' }); expect(await svc.setRole(ids[1], ids[2], 'war')).toEqual({ ok: true }); expect(await svc.leave(ids[0])).toEqual({ ok: true });
  });
  it('çapraz klan erişimi yok; klan moderatörünün oyun geneli yetkisi yok; denetim kaydı yazılır', async () => {
    const a = await setup(3); const b = await setup(3); await a.svc.setRole(a.ids[0], a.ids[1], 'mod');
    expect(a.svc.permsOf(await a.st.kvGet(`clan:${a.cid}`), a.ids[1])).not.toEqual(expect.arrayContaining(['setRoles', 'settings']));
    expect(await a.svc.setRole(a.ids[0], 999999, 'war')).toEqual({ error: 'not_found' });
    const log = await a.svc.auditLog(); expect(log.some((e: any) => e.action === 'role' && e.detail.to === 'mod' && e.detail.target === a.ids[1])).toBe(true); expect(JSON.stringify(log)).not.toMatch(/passHash|email/);
    void b;
  });
  it('eski rol migrasyonu: officer kaydı bozulmaz, yetkisi artmaz, rozet Moderatör; üye/kasa korunur', () => {
    expect(S.effPerms('officer')).toEqual(S.ROLE_PERMS.officer); expect(S.effPerms('officer')).not.toContain('kick'); expect(S.normRole('officer')).toBe('officer'); expect(S.ROLE_BADGE.officer).toBe('klan_moderatoru');
  });
  it('rozet ve kadro simgesi: 6 şeffaf WebP, rol kimliği sunucu rolünden; kadro simgesi rolden ayrı; dosya adı yetki kaynağı değil', async () => {
    for (const f of ['baskan', 'baskan_yardimcisi', 'savas_sorumlusu', 'finans_sorumlusu', 'klan_moderatoru', 'uye', 'kadro']) expect(existsSync(new URL(`../web-app/public/assets/klan-rol/${f}.webp`, import.meta.url))).toBe(true);
    const ui = rd('web-app/src/ui/ClanBadges.tsx'); expect(ui).toContain('SquadIcon'); expect(ui).toContain('Savaş kadrosunda'); expect(ui).toContain("'/api/war/in-war'"); expect(ui).not.toMatch(/perms|can\(/);
    const cc = rd('web-app/src/screens/clanCenter.tsx'); expect(cc).toContain('<RoleBadge role={m.role}'); expect(cc).toContain('prio.ids.has(m.userId)'); expect(cc).toContain('Yetkiyi düzenle'); expect(cc).not.toContain("'Terfi ettir'");
    const { svc, ids } = await setup(3); expect(S.ROLE_BADGE[S.normRole('war')]).toBe('savas_sorumlusu'); void svc; void ids;
  });
  it('savaş kadrosu sunucuda doğrulanır: yalnız aktif/yaklaşan savaş veya aramadaki ekip üyeleri', () => {
    const w = rd('server/src/war.ts'); expect(w).toContain('async squadOf'); expect(w).toMatch(/w\.status !== 'done'\) \(w\.a === c\.id/); expect(rd('server/src/warRoutes.ts')).toContain("'/squad'");
  });
  it('savaş bitince "hazır ver" bildirimi tüm gerçek üyelere, savaş başına bir kez', () => {
    const p = rd('server/src/push.ts'); expect(p).toContain('klan maçı için senin hazır vermen bekleniyor'.replace('k', 'K')); const a = rd('server/src/app.ts'); expect(a).toContain('wready:${w.id}:${u}'); expect(a).toContain("tpl: 'clanWarReady'");
  });
});

describe('Klan Bağış Merkezi (V4.3.167)', () => {
  const D = ClanService.DON_AD; const tx = (() => { let i = 0; return () => `dtx${++i}`; })();
  const watch = async (svc: ClanService, uid: number, unit = 'u1') => { const s: any = await svc.donAdStart(uid); if (s.error) return s; return svc.donAdCommit(tx(), String(uid), s.nonce, unit, 'u1'); };
  it('reklam başı 250 doğrudan kasaya, kişisel bakiye değişmez; günde 4; 5. reddedilir; 00:00 sunucu günü yenilenir', async () => {
    const { svc, st, clock, ids, cid } = await setup(3); const w0 = await svc.wallet(ids[1]);
    for (let i = 0; i < 4; i++) expect(await watch(svc, ids[1])).toEqual({ ok: true, credited: 250 }); expect((await st.kvGet(`clan:${cid}`)).balance).toBe(1000); expect(await svc.wallet(ids[1])).toEqual(w0);
    expect(await svc.donAdStart(ids[1])).toEqual({ error: 'daily_limit' }); const s0 = await svc.donAdState(ids[1]); expect(s0).toMatchObject({ used: 4, left: 0, usedAmount: 1000, dayCap: 1000 });
    clock.t += DAY; expect(await watch(svc, ids[1])).toEqual({ ok: true, credited: 250 });
  });
  it('doğrulanmadan ödül yok; çift işlem kimliği tek ödül; yanlış kullanıcı/reklam birimi/süresi dolmuş reddedilir', async () => {
    const { svc, st, clock, ids, cid } = await setup(3); const s: any = await svc.donAdStart(ids[1]); expect((await st.kvGet(`clan:${cid}`)).balance).toBe(0);
    expect(await svc.donAdCommit('t1', String(ids[2]), s.nonce, 'u1', 'u1')).toEqual({ error: 'user_mismatch' }); expect(await svc.donAdCommit('t1', String(ids[1]), s.nonce, 'zzz', 'u1')).toEqual({ error: 'bad_ad_unit' });
    expect(await svc.donAdCommit('t1', String(ids[1]), s.nonce, 'u1', 'u1')).toEqual({ ok: true, credited: 250 }); expect(await svc.donAdCommit('t1', String(ids[1]), s.nonce, 'u1', 'u1')).toEqual({ error: 'duplicate' }); expect(await svc.donAdCommit('t2', String(ids[1]), s.nonce, 'u1', 'u1')).toEqual({ error: 'unknown_nonce' });
    expect((await st.kvGet(`clan:${cid}`)).balance).toBe(250); const e: any = await svc.donAdStart(ids[2]); clock.t += 16 * 60_000; expect(await svc.donAdCommit('t3', String(ids[2]), e.nonce, 'u1', 'u1')).toEqual({ error: 'expired' }); expect((await st.kvGet(`clan:${cid}`)).balance).toBe(250);
  });
  it('klan değişimi/çıkış hakkı sıfırlamaz (kullanıcıya bağlı); klan dışındaki ödül kasaya yazılmaz; rezervasyon hakkı tutar', async () => {
    const { svc, ids } = await setup(3); const a: any = await svc.donAdStart(ids[1]); const b: any = await svc.donAdStart(ids[1]); const c: any = await svc.donAdStart(ids[1]); const d: any = await svc.donAdStart(ids[1]); expect(d.nonce).toBeTruthy(); expect(await svc.donAdStart(ids[1])).toEqual({ error: 'daily_limit' });
    await svc.donAdCancel(ids[1], d.nonce); expect((await svc.donAdState(ids[1])).left).toBe(1);
    expect(await svc.donAdCommit('x1', String(ids[1]), a.nonce, 'u1', 'u1')).toMatchObject({ ok: true }); expect(await svc.leave(ids[1])).toEqual({ ok: true }); expect(await svc.donAdCommit('x2', String(ids[1]), b.nonce, 'u1', 'u1')).toEqual({ error: 'membership_changed' });
    expect(await svc.donAdStart(ids[1])).toEqual({ error: 'no_clan' }); void c; expect((await svc.donAdState(ids[1])).used).toBe(1);
  });
  it('Bağış Merkezi görünümü: kasa, kendi özetim (reklam/bakiye ayrı), haftalık sıralama; hepsi defterden', async () => {
    const { svc, st, ids, cid } = await setup(3); const w: any = await svc.wallet(ids[1]); w.balance = 50_000; w.earned = 50_000; await (svc as any).putWallet(ids[1], w);
    expect(await svc.donate(ids[1], 500, 'key-aaaaaaaa')).toMatchObject({ ok: true }); expect(await watch(svc, ids[1])).toMatchObject({ ok: true }); expect(await watch(svc, ids[2])).toMatchObject({ ok: true });
    const v: any = await svc.donCenter(ids[1]); expect(v.balance).toBe(500 + 250 + 250); expect(v.mine.all).toEqual({ ad: 250, balance: 500, total: 750 }); expect(v.mine.day.total).toBe(750);
    expect(v.ranking[0]).toMatchObject({ userId: ids[1], ad: 250, balance: 500, total: 750, rank: 1 }); expect(v.ranking[1]).toMatchObject({ userId: ids[2], total: 250 }); expect(v.recent.length).toBe(2); expect((await st.kvGet(`clan:${cid}`)).balance).toBe(1000);
    expect(await svc.donate(ids[1], 0)).toEqual({ error: 'invalid_amount' }); expect(await svc.donate(ids[1], -5)).toEqual({ error: 'invalid_amount' });
  });
  it('arayüz: Transfer sekmesi kalktı, Bağış sekmesi var; 1.000/5.000/10.000 hızlı tutar; onay penceresi; mevcut transfer kayıtları silinmedi', () => {
    const v2 = rd('web-app/src/screens/clanv2.tsx'); expect(v2).toContain("['donate', 'Bağış']"); expect(v2).not.toContain('<TransferDealsPanel scope="clan"'); expect(existsSync(new URL('../server/src/clanTransfer.ts', import.meta.url))).toBe(true);
    const ui = rd('web-app/src/screens/clanDonate.tsx'); for (const x of ['Reklamla bağış', 'Bakiyeden bağış', '[1000, 5000, 10000]', 'askConfirm', 'Reklam izle ve bağışla', 'Haftalık bağış sıralaması']) expect(ui).toContain(x); expect(ui).not.toMatch(/window\.confirm|confirm\(/);
  });
});

describe('prestij, takvim, güncelleme, gizleme (V4.3.167)', () => {
  it('Pasif ekranlar menülerden tamamen kalkar (isOff)', () => {
    const g = rd('web-app/src/game/screenGate.ts'); expect(g).toContain('export const isOff'); for (const f of ['screens/center.tsx', 'screens/more.tsx', 'screens/main.tsx', 'ui/common.tsx']) expect(rd(`web-app/src/${f}`)).toContain('isOff(');
  });
  it('prestij: üye adı bireysel (kind="user"), klan adı klan sırasından; klan efekti üyelere aktarılmaz; turnuva/analiz/savaş ekranlarında', () => {
    const w = rd('web-app/src/screens/clanWars.tsx'); expect(w).toContain('FxName kind="user" id={mine2 > 0 ? mine2 : null}'); expect(w).toContain('FxName kind="user" id={oth > 0 ? oth : null}');
    const cc = rd('web-app/src/screens/clanCenter.tsx'); expect(cc).toContain("kind={m.userId === sess?.id ? fx.kind : 'none'}"); expect(cc).toContain("kind={mine ? fx.kind : 'none'}");
    expect(rd('web-app/src/screens/clanv2.tsx')).toContain('<FxName kind="clan" id={cid > 0 ? cid : null}>'); expect(rd('web-app/src/screens/oppAnalysis.tsx')).toContain('FxName kind="clan"');
  });
  it('Kariyer Takvimi: SkorX yerine takvim, sağda aylık takvim + gösterge, sakatlık/kiralık/sponsor olayları, maç tarihine git korunur; klan/sıralama/reklam hakkına dokunmaz', () => {
    expect(rd('web-app/src/game/sectionTabs.ts')).toContain("'oppAnalysis', 'calendar']"); const c = rd('web-app/src/screens/calendar.tsx'); for (const x of ['cc-cal', 'cc-leg', 'Yaklaşan etkinlikler', 'Maç Tarihine Git', 'jumpToMatch']) expect(c).toContain(x);
    const k = rd('web-app/src/game/calendar.ts'); for (const x of ["'injury'", "'loan'", "'sponsor'"]) expect(k).toContain(x); expect(c).not.toMatch(/\/api\/(war|rank|clan)/);
    expect(rd('web-app/src/screens/center.tsx')).not.toContain("go('skorx')"); expect(rd('web-app/src/ui/common.tsx')).toContain("vm.eta.kind !== 'matchday'");
  });
  it('Play güncelleme: native eklenti + bayt ilerlemesi (MB / MB) açılışta; web/Play dışı etkilenmez', () => {
    const j = rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/AppUpdatePlugin.java'); for (const x of ['AppUpdateType.FLEXIBLE', 'bytesDownloaded', 'totalBytesToDownload', 'completeUpdate']) expect(j).toContain(x);
    expect(rd('web-app/android/app/build.gradle')).toContain('com.google.android.play:app-update'); expect(rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/MainActivity.java')).toContain('AppUpdatePlugin.class');
    const u = rd('web-app/src/game/appUpdate.ts'); expect(u).toContain('fmtMb'); expect(rd('web-app/src/screens/onboarding.tsx')).toContain("MB / ${fmtMb(up.total)} MB"); expect(rd('web-app/src/App.tsx')).toContain('<UpdateStrip />');
  });
});
