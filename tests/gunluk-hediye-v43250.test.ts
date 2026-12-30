import { describe, it, expect } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { StarterCal } from '../server/src/starterCal';
import { ShopService } from '../server/src/shop';
import { diamondGrants } from '../server/src/saveAudit';
import { getTrust } from '../server/src/trust';
import * as G from '../web-app/src/game/state';
import * as ST from '../web-app/src/game/starter';
import * as P from '../web-app/src/game/packs';
import { srcOf } from '../web-app/src/game/gainWatch';
const DAY = 86_400_000; const T0 = Date.UTC(2026, 11, 30) - S.TZ_OFFSET_MS + 12 * 3600_000; /* 30.12.2026 12:00 TSİ */
const mk = () => { const st = new MemoryStore(); const clock = { t: T0 }; const shop = new ShopService(st, async () => S.DEFAULT_DISC_CFG, () => clock.t); const audits: any[] = []; const cal = new StarterCal(st, () => clock.t, (e) => audits.push(e), (u, r, i, n) => shop.grantItems(u, r, i, n)); return { st, clock, shop, cal, audits }; };
const take = async (w: ReturnType<typeof mk>, u = 1) => { const r: any = await w.cal.claim(u); if (r.ok) await w.cal.ack(u, r.rid); return r; };
const save = () => G.newSave({ lang: 'tr', username: 'DG', guest: false, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any) as any;
describe('V4.3.250 günlük hediye takvimi: sunucu', () => {
  it('varsayılan takvim istenen 7 ödüldür', () => { expect(S.DAILY_DEFAULTS.days.map((d, i) => S.dailyName(d, i + 1))).toEqual(['2.500 Altın', '5 Elmas', 'Kondisyon Paketi', '5.000 Altın', '10 Elmas', 'Antrenman Paketi', 'Özel Futbolcu Paketi']); });
  it('günde bir; kaçırılan gün sıfırlamaz ve birikmez; 7. ödülden sonra ertesi gün yeni döngü; kimlikler benzersiz', async () => {
    const w = mk(); const rids = new Set<string>(); let r = await take(w); expect(r).toMatchObject({ ok: true, day: 1, reward: { kind: 'money', amount: 2500 } }); rids.add(r.rid); expect(await take(w)).toEqual({ ok: false, err: 'already_today' });
    w.clock.t += 5 * DAY; let s = await w.cal.state(1); expect(s).toMatchObject({ claimed: 1, canClaim: true, nextDay: 2 }); r = await take(w); expect(r.day).toBe(2); rids.add(r.rid); expect(await take(w)).toMatchObject({ err: 'already_today' });
    for (let d = 3; d <= 7; d++) { w.clock.t += DAY; r = await take(w); expect(r.day).toBe(d); rids.add(r.rid); } s = await w.cal.state(1); expect(s).toMatchObject({ claimed: 7, canClaim: false, cycle: 1 }); expect(await take(w)).toMatchObject({ err: 'already_today' });
    w.clock.t += DAY; expect(await w.cal.state(1)).toMatchObject({ claimed: 0, canClaim: true, nextDay: 1 }); r = await take(w); expect(r).toMatchObject({ day: 1 }); rids.add(r.rid); expect(rids.size).toBe(8); expect((await w.cal.log({ uid: 1 }))[0]).toMatchObject({ cycle: 2, source: 'Günlük Giriş Hediyesi', st: 'done' });
  });
  it('yenilenme Türkiye saatiyle tam 00.00', async () => { const w = mk(); await take(w); const s = await w.cal.state(1); expect(new Date(s.resetAt).toISOString()).toBe('2026-12-30T21:00:00.000Z'); w.clock.t = s.resetAt - 1; expect(await take(w)).toMatchObject({ err: 'already_today' }); w.clock.t = s.resetAt; expect(await take(w)).toMatchObject({ ok: true, day: 2 }); });
  it('aynı anda 20 istek tek ödül: aynı kimlik döner, Altın bir kez yatar; tekrar onay artırmaz', async () => {
    const w = mk(); const rs: any[] = await Promise.all(Array.from({ length: 20 }, () => w.cal.claim(1))); expect(new Set(rs.map((x) => x.rid)).size).toBe(1); expect(rs.filter((x) => x.again === false)).toHaveLength(1); await Promise.all(Array.from({ length: 5 }, () => w.cal.ack(1, rs[0].rid))); expect((await getTrust(w.st, 1))!.money).toBe(2500); expect(await w.cal.claim(1)).toMatchObject({ err: 'already_today' });
  });
  it('takviye paketi mevcut envantere bir kez girer (eşzamanlı istekte de)', async () => {
    const w = mk(); await take(w); w.clock.t += DAY; await take(w); w.clock.t += DAY; const rs: any[] = await Promise.all([w.cal.claim(1), w.cal.claim(1), w.cal.claim(1)]); expect(rs.filter((x) => x.ok)).toHaveLength(1); expect((await w.shop.me(1)).inv).toMatchObject({ energySmall: 2, energyMid: 1 });
    await w.shop.grantItems(1, rs.find((x) => x.ok).rid, { energySmall: 2 }, 'x'); expect((await w.shop.me(1)).inv.energySmall).toBe(2); expect((await w.shop.history(1)).items.every((h) => String(h.effect).startsWith('Günlük Giriş Hediyesi'))).toBe(true);
  });
  it('mevcut kullanıcı: bugün eski hediyeyi veya takvimi almışsa bugün alamaz; ilerlemesi korunur; biten eski takvim 1. günden başlar', async () => {
    const w = mk(); const d = Math.floor((T0 + S.TZ_OFFSET_MS) / DAY); const base = { acked: [], pending: {}, startedDay: d - 30 };
    await w.st.kvPut('starter:acct:1', { ...base, claimed: 7, lastDay: d - 20, giftDay: d }); await w.st.kvPut('starter:acct:2', { ...base, claimed: 3, lastDay: d, giftDay: -1 }); await w.st.kvPut('starter:acct:3', { ...base, claimed: 3, lastDay: d - 1, giftDay: d - 1 });
    for (const u of [1, 2]) { expect((await w.cal.state(u)).canClaim).toBe(false); expect(await w.cal.claim(u)).toMatchObject({ err: 'already_today' }); } expect(await take(w, 3)).toMatchObject({ ok: true, day: 4 }); w.clock.t += DAY; expect(await take(w, 1)).toMatchObject({ day: 1 }); expect(await take(w, 2)).toMatchObject({ day: 4 });
    /* elmas mutabakatı: eski takvimin elması + yeni takvimin elması ayrı ayrı sayılır */ w.clock.t += DAY; await take(w, 1); const g = (await diamondGrants(w.st, 1)).filter((x) => x.src === 'daily').map((x) => x.amt); expect(g.sort((a, b) => a - b)).toEqual([5, 10, 20]);
  });
  it('eski sürümde kazanılıp teslim bekleyen ödül kaybolmaz', async () => { const w = mk(); await w.st.kvPut('starter:acct:1', { claimed: 2, lastDay: 1, acked: [], startedDay: 1, giftDay: 1, pending: { 'sg-1-1': { day: 1, reward: { kind: 'money', amount: 3000 }, verifiedGold: true } } }); expect((await w.cal.state(1)).pending).toHaveLength(1); expect(await w.cal.legacyGift(1)).toMatchObject({ ok: true, money: 3000 }); expect(await w.cal.claim(1)).toMatchObject({ day: 3, again: false }); await w.cal.ack(1, 'sg-1-1'); expect((await getTrust(w.st, 1))!.money).toBe(3000); });
  it('ayar: gerekçe ve sınırlar zorunlu; kapalıyken ödül yok', async () => {
    const w = mk(); expect(await w.cal.setCfg({ enabled: false }, 'k')).toMatchObject({ err: 'reason_required' }); const days = structuredClone(S.DAILY_DEFAULTS.days) as any[]; days[1] = { kind: 'diamonds', amount: 9999 }; expect(await w.cal.setCfg({ days, reason: 'deneme' }, 'k')).toMatchObject({ err: 'invalid:day2' }); days[1] = { kind: 'bundle', bundle: '__proto__', qty: 1 }; expect(await w.cal.setCfg({ days, reason: 'deneme' }, 'k')).toMatchObject({ err: 'invalid:day2' });
    days[1] = { kind: 'pack', pack: 'silver', fazla: 1 }; days[6] = { kind: 'pack', pack: 'premium' }; expect(await w.cal.setCfg({ days, reason: 'deneme' }, 'k')).toMatchObject({ ok: true, cfg: { version: 2 } }); expect((await w.cal.cfg()).days[1]).toEqual({ kind: 'pack', pack: 'silver' }); expect(w.audits[0]).toMatchObject({ path: 'daily-gift.cfg', admin: 'k' }); await w.cal.setCfg({ enabled: false, reason: 'kapat' }, 'k'); expect(await w.cal.claim(1)).toMatchObject({ err: 'disabled' });
  });
  it('eski uygulama sürümü: aynı günlük hak; kendi bildiği ödül biçimi; ikinci hediye yok', async () => {
    const w = mk(); const s: any = await w.cal.legacyState(1); expect(s).toMatchObject({ done: false, canClaim: true, gift: { canClaim: false } }); expect(s.days[2]).toEqual({ kind: 'diamonds', amount: 'Kondisyon Paketi' }); const r: any = await w.cal.legacyClaim(1); expect(r.reward).toEqual({ kind: 'money', amount: 2500 }); await w.cal.ack(1, r.rid); expect(await w.cal.legacyGift(1)).toMatchObject({ err: 'already_today' }); expect(await w.cal.claim(1)).toMatchObject({ err: 'already_today' });
    w.clock.t += DAY; await take(w); w.clock.t += DAY; expect((await w.cal.legacyClaim(1) as any).reward).toEqual({ kind: 'diamonds', amount: 0 }); expect((await w.shop.me(1)).inv.energyMid).toBe(1);
  });
});
describe('V4.3.250 gerçek API', () => {
  it('oturumsuz istek yok; istekte tarih/ödül gönderilse de sunucu belirler; yönetici olmayan ayar değiştiremez', async () => {
    const st: any = new MemoryStore(); const clock = { t: T0 }; const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token-uzun-1', now: () => clock.t } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const B = `http://localhost:${server.address().port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(B + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b && JSON.stringify(b) }); return { s: r.status, d: (await r.json().catch(() => ({}))) as any }; };
    try {
      expect((await j('POST', '/api/starter/daily/claim')).s).toBe(401); const u = (await j('POST', '/api/register', { username: 'Çağrı_Şen', password: 'secret12' })).d; const u2 = u.token ? u : (await j('POST', '/api/register', { username: 'Cagri12', password: 'secret12' })).d; const h = { authorization: 'Bearer ' + u2.token };
      const s = await j('GET', '/api/starter/daily', undefined, h); expect(s.d).toMatchObject({ claimed: 0, canClaim: true, enabled: true }); const c = await j('POST', '/api/starter/daily/claim', { day: 7, date: '2030-01-01', amount: 999999, reward: { kind: 'diamonds', amount: 500 } }, h); expect(c.d).toMatchObject({ ok: true, day: 1, reward: { kind: 'money', amount: 2500 } });
      expect((await j('POST', '/api/starter/ack', { rid: c.d.rid }, h)).d.had).toBe(true); expect((await j('POST', '/api/starter/daily/claim', {}, h))).toMatchObject({ s: 400, d: { err: 'already_today' } }); expect((await j('POST', '/api/starter/claim', {}, h)).d.err).toBe('already_today'); expect((await j('POST', '/api/starter/gift', {}, h)).d.err).toBe('already_today');
      expect((await j('PUT', '/admin/daily-gift', { cfg: { enabled: false }, reason: 'deneme' }, h)).s).toBeGreaterThanOrEqual(401); const A = { 'x-admin-token': 'boot-token-uzun-1' }; const L = await j('GET', '/admin/daily-gift/log', undefined, A); expect(L.d.items[0]).toMatchObject({ name: '2.500 Altın', source: 'Günlük Giriş Hediyesi', rid: c.d.rid, st: 'done', day: 1 }); expect((await j('GET', '/admin/daily-gift', undefined, A)).d.stats.today).toBe(1);
    } finally { server.close(); }
  }, 60_000);
  it('ayar yazma izni yalnız kurucuda', () => { const s = readFileSync('server/src/adminAuth.ts', 'utf8'); expect(s).toContain("[/^\\/admin\\/daily-gift(\\/log)?$/, { GET: 'config.read', '*': 'admins.manage' }]"); });
});
describe('V4.3.250 istemci', () => {
  it('ödül kayda bir kez işlenir; paket tohumu sunucudan: iki cihazda aynı futbolcu', () => {
    const a = save(), b = save(); b.username = 'BASKA'; const m = a.money, d = a.diamonds; for (let i = 0; i < 2; i++) { ST.applyReward(a, 'sc-1-g1', { kind: 'money', amount: 2500 }); ST.applyReward(a, 'sc-1-g2', { kind: 'diamonds', amount: 5 }); } expect(a.money).toBe(m + 2500); expect(a.diamonds).toBe(d + 5); expect(srcOf(a.eco.ledger.find((x: any) => x.key === 'starter:sc-1-g1'))).toBe('daily');
    for (const s of [a, b]) for (let i = 0; i < 2; i++) ST.applyReward(s, 'sc-1-g7', { kind: 'pack', pack: 'gold' }, 'tohum1', true); const id = ST.packIdOf('sc-1-g7'); expect(a.packs.inv.filter((x: any) => x.id === id)).toHaveLength(1); expect(a.packs.inv.find((x: any) => x.id === id)).toMatchObject({ source: 'Günlük Giriş Hediyesi', gc: { vip: true } }); const x = P.open(a, id), y = P.open(b, id); expect(x.player!.ovr).toBe(y.player!.ovr); expect(x.player!.name).toBe(y.player!.name); expect(P.open(a, id).again).toBe(true); expect(x.player!.ovr).toBeGreaterThanOrEqual(63); expect(x.player!.ovr).toBeLessThanOrEqual(82);
  });
  it('geri sayım sunucu saatinden; telefon saati değişse de etkilenmez', () => { const real = Date.now; try { ST.setServer({ enabled: true, days: S.DAILY_DEFAULTS.days, claimed: 1, canClaim: false, now: T0, resetAt: T0 + 3_723_000 }); Date.now = () => real() + 10 * DAY; expect(Math.round(ST.leftMs() / 1000)).toBe(3723); expect(ST.hms(3_723_000)).toEqual(['01', '02', '03']); } finally { Date.now = real; } });
  it('görseller küçük, admin menüsü doğru yerde, reklam yok', () => { for (const f of ['gold', 'diamond', 'condition', 'training']) expect(statSync(`web-app/public/assets/gifts/${f}.webp`).size).toBeLessThan(40_960); const c = readFileSync('admin-panel/console.html', 'utf8'); expect(/\['Ekonomi ve Kampanyalar'[^\]]*'c:dgift'/.test(c)).toBe(true); expect(c).toContain("V['c:dgift']="); const s = readFileSync('web-app/src/screens/starter.tsx', 'utf8') + readFileSync('web-app/src/game/starter.ts', 'utf8'); expect(s).not.toMatch(/playAd|adGate|reklam/i); });
});
