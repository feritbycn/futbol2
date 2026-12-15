import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { mergeEco, ECO_DEFAULTS } from '../server/src/ecoCfg';
import * as G from '../web-app/src/game/state';
import * as K from '../web-app/src/game/coach';
import * as TE from '../web-app/src/game/tdEco';
import { ECO, applyEcoCfg } from '../web-app/src/game/ecoCfg';

const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const store = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 't', adminToken: 'adm' } as any);
await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
const j = async (m: string, p: string, b?: any, h: Record<string, string> = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { s: r.status, d }; };
const adm = { 'x-admin-token': 'adm' }; const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const mkSave = () => G.newSave({ lang: 'tr', username: 'td1', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'S', slogan: '' } } as any);
const coach = (seed: string, gen: number, stars: number): K.Coach => ({ ...K.makeCoach(seed, 'M', gen, gen, 't'), gen, stars, id: `CO-${seed}` });

describe('Aşama 9-10: TD satışı ve fiyatlar', () => {
  it('piyasa değeri her yıldızda belirtilen aralıkta; GEN arttıkça artar (üstel); 75-77 GEN epik ~yüz binlerce', () => {
    const rng: Record<number, [number, number]> = { 1: [10_000, 30_000], 2: [40_000, 100_000], 3: [150_000, 350_000], 4: [500_000, 1_500_000], 5: [2_500_000, 10_000_000] }; const gr: Record<number, [number, number]> = { 1: [46, 56], 2: [56, 64], 3: [64, 72], 4: [72, 82], 5: [82, 92] };
    for (const st of [1, 2, 3, 4, 5]) { let prev = 0; for (let g = gr[st][0]; g <= gr[st][1]; g++) { const v = TE.tdValue(coach(`a${st}${g}`, g, st)); expect(v).toBeGreaterThanOrEqual(rng[st][0]); expect(v).toBeLessThanOrEqual(rng[st][1]); expect(v).toBeGreaterThanOrEqual(prev); prev = v; } }
    const e = TE.tdValue(coach('epic', 76, 4)); expect(e).toBeGreaterThan(500_000); expect(e).toBeLessThan(1_500_000); expect(K.hireFee(coach('epic', 76, 4))).toBe(e);
    const lo = TE.tdValue(coach('l', 47, 1)); const hi = TE.tdValue(coach('h', 90, 5)); expect(hi / lo).toBeGreaterThan(100); // yüksek güçte kontrollü hızlanan artış
  });
  it('maaş fiyatla orantılı ve admin katsayısıyla değişir; yeni oyuncu temel TD alabilir', () => {
    const w1 = TE.tdSalary(50, 1), w4 = TE.tdSalary(76, 4); expect(w4).toBeGreaterThan(w1 * 10); expect(K.severance(coach('s', 60, 2))).toBe(coach('s', 60, 2).salary * ECO.td.severanceMatches);
    const s = mkSave(); const cheap = K.market(s).filter((c) => c.stars <= 2); expect(cheap.length).toBeGreaterThan(0); expect(cheap.some((c) => c.fee <= 100_000)).toBe(true); expect(s.money).toBeGreaterThan(0);
  });
  it('doğrudan satış piyasanın %50-70\'i, kesinti ve net hesaplanır; fiyat sabit (yeniden zar yok)', () => {
    const s = mkSave(); const c = coach('q', 70, 3); (K.coachSt(s) as any).owned.push(c); const q = TE.saleQuote(s, c); expect(q.pct).toBeGreaterThanOrEqual(50); expect(q.pct).toBeLessThanOrEqual(70); expect(q.gross).toBe(Math.round(q.value * q.pct / 100)); expect(q.net).toBe(q.gross - q.fee - q.severance); expect(TE.saleQuote(s, c)).toEqual(q);
  });
  it('satış atomik: para bir kez eklenir, TD envanterden çıkar, ikinci satış reddedilir; fiyat değişirse reddedilir; geçmiş kaydı', () => {
    const s = mkSave(); const c = coach('w', 70, 3); (K.coachSt(s) as any).owned.push(c); const m0 = s.money; const q = TE.saleQuote(s, c);
    expect(TE.sellCoach(s, c.id, q.net + 1).err).toBe('price_changed'); expect(s.money).toBe(m0);
    const r = TE.sellCoach(s, c.id, q.net); expect(r.ok).toBe(true); expect(s.money).toBe(m0 + q.net); expect((K.coachSt(s) as any).owned.find((x: K.Coach) => x.id === c.id)).toBeUndefined(); expect(r.op).toMatchObject({ coachId: c.id, net: q.net, balBefore: m0, balAfter: m0 + q.net });
    expect(TE.sellCoach(s, c.id).err).toBe('unknown'); expect(s.money).toBe(m0 + q.net); expect(((K.coachSt(s) as any).sales as any[])[0]).toMatchObject({ id: c.id, net: q.net });
  });
  it('aktif TD satılırsa görev boşalır ve fesih bedeli düşer; sezonluk limit uygulanır', () => {
    const s = mkSave(); const c = coach('act', 72, 4); const st = K.coachSt(s) as any; st.cur = c; const q = TE.saleQuote(s, c); expect(q.active).toBe(true); expect(q.severance).toBe(K.severance(c)); const r = TE.sellCoach(s, c.id, q.net); expect(r.ok).toBe(true); expect(st.cur).toBeNull();
    const lim = ECO.td.sellPerSeason; for (let i = 0; i < lim; i++) { const x = coach(`lim${i}`, 60, 2); st.owned.push(x); TE.sellCoach(s, x.id); } const y = coach('over', 60, 2); st.owned.push(y); expect(TE.sellCoach(s, y.id).err).toBe('season_limit');
  });
  it('yönetim ayarı: doğrulama (aralık/sıra), önizleme kaydetmez, gerekçe şart, denetim ve geçmiş; oyuncu erişemez; genel uç yalnız ayarları verir', async () => {
    expect(mergeEco(ECO_DEFAULTS, { td: { star: { '2': [100, 50] } } })).toMatchObject({ ok: false }); expect(mergeEco(ECO_DEFAULTS, { td: { sellMinPct: 80, sellMaxPct: 60 } })).toMatchObject({ ok: false, err: 'td_sell_range' }); expect(mergeEco(ECO_DEFAULTS, { packs: { bronze: 'btc' } })).toMatchObject({ ok: false, err: 'bad_currency' });
    const u = (await j('POST', '/api/register', { password: 'sifre123' })).d; expect((await j('GET', '/admin/eco/cfg', undefined, bearer(u.token))).s).toBeGreaterThanOrEqual(401);
    const pv = await j('PUT', '/admin/eco/cfg', { cfg: { td: { sellMaxPct: 65 } }, preview: true }, adm); expect(pv.d.saved).toBe(false); expect(pv.d.diff).toEqual([{ path: 'td.sellMaxPct', before: 70, after: 65 }]); expect((await j('GET', '/api/eco/cfg')).d.cfg.td.sellMaxPct).toBe(70);
    expect((await j('PUT', '/admin/eco/cfg', { cfg: { td: { sellMaxPct: 65 } } }, adm)).d.err).toBe('reason_required'); const sv = await j('PUT', '/admin/eco/cfg', { cfg: { td: { sellMaxPct: 65 } }, reason: 'denge' }, adm); expect(sv.d.saved).toBe(true); expect((await j('GET', '/api/eco/cfg')).d.cfg.td.sellMaxPct).toBe(65);
    expect((await j('GET', '/admin/eco/cfg', undefined, adm)).d.history[0]).toMatchObject({ reason: 'denge', diff: [{ path: 'td.sellMaxPct' }] }); applyEcoCfg({ td: { sellMaxPct: 65 } }); expect(ECO.td.sellMaxPct).toBe(65); applyEcoCfg({ td: { sellMaxPct: 70 } });
    await j('PUT', '/admin/eco/cfg', { cfg: { td: { sellMaxPct: 70 } }, reason: 'geri' }, adm);
  });
  it('satış olayı sunucuya idempotent kaydedilir; aralık dışı tutar işaretlenir; geçersiz istek reddedilir', async () => {
    const u = (await j('POST', '/api/register', { password: 'sifre123' })).d; const ev = { opId: 'TS-1-1-CO-x1', coachId: 'CO-x1', name: 'Ali Veli', gen: 70, stars: 3, gross: 200_000, deduction: 10_000, severance: 0, net: 190_000, active: false, balBefore: 1, balAfter: 190_001 };
    const a = await j('POST', '/api/me/td/sale', ev, bearer(u.token)); expect(a.d).toMatchObject({ ok: true, dup: false, flagged: false }); expect((await j('POST', '/api/me/td/sale', ev, bearer(u.token))).d.dup).toBe(true);
    const bad = await j('POST', '/api/me/td/sale', { ...ev, opId: 'TS-1-2-CO-x2', gross: 9_000_000, net: 8_000_000 }, bearer(u.token)); expect(bad.d.flagged).toBe(true); expect((await j('POST', '/api/me/td/sale', { ...ev, opId: 'x' }, bearer(u.token))).s).toBe(400); expect((await j('POST', '/api/me/td/sale', ev)).s).toBe(401);
  });
  it('arayüz: satış modalı brüt/kesinti/fesih/net gösterir; admin ekonomi görünümü + önizleme', () => {
    const c = rd('web-app/src/screens/coachHub.tsx'); for (const k of ['SellModal', 'Piyasa değeri', 'İşlem kesintisi', 'Fesih bedeli', 'Net gelir', 'Satış geçmişi']) expect(c).toContain(k); expect(rd('admin-panel/index.html')).toContain('async ecocfg(el)'); expect(rd('admin-panel/console.html')).toContain('c:ecocfg');
  });
});
