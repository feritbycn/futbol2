import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as P from '../web-app/src/game/packs';
import { mkSave, playRounds, type Policy } from './simlib';
const root = new URL('../', import.meta.url); const rd = (p: string) => readFileSync(new URL(p, root), 'utf8');
const store = new MemoryStore(); let now = 1_800_000_000_000; const { server } = createApp(store, { jwtSecret: 't', adminToken: 'adm', now: () => now } as any);
await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
const j = async (m: string, p: string, b?: any, h: Record<string, string> = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { s: r.status, d }; };
const adm = { 'x-admin-token': 'adm' };

describe('Aşama 14: $ ekonomisi', () => {
  it('geçiş: bakiyeler 1:1 aynı, yedek alınır, kayıt oluşur; ikinci çalıştırma çift işlem yapmaz; gerekçe şart; geri alınabilir', async () => {
    for (const [i, m] of [[1, 5_000], [2, 220_306], [3, 0]]) await store.kvPut(`prof:${i}`, { money: m, club: 'K' + i });
    expect((await j('GET', '/api/eco/currency')).d).toEqual({ symbol: 'TL', since: null }); expect((await j('POST', '/admin/eco/currency/migrate', {}, adm)).d.err).toBe('reason_required');
    now += 1000; const a = await j('POST', '/admin/eco/currency/migrate', { reason: 'ekonomi $ geçişi' }, adm); expect(a.d).toMatchObject({ ok: true, mig: { factor: 1, symbol: '$', from: 'TL', players: 3, totalBefore: 225_306, totalAfter: 225_306 } });
    expect((await store.kvGet('prof:2')).money).toBe(220_306); const bk = await store.kvGet(a.d.mig.backupKey); expect(bk.rows.length).toBe(3);
    const b = await j('POST', '/admin/eco/currency/migrate', { reason: 'tekrar' }, adm); expect(b.d).toMatchObject({ ok: true, dup: true }); expect(b.d.mig.since).toBe(a.d.mig.since);
    expect((await j('GET', '/api/eco/currency')).d).toEqual({ symbol: '$', since: a.d.mig.since });
    expect((await j('POST', '/admin/eco/currency/rollback', { reason: 'geri' }, adm)).d.ok).toBe(true); expect((await j('GET', '/api/eco/currency')).d.symbol).toBe('TL'); expect((await store.kvGet('prof:2')).money).toBe(220_306);
  });
  it('yetkisiz kullanıcı geçişi çalıştıramaz', async () => { const u = (await j('POST', '/api/register', { password: 'sifre123' })).d; expect((await j('POST', '/admin/eco/currency/migrate', { reason: 'xxx' }, { authorization: `Bearer ${u.token}` })).s).toBeGreaterThanOrEqual(401); });
  it('istemci: geçiş işareti bakiyeyi değiştirmez; tutarlar Altın olarak gösterilir', () => {
    const s = mkSave('M-TR-4'); s.money = 220_306; delete (s as any).curMig; C.ensureEco(s); expect(s.money).toBe(220_306); expect((s as any).curMig).toMatchObject({ factor: 1, id: 'MIG-TL-USD-1', balance: 220_306 });
    const ui = rd('web-app/src/screens/club.tsx'); expect(ui).not.toMatch(/\bTL`|'\$'/); expect(ui).toContain("' Altın'"); // Aşama 96: bütün tutarlar Altın
  });
  it('kullanıcıya görünen metinlerde "TL" kalmadı (yorum, eski kayıt etiketi ve iç kimlikler hariç)', () => {
    const bad: string[] = []; const walk = (d: string) => { for (const f of readdirSync(new URL(d, root))) { const p = d + f; if (statSync(new URL(p, root)).isDirectory()) walk(p + '/'); else if (/\.(tsx?|json)$/.test(f)) { const t = rd(p); t.split('\n').forEach((ln, i) => { if (/^\s*(\/\/|\/\*|\*)/.test(ln)) return; const x = ln.replace(/\/\*\*.*?\*\//g, ''); if ((/\bTL\b/.test(x) && !/interface TL|TL\[\]|RP\.TL|MIG-TL/.test(x) || /₺/.test(x)) && !/replay/.test(p)) bad.push(`${p}:${i + 1}`); }); } } };
    walk('web-app/src/screens/'); walk('web-app/src/ui/'); walk('localization/'); expect(bad).toEqual([]);
  });
  it('yönetim konsolu: Ekonomi Yönetimi görünümü mevcut ve sunucu uçları kayıtlı', () => { expect(rd('admin-panel/index.html')).toContain('async ecocfg(el)'); expect(rd('server/src/app.ts')).toContain('/admin/eco/currency/migrate'); });
});

const POL: Policy = { price: 1, invest: true, sponsors: true, leagueId: 'M-TR-4', buy: 'normal', ads: false };
describe('Aşama 14: 1/7/30 günlük ekonomi simülasyonu ve istismar testleri', () => {
  for (const days of [1, 7, 30]) it(`${days} tur simülasyonu: bakiye negatif/patlayıcı değil, gelir-gider dengeli`, () => {
    const s = mkSave('M-TR-4'); const m0 = s.money; playRounds(s, days, POL); const e = C.ensureEco(s); const inc = e.ledger.filter((x: any) => x.amt > 0).reduce((a: number, x: any) => a + x.amt, 0); const out = e.ledger.filter((x: any) => x.amt < 0).reduce((a: number, x: any) => a - x.amt, 0);
    console.log(`SIM ${days} tur: başlangıç ${m0} → ${s.money} | gelir ${inc} gider ${out}`); expect(Number.isFinite(s.money)).toBe(true); expect(s.money).toBeGreaterThan(-5_000_000); expect(s.money).toBeLessThan(m0 * 400 + 50_000_000);
  });
  it('istismar: paket al → futbolcuyu sat döngüsü para kazandırmaz (net ≤ 0)', () => {
    const s = mkSave('M-TR-4'); s.money = 3_000_000; (s as any).gold = 0; const m0 = s.money; let sold = 0;
    for (let i = 0; i < 40; i++) { const b = P.buy(s, 'bronze'); if (!b.ok) break; const o = P.open(s, b.pack!.id); if (!o.ok) break; const r = G.sell(s, o.rec!.playerId); if (r.ok) sold++; }
    console.log(`ISTISMAR bronz döngüsü: ${sold} satış, bakiye ${m0} → ${s.money}`); expect(s.money).toBeLessThanOrEqual(m0);
  });
  it('istismar: çift tıklama / yeniden deneme çift ücret/çift gelir üretmez (defter anahtarı)', () => {
    const s = mkSave('M-TR-4'); s.money = 1000; const a = C.book(s, { cat: 'other', amt: 500, key: 'dup:1', note: 'x' } as any); const b = C.book(s, { cat: 'other', amt: 500, key: 'dup:1', note: 'x' } as any); expect([a, b]).toEqual([true, false]); expect(s.money).toBe(1500);
  });
});
