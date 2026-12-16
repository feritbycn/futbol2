import { describe, it, expect, afterAll } from 'vitest';
import { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib, periodKey, sportPts, PTS } from '../server/src/clanContrib';
const BIG_DON = { donate: { min: 100, max: 100_000_000, daily: 100_000_000, weekly: 100_000_000 } }; // eski testler büyük bağış kullanır; üretim sınırı ayrıca clanpow-v437.test.ts'de sınanır

const T0 = Date.UTC(2026, 0, 5, 12); const WEEK = 7 * 86_400_000;
async function world() {
  const st = new MemoryStore(); const clock = { t: T0 }; const clans = new ClanService(st, () => clock.t); const contrib = new ClanContrib(st, clans, () => clock.t); contrib.attach();
  const mk = async (n: string) => (await st.createUser({ username: n, passHash: 'x', guest: false }) as any).id as number; const [A, B, C, X] = [await mk('Ali'), await mk('Burak'), await mk('Cem'), await mk('Dis')];
  const c: any = await clans.createClan(A, 'Ali', { name: 'Klan', tag: 'KLN', joinMode: 'open' }); await clans.join(B, 'Burak', c.id); await clans.join(C, 'Cem', c.id);
  return { st, clock, clans, contrib, A, B, C, X, cid: c.id as number };
}
describe('39/64 klan üye katkıları', () => {
  it('bağış yapan ama maç kazanmayan sportif lider olmaz; destek tablosu ayrı; formül sabit (galibiyet=3 puan)', async () => {
    const w = await world(); await w.clans.setCfg(BIG_DON, 't'); await w.clans.creditWallet(w.A, 500_000, 'earned', 'seed'); expect(await w.clans.donate(w.A, 300_000, 'd1')).toMatchObject({ ok: true });
    await w.clans.checkin(w.A); expect(await w.clans.recordWin(w.B, 'mB1')).toEqual({ counted: true }); expect(await w.clans.recordWin(w.B, 'mB2')).toEqual({ counted: true });
    const b: any = await w.contrib.board(w.A, 'wk'); expect(b.sport[0]).toMatchObject({ userId: w.B, win: 2, pts: 2 * PTS.win }); const aRow = b.sport.find((r: any) => r.userId === w.A); expect(aRow.pts).toBe(0); expect(aRow.rank).toBeGreaterThan(1);
    expect(b.support[0]).toMatchObject({ userId: w.A, n: 1, amount: 300_000 }); expect(b.support.find((r: any) => r.userId === w.B).pts).toBe(0); expect(b.me.sportRank).toBeGreaterThan(1); expect(b.me.supportRank).toBe(1);
    expect(b.sport.some((r: any) => 'amount' in r || 'donate' in r)).toBe(false); // sportif satırlarda para yok
  });
  it('olaylar tek kez: aynı galibiyet/maç istatistiği/bağış anahtarı tekrar sayılmaz; gol-asist-savunma gerçek maç verisinden', async () => {
    const w = await world(); await w.clans.recordWin(w.B, 'm1'); await w.clans.recordWin(w.B, 'm1'); await w.contrib.win(w.B, 'm1');
    await w.contrib.match(w.B, 'm1', { won: true, goals: 2, assists: 1, tackles: 5, saves: 3 }); await w.contrib.match(w.B, 'm1', { won: true, goals: 9, assists: 9, tackles: 99, saves: 99 });
    const r: any = (await w.contrib.board(w.A, 'wk')).sport.find((x: any) => x.userId === w.B); expect(r).toMatchObject({ win: 1, goal: 2, assist: 1, defense: 2 }); expect(r.pts).toBe(1 * PTS.win + 2 * PTS.goal + 1 * PTS.assist + 2 * PTS.defense);
    await w.contrib.tournament(w.C, 'war1:0'); await w.contrib.tournament(w.C, 'war1:0'); expect((await w.contrib.board(w.A, 'wk')).sport.find((x: any) => x.userId === w.C).tour).toBe(1);
    await w.clans.setCfg(BIG_DON, 't'); await w.clans.creditWallet(w.A, 100_000, 'earned', 's2'); await w.clans.donate(w.A, 10_000, 'same'); await w.clans.donate(w.A, 10_000, 'same'); expect((await w.contrib.board(w.A, 'wk')).support.find((x: any) => x.userId === w.A).n).toBe(1);
  });
  it('kişisel reklam verisi varsayılan özel ve puana girmez; paylaşım açılırsa yalnız sayaç görünür', async () => {
    const w = await world(); await w.contrib.ad(w.C, 't1'); await w.contrib.ad(w.C, 't2'); await w.contrib.ad(w.C, 't2');
    const forB: any = await w.contrib.board(w.B, 'wk'); expect(forB.sport.find((x: any) => x.userId === w.C).ads).toBeUndefined(); const forC: any = await w.contrib.board(w.C, 'wk'); expect(forC.sport.find((x: any) => x.userId === w.C).ads).toBe(2);
    expect(forC.sport.find((x: any) => x.userId === w.C).pts).toBe(0); expect(forC.support.find((x: any) => x.userId === w.C).pts).toBe(0);
    await w.contrib.setShareAds(w.C, true); expect(((await w.contrib.board(w.B, 'wk')) as any).sport.find((x: any) => x.userId === w.C).ads).toBe(2);
  });
  it('yalnız güncel üye görür; klandan çıkan erişemez', async () => {
    const w = await world(); expect(await w.contrib.board(w.X, 'wk')).toEqual({ error: 'no_clan' }); expect(await w.clans.leave(w.C)).toEqual({ ok: true }); expect(await w.contrib.board(w.C, 'wk')).toEqual({ error: 'no_clan' }); const b: any = await w.contrib.board(w.A, 'wk'); expect(b.sport.map((r: any) => r.userId)).not.toContain(w.C);
  });
  it('dönem kapanışı: unvan/rozet/yıldız/haber üretilir, tek kez; yeni dönemde sayaç sıfırlanır, eski dönem arşivden okunur', async () => {
    const w = await world(); const wk0 = periodKey('wk', w.clock.t); await w.clans.recordWin(w.B, 'm1'); await w.clans.recordWin(w.B, 'm2'); await w.clans.recordWin(w.B, 'm4'); await w.clans.recordWin(w.B, 'm5'); await w.clans.recordWin(w.C, 'm3');
    await w.contrib.match(w.B, 'm1', { won: true, goals: 1, assists: 0, tackles: 0, saves: 0 }); await w.contrib.match(w.C, 'm3', { won: true, goals: 3, assists: 2, tackles: 8, saves: 0 });
    w.clock.t += WEEK; const wk1 = periodKey('wk', w.clock.t); expect(wk1).not.toBe(wk0); const cur: any = await w.contrib.board(w.A, 'wk'); expect(cur.sport.every((r: any) => r.pts === 0)).toBe(true); // sıfırlandı
    const old: any = await w.contrib.board(w.A, 'wk', wk0); expect(old.sport[0]).toMatchObject({ userId: w.B }); expect(old.star).toMatchObject({ userId: w.C });
    expect(await w.contrib.closePeriod('wk', wk0)).toMatchObject({ clans: 1 }); expect(await w.contrib.closePeriod('wk', wk0)).toEqual({ clans: 0, awards: 0 });
    const bAw = (await w.contrib.awards(w.B)).awards.map((a: any) => a.kind), cAw = (await w.contrib.awards(w.C)).awards.map((a: any) => a.kind); expect(bAw).toContain('hero'); expect(cAw).toEqual(expect.arrayContaining(['striker', 'playmaker', 'wall', 'star'])); expect(bAw).not.toContain('star');
    const news: any[] = (await w.st.kvGet(`clannews:${w.cid}`)) || []; expect(news.some((n) => n.type === 'contrib_close')).toBe(true); expect(((await w.contrib.board(w.A, 'wk')) as any).sport.find((r: any) => r.userId === w.B).title).toBe('hero');
    expect(sportPts({ key: 'x', win: 8, goal: 0, assist: 0, defense: 0, tour: 0, best: 0, bestMatch: '' })).toBe(24); // örnek: 8 galibiyet = 24 puan
  });
});
const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
describe('39/64 katkı HTTP', () => { it('yetkisiz 401; klansız 404; geçersiz dönem 400', async () => {
  expect((await fetch(base + '/api/clan/contrib')).status).toBe(401); const tk = (await (await fetch(base + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'KatkiX', password: 'secret1' }) })).json()).token; const h = { authorization: `Bearer ${tk}` };
  expect((await fetch(base + '/api/clan/contrib', { headers: h })).status).toBe(404); expect((await fetch(base + '/api/clan/contrib?period=zz', { headers: h })).status).toBe(400); expect((await fetch(base + '/api/clan/contrib/awards', { headers: h })).status).toBe(200); }); });
