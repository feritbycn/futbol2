import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { cardClass } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import * as FX from '../web-app/src/game/packFx';
import * as SFX from '../web-app/src/game/packSfx';
import * as P from '../web-app/src/game/packs';
import * as G from '../web-app/src/game/state';
import * as NL from '../web-app/src/game/notifLog';
const rd = (p: string) => readFileSync(p, 'utf8');
const mk = (n = 'oz'): G.Save => G.newSave({ lang: 'tr', username: n, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any);
const T0 = Date.UTC(2026, 11, 20, 10);
describe('V4.3.214 paket açılışı', () => {
  it('akış sırası: yırtılma → ülke → mevki → GEN → kart; normal 4–5 sn, özel kart en fazla 7 sn, azaltılmış ≤2 sn', () => {
    for (const g of [45, 55, 65, 75, 82, 87, 95]) { const p = FX.planFor(g), c = FX.cine(p); const a = [0, c.flag, c.pos, c.gen, c.card, c.end]; for (let i = 1; i < a.length; i++) expect(a[i]).toBeGreaterThan(a[i - 1]); expect(c.end).toBeGreaterThanOrEqual(4000); expect(c.end).toBeLessThanOrEqual(g < 80 ? 5000 : 7000); }
    expect(FX.cine(FX.planFor(95, { lowQuality: true })).end).toBeLessThanOrEqual(2000);
  });
  it('efekt ve ses kartın gerçek kalitesinden; paket türü kullanılmaz; ön yüz gösterilir', () => {
    for (const [g, id, q] of [[45, 'bronze', 0], [55, 'silver', 1], [65, 'gold', 2], [85, 'elite', 4], [92, 'legend', 5], [97, 'icon', 5]] as const) { const c = cardClass(g, 'M'); expect(c.id).toBe(id); expect(FX.qualityTier(c.index)).toBe(q); }
    const s = rd('web-app/src/screens/packOpen.tsx'); expect(s).toContain('FX.qualityTier(cls.index)'); const cin = s.slice(s.indexOf('function PackCinematicInner'), s.indexOf('export const auraClass')); expect(cin).not.toContain('CardBack'); expect(cin).toContain('<PlayerCard p={player}');
    const k = SFX.scheduleFor(1, false).map((x) => x.kind); for (const x of ['tear', 'flag', 'gen', 'reveal']) expect(k).toContain(x);
  });
  it('titreşim ayardan kapanır', () => { const calls: any[] = []; const nav: any = globalThis.navigator; Object.defineProperty(globalThis, 'navigator', { value: { vibrate: (x: any) => { calls.push(x); return true; } }, configurable: true }); try { expect(SFX.vibrate({ vibration: false }, 20)).toBe(false); expect(SFX.vibrate({ vibration: true }, 20)).toBe(true); expect(calls).toEqual([20]); } finally { Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true }); } });
  it('bronz/gümüş/altın/premium/reklam: paket bir kez düşer, ikinci açılış aynı futbolcuyu verir, bakiye değişmez', () => {
    const s = mk('pk'); for (const t of ['bronze', 'silver', 'gold', 'premium', 'ad'] as const) { const pk = t === 'ad' ? P.grantAdPack(s, { id: 'g1', gen: 58, seed: 'x', gender: 'M' }) : P.grantPack(s, t, 'reward'); const n = s.players.length, m = s.money, d = s.diamonds; const a = P.open(s, pk.id); expect(a.ok, t).toBe(true); expect(s.players.length).toBe(n + 1); expect(P.pOf(s).inv.some((x) => x.id === pk.id)).toBe(false); const b = P.open(s, pk.id); expect(b.again).toBe(true); expect(b.player!.id).toBe(a.player!.id); expect(s.players.length).toBe(n + 1); expect([s.money, s.diamonds]).toEqual([m, d]); expect(P.isBound(a.player)).toBe(t === 'ad'); }
  });
  it('aynı mevki karşılaştırması gerçek kadrodan', () => { const s = mk('sm'); const pk = P.grantPack(s, 'gk', 'reward'); const p = P.open(s, pk.id).player!; const c = P.samePos(s, p)!; expect(c.exact).toBe(true); expect(c.position).toBe('GK'); expect(s.players.some((x) => x.name === c.name && x.position === 'GK')).toBe(true); });
  it('sonuç animasyondan önce kalıcı yazılır; ücretli tekrar açma onaysız olmaz', () => { const t = rd('web-app/src/screens/packs.tsx'); expect(t.indexOf('G.persist(sv, true)')).toBeLessThan(t.indexOf('setRes({ rec: r.rec!')); expect(t).toMatch(/buyAgain = async[^\n]*askConfirm[^\n]*P\.buy\(/); expect(rd('web-app/android/app/src/main/AndroidManifest.xml')).toContain('android.permission.VIBRATE'); });
});
describe('V4.3.214 faaliyet özeti', () => {
  const base = (n: string) => { const s = mk(n); NL.sync(s, T0); NL.touchSeen(s, T0); return s; }; const H = 3600_000;
  it('sıfır olay: açılmaz; tek olay: tek satır', () => { const s = base('z'); expect(NL.takeAwayDigest(s, T0 + H)).toBeNull(); const s2 = base('t'); NL.addEntry(s2, { id: 'tr:1', cat: 'training', icon: 'dumbbell', title: 't', body: 'Ali Kaya · Hız +1' }, T0 + H); const r = NL.takeAwayDigest(s2, T0 + 2 * H)!; expect(r.rows).toHaveLength(1); expect(r.rows[0]).toMatchObject({ k: 'trainings', val: '1', tone: 'pos', sub: 'Ali Kaya' }); });
  it('çok olay: doğru sayılır, aynı futbolcu iki kez sayılmaz, gelir/gider/ödül/paket/savaş gerçek kayıttan', () => {
    const s = base('c'); const e = (s as any).eco; const L = (cat: string, amt: number) => e.ledger.push({ id: e.nextLedger++, season: 1, round: 1, cat, amt }); L('tickets', 5000); L('sponsor', 2000); L('wages', -3000); L('prizes', 10000);
    NL.addEntry(s, { id: 'inj:p1:1', cat: 'team', icon: 'heart', body: 'Ali Kaya yeniden oynayabilir.' }, T0 + H); NL.addEntry(s, { id: 'n:901', cat: 'team', icon: 'injury', key: 'news.returnedInj', p: { name: 'Ali Kaya' } }, T0 + H); NL.addEntry(s, { id: 'n:902', cat: 'team', icon: 'injury', key: 'news.injuryNew', p: { name: 'Can Er', n: 2 } }, T0 + H); NL.addEntry(s, { id: 'n:903', cat: 'team', icon: 'redcard', key: 'news.returnedBan', p: { name: 'Efe Su' } }, T0 + H); NL.addEntry(s, { id: 'n:904', cat: 'transfer', icon: 'swap', key: 'news.transferOut', p: { name: 'Oğuz' } }, T0 + H);
    const pk = P.grantPack(s, 'silver', 'goal'); pk.boughtAt = T0 + H; const money0 = s.money, pl0 = s.players.length, inv0 = P.pOf(s).inv.length;
    const r = NL.takeAwayDigest(s, T0 + 2 * H, undefined, { wars: { n: 3, w: 2, d: 0, l: 1 } })!; const v = Object.fromEntries(r.rows.map((x) => [x.k, x])); expect(v.healed.val).toBe('1'); expect(v.injured).toMatchObject({ val: '1', tone: 'neg' }); expect(v.bans.val).toBe('1'); expect(v.transfers.val).toBe('1'); expect(v.income.val).toBe('+7.000'); expect(v.expense.val).toBe('−3.000'); expect(v.rewards.val).toBe('+10.000'); expect(v.packs.val).toBe('1'); expect(v.wars).toMatchObject({ val: '3', sub: '2 galibiyet, 1 mağlubiyet' }); expect(r.rows.every((x) => !/^[+−]?0$/.test(x.val))).toBe(true);
    expect([s.money, s.players.length, P.pOf(s).inv.length]).toEqual([money0, pl0, inv0]); /* yalnız raporlar */
    expect(NL.takeAwayDigest(s, T0 + 2 * H + 1000)).toBeNull(); expect(NL.takeAwayDigest(s, T0 + 5 * H)).toBeNull(); expect(((s as any).nlog as NL.NEntry[]).filter((x) => x.id.startsWith('away:'))).toHaveLength(1);
  });
  it('başka cihazda gösterilen olaylar yeniden sayılmaz', () => { const s = base('d'); NL.addEntry(s, { id: 'tr:1', cat: 'training', icon: 'dumbbell', title: 't' }, T0 + H); expect(NL.takeAwayDigest(s, T0 + 3 * H, undefined, { seen: T0 + 2 * H })).toBeNull(); });
  it('sunucu: savaş sonuçları klan kaydından, imleç yalnız ileri gider; okuma sayıyı değiştirmez', async () => {
    const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const b = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const j = async (m: string, p: string, h: any = {}, x?: any) => { const r = await fetch(b + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: x ? JSON.stringify(x) : undefined }); return { s: r.status, d: (await r.json().catch(() => null)) as any }; };
    expect((await j('GET', '/api/me/welcome?since=0')).s).toBe(401); const reg = await j('POST', '/api/register', {}, { username: 'ozetci', password: 'sifre1234', country: 'TR' }); const h = { authorization: `Bearer ${reg.d.token}` }; const me = (await j('GET', '/api/me', h)).d.id;
    expect((await j('GET', '/api/me/welcome?since=abc', h)).s).toBe(400); const z = await j('GET', '/api/me/welcome?since=0', h); expect(z.d.wars.n).toBe(0);
    await st.kvPut(`level:${me}`, 30); const cl: any = await j('POST', '/api/clan', h, { name: 'Özet Klanı', tag: 'OZT' }); const c = cl.d?.clan?.id ?? cl.d?.id; if (c) { const t = Date.now(); await st.kvPut(`clannews:${c}`, [{ id: 1, ts: t + 5, type: 'war_result', data: { warId: 'w1', result: 'W', mine: 9, theirs: 3, opponent: 'X' } }, { id: 2, ts: t + 6, type: 'war_result', data: { warId: 'w1', result: 'W' } }, { id: 3, ts: t + 7, type: 'war_result', data: { warId: 'w2', result: 'L', mine: 1, theirs: 9, opponent: 'Y' } }]); await new Promise((r) => setTimeout(r, 30)); const a = await j('GET', `/api/me/welcome?since=${t}`, h); expect(a.d.wars).toMatchObject({ n: 2, w: 1, l: 1 }); expect((await j('GET', `/api/me/welcome?since=${t}`, h)).d.wars.n).toBe(2); }
    const s1 = await j('POST', '/api/me/welcome/seen', h, { to: Date.now() }); const s2 = await j('POST', '/api/me/welcome/seen', h, { to: 5 }); expect(s2.d.to).toBe(s1.d.to); if (c) expect((await j('GET', '/api/me/welcome?since=0', h)).d.wars.n).toBe(0); expect(c, `klan kurulamadı ${JSON.stringify(cl.d)} ${me}`).toBeTruthy(); server.close();
  });
});
