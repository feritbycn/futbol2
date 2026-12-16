import { describe, it, expect, afterAll } from 'vitest';
import { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib } from '../server/src/clanContrib';
import { GlobalRank } from '../server/src/globalRank';

const T0 = Date.UTC(2026, 0, 5, 12); const WEEK = 7 * 86_400_000;
async function world() {
  const st = new MemoryStore(); const clock = { t: T0 }; const clans = new ClanService(st, () => clock.t); const contrib = new ClanContrib(st, clans, () => clock.t); contrib.attach(); const stad: Record<number, any> = {};
  const g = new GlobalRank(st, clans, contrib, { stadium: async (id) => stad[id] ?? null, power: async (u) => 60 + u, seats: async () => 5 }, () => clock.t, 0);
  const mk = async (n: string, guest = false) => (await st.createUser({ username: n, passHash: 'x', guest }) as any).id as number; const [A, B, C, D, E, G] = [await mk('Ali'), await mk('Burak'), await mk('Cem'), await mk('Deniz'), await mk('Efe'), await mk('Misafir', true)];
  const c1: any = await clans.createClan(A, 'Ali', { name: 'Alfa', tag: 'ALF', joinMode: 'open' }); await clans.join(B, 'Burak', c1.id); const c2: any = await clans.createClan(C, 'Cem', { name: 'Beta', tag: 'BET', joinMode: 'open' }); await clans.join(D, 'Deniz', c2.id);
  return { st, clock, clans, contrib, g, stad, A, B, C, D, E, G, c1: c1.id as number, c2: c2.id as number };
}
describe('40/64 global sıralamalar', () => {
  it('klan sportif: gerçek galibiyet puanı; altın çerçeve yalnız sportif tablodan; ekonomi lideri sportif çerçeve almaz; dönem sıfırlanır, tümü kalır', async () => {
    const w = await world(); for (const m of ['a', 'b', 'c']) await w.clans.recordWin(w.B, m); await w.clans.recordWin(w.C, 'x'); { const wk0 = (await import('@fi/shared')).weekKey(w.clock.t); await w.st.kvPut(`warwk:${w.c1}:${wk0}`, { pts: 3, played: 1 }); await w.st.kvPut(`warall:${w.c1}`, { pts: 3, played: 1 }); await w.st.kvPut(`warwk:${w.c2}:${wk0}`, { pts: 1, played: 1 }); await w.st.kvPut(`warall:${w.c2}`, { pts: 1, played: 1 }); }
    const c2 = (await w.clans.getPublic(w.c2))!; c2.balance = 9_000_000; await w.clans.savePublic(c2); const c1b = (await w.clans.getPublic(w.c1))!; c1b.balance = 1000; await w.clans.savePublic(c1b);
    const sp: any = await w.g.board(w.A, { scope: 'clan', cat: 'sport', period: 'wk' }); expect(sp.rows.map((r: any) => r.name)).toEqual(['Alfa', 'Beta']); expect(sp.rows[0]).toMatchObject({ rank: 1, score: 60, frame: 'gold' }); expect(sp.rows[1].frame).toBe('silver'); expect(sp.me).toMatchObject({ rank: 1, id: w.c1 });
    const eco: any = await w.g.board(w.A, { scope: 'clan', cat: 'economy' }); expect(eco.rows[0].name).toBe('Beta'); expect(eco.rows.every((r: any) => r.frame === null)).toBe(true); expect(eco.sportFrames).toBe(false); expect(eco.period).toBe('now'); expect(eco.me.rank).toBe(2);
    w.clock.t += WEEK + 1; expect(((await w.g.board(w.A, { scope: 'clan', cat: 'sport', period: 'wk' })) as any).total).toBe(0); expect(((await w.g.board(w.A, { scope: 'clan', cat: 'sport', period: 'all' })) as any).rows[0].score).toBe(60);
  });
  it('klan savaşı puanı haftalık ve tüm zamanlar klan sıralamasına yansır (savaş puanı × rankMult); hafta dönünce sıfırlanır, tüm zamanlar kalır', async () => {
    const w = await world(); const wk = (await import('@fi/shared')).weekKey(w.clock.t); await w.st.kvPut(`warwk:${w.c2}:${wk}`, { pts: 6, played: 1 }); await w.st.kvPut(`warall:${w.c2}`, { pts: 6, played: 1 });
    const b: any = await w.g.board(w.A, { scope: 'clan', cat: 'sport', period: 'wk' }); expect(b.rows[0]).toMatchObject({ name: 'Beta', score: 120 });
    w.clock.t += WEEK + 1; expect(((await w.g.board(w.A, { scope: 'clan', cat: 'sport', period: 'wk' })) as any).total).toBe(0); expect(((await w.g.board(w.A, { scope: 'clan', cat: 'sport', period: 'all' })) as any).rows[0]).toMatchObject({ name: 'Beta', score: 120 });
  });
  it('kategoriler: güç, itibar, taraftar, kupa, stadyum kapasite/değer/seviye, seri; doğrulanmamış/olmayan veri dışarıda', async () => {
    const w = await world(); const c1 = (await w.clans.getPublic(w.c1))!, c2 = (await w.clans.getPublic(w.c2))!; c1.prestige = 40; c1.fans = 1000; c1.stats.streak = 3; c2.prestige = 55; c2.fans = 500; c2.stats.streak = 7; await w.clans.savePublic(c1); await w.clans.savePublic(c2);
    await w.st.kvPut(`trophies:${w.c1}`, 2); w.stad[w.c1] = { level: 3, capacity: 20_000, value: 5e6 }; w.stad[w.c2] = { level: 5, capacity: 15_000, value: 9e6 };
    const top = async (cat: string) => ((await w.g.board(w.A, { scope: 'clan', cat })) as any).rows.map((r: any) => r.name)[0];
    expect(await top('prestige')).toBe('Beta'); expect(await top('fans')).toBe('Alfa'); expect(await top('streak')).toBe('Beta'); expect(await top('cup')).toBe('Alfa'); expect(await top('stadiumCap')).toBe('Alfa'); expect(await top('stadiumValue')).toBe('Beta'); expect(await top('stadiumLevel')).toBe('Beta'); expect(await top('power')).toBeTruthy();
    expect(((await w.g.board(w.A, { scope: 'clan', cat: 'cup' })) as any).total).toBe(1); // kupası olmayan klan listede yok
    expect(await w.g.board(w.A, { scope: 'clan', cat: 'uydurma' })).toEqual({ error: 'invalid_category' });
  });
  it('menajer sıralaması yalnız sunucunun kabul ettiği XP; sahte yüksek seviye bildirimi sıralamayı bozmaz; misafir/yasaklı dışarıda; takım adı gerçek kulüpten', async () => {
    const w = await world(); await w.clans.syncLevel(w.A, 99, 5_000_000); const lvA = await w.clans.levelOf(w.A); expect(lvA).toBeLessThan(10); await w.clans.syncLevel(w.G, 50, 1_000_000); await w.clans.syncLevel(w.E, 3, 0);
    await w.st.saveClub({ userId: w.A, name: 'Alfa FK', short: 'ALF', country: 'TR', gender: 'M', colors: ['#111111', '#eeeeee'], emblem: { shape: 0, icon: 0, pattern: 0 } } as any);
    const b: any = await w.g.board(w.A, { scope: 'user', cat: 'manager' }); expect(b.rows.map((r: any) => r.id)).not.toContain(w.G); expect(b.rows[0]).toMatchObject({ id: w.A, name: 'Alfa FK' }); expect(b.rows[0].score).toBe(lvA); expect(b.me.rank).toBe(1);
    await w.st.ban(w.E, true); expect(((await w.g.board(w.A, { scope: 'user', cat: 'manager' })) as any).rows.map((r: any) => r.id)).not.toContain(w.E);
  });
  it('sayfalama + eşitlik kuralı: skor → ikincil → kimlik; sayfa boyutu üst sınırı; kendi sıram sayfadan bağımsız', async () => {
    const w = await world(); for (const u of [w.A, w.B, w.C, w.D, w.E]) await w.st.kvPut(`level:${u}`, 5), await w.st.kvPut(`mxp:${u}`, { accepted: 100, day: 1, dayGain: 0 }); await w.st.kvPut(`mxp:${w.D}`, { accepted: 500, day: 1, dayGain: 0 });
    const p1: any = await w.g.board(w.E, { scope: 'user', cat: 'manager', page: 1, size: 2 }); const p3: any = await w.g.board(w.E, { scope: 'user', cat: 'manager', page: 3, size: 2 }); expect(p1.total).toBe(5); expect(p1.rows.map((r: any) => r.id)).toEqual([w.D, w.A]); expect(p3.rows.length).toBe(1); expect(p3.rows[0].rank).toBe(5); expect(p1.me.rank).toBe(5); expect(p3.me.rank).toBe(5);
    expect(((await w.g.board(w.E, { scope: 'user', cat: 'manager', size: 9999 })) as any).size).toBe(50);
  });
  it('kupa (menajer): yalnız sunucu ödül kaydındaki 1. sıralar; tahmin (SkorX) dönemli; benim sıram yoksa null', async () => {
    const w = await world(); await w.st.kvPut(`prizehist:${w.B}`, [{ rank: 1 }, { rank: 2 }, { rank: 1 }]); await w.st.kvPut(`prizehist:${w.C}`, [{ rank: 3 }]);
    const cup: any = await w.g.board(w.A, { scope: 'user', cat: 'cup' }); expect(cup.rows).toHaveLength(1); expect(cup.rows[0]).toMatchObject({ id: w.B, score: 2 }); expect(cup.me).toMatchObject({ rank: null, score: 0 });
    const d = new Date(T0).toISOString().slice(0, 10); void d; await w.st.kvPut(`skx:${w.D}`, { tp: 120, correct: 9, per: {} }); expect(((await w.g.board(w.A, { scope: 'user', cat: 'predict', period: 'all' })) as any).rows[0]).toMatchObject({ id: w.D, score: 120 }); expect(((await w.g.board(w.A, { scope: 'user', cat: 'predict', period: 'wk' })) as any).total).toBe(0);
  });
});
const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
describe('40/64 global sıralama HTTP', () => { it('yetkisiz 401; geçersiz kapsam/kategori 400; yazma yolu yok (sahte yerel puan kabul edilmez)', async () => {
  expect((await fetch(base + '/api/rank/global?scope=clan')).status).toBe(401); const tk = (await (await fetch(base + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'SiraX', password: 'secret1' }) })).json()).token; const h = { authorization: `Bearer ${tk}`, 'content-type': 'application/json' };
  expect((await fetch(base + '/api/rank/global?scope=zz', { headers: h })).status).toBe(400); expect((await fetch(base + '/api/rank/global?scope=clan&cat=hile', { headers: h })).status).toBe(400); const ok = await (await fetch(base + '/api/rank/global?scope=clan&cat=sport&period=wk', { headers: h })).json(); expect(ok.rows.filter((r: any) => !r.sim)).toEqual([]); /* Aşama 63: yalnız simülasyon satırları olabilir */ expect(ok.me.rank).toBeNull();
  for (const m of ['POST', 'PUT', 'DELETE']) expect([404, 405]).toContain((await fetch(base + '/api/rank/global', { method: m, headers: h, body: JSON.stringify({ scope: 'user', cat: 'sport', score: 999999 }) })).status);
  expect((await (await fetch(base + '/api/rank/categories', { headers: h })).json()).clan).toContain('stadiumValue'); }); });
