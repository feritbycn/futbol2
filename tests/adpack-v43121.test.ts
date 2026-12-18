import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { AdPackService } from '../server/src/adpack';
import { boundGuard } from '../server/src/adpackRoutes';
import { ADPACK_DEFAULT, validateAdPack, drawAdPack, adPackOdds, istDay } from '@fi/shared';
import * as P from '../web-app/src/game/packs';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

const DAY = 86_400_000; const T0 = Date.UTC(2026, 5, 10, 12, 0, 0); // 15:00 İstanbul
const mk = (t = { v: T0 }, rnd?: () => number) => { const st = new MemoryStore(); const sv = new AdPackService(st, () => t.v, rnd); return { st, sv, t }; };
const full = async (sv: AdPackService, uid: number, tx: string) => { const s: any = await sv.start(uid, 'M'); if (s.error) return s; return sv.commit(uid, s.nonce, tx); };

describe('V4.3.121 yapılandırma doğrulama', () => {
  it('varsayılan 3 hak ve 50–59/80, 60–65/18, 66–70/2 (toplam 100)', () => { expect(ADPACK_DEFAULT.daily).toBe(3); expect(ADPACK_DEFAULT.bands.map((b) => [b.min, b.max, b.weight])).toEqual([[50, 59, 80], [60, 65, 18], [66, 70, 2]]); expect(validateAdPack(ADPACK_DEFAULT).ok).toBe(true); });
  it('geçersizler reddedilir: toplam≠100, çakışma, ondalık, aralık dışı, negatif, ters aralık, günlük sınır', () => {
    const b = (x: any) => validateAdPack({ ...ADPACK_DEFAULT, ...x }) as any;
    expect(b({ bands: [{ min: 50, max: 59, weight: 80 }, { min: 60, max: 65, weight: 19 }] }).err).toBe('weights_not_100');
    expect(b({ bands: [{ min: 50, max: 60, weight: 50 }, { min: 60, max: 65, weight: 50 }] }).err).toBe('band_overlap');
    expect(b({ bands: [{ min: 50.5, max: 60, weight: 100 }] }).err).toBe('band_not_integer'); expect(b({ bands: [{ min: 10, max: 60, weight: 100 }] }).err).toBe('band_range'); expect(b({ bands: [{ min: 60, max: 50, weight: 100 }] }).err).toBe('band_range');
    expect(b({ bands: [{ min: 50, max: 59, weight: -10 }, { min: 60, max: 65, weight: 110 }] }).err).toBe('weight_range'); expect(b({ daily: 21 }).err).toBe('daily_invalid'); expect(b({ daily: 0 }).ok).toBe(true);
  });
  it('yönetici kaydı: geçersiz kaydedilmez, gerekçe şart, geçmişe önce/sonra yazılır', async () => {
    const { sv } = mk(); expect(((await sv.setCfg({ ...ADPACK_DEFAULT, daily: 99 }, 'a', 'test')) as any).error).toBe('daily_invalid'); expect(((await sv.setCfg({ ...ADPACK_DEFAULT, daily: 5 }, 'a', '')) as any).error).toBe('reason_required');
    expect(((await sv.setCfg({ ...ADPACK_DEFAULT, daily: 5 }, 'a', 'deneme')) as any).ok).toBe(true); expect((await sv.cfg()).daily).toBe(5); const h = await sv.history(); expect(h.length).toBe(1); expect(h[0].before.daily).toBe(3); expect(h[0].after.daily).toBe(5);
  });
});
describe('V4.3.121 günlük hak ve doğrulama (sunucu)', () => {
  it('3 başarılı talep, dördüncü reddedilir; iptal/yarım kalan hak tüketmez; ertesi gün (İstanbul 00:00) yenilenir', async () => {
    const { sv, t } = mk(); for (let i = 0; i < 3; i++) expect(((await full(sv, 1, 'tx' + i)) as any).ok).toBe(true); expect(((await sv.start(1, 'M')) as any).error).toBe('limit');
    t.v += DAY; expect(((await sv.start(1, 'M')) as any).nonce).toBeTruthy();
  });
  it('iptal edilen / yüklenemeyen reklam hak tüketmez', async () => {
    const { sv } = mk(); for (let i = 0; i < 6; i++) { const s: any = await sv.start(2, 'F'); expect(s.nonce).toBeTruthy(); expect((await sv.cancel(2, s.nonce) as any).released).toBe(true); } expect((await sv.state(2)).left).toBe(3);
  });
  it('gece yarısı sınırı: 23:59\'da başlayan talep o güne yazılır (ertesi gün sayacı etkilenmez, çift sayılmaz)', async () => {
    const t = { v: Date.UTC(2026, 5, 10, 20, 59, 0) }; /* 23:59 İstanbul */ const { sv } = mk(t); const s: any = await sv.start(3, 'M'); t.v += 2 * 60_000; /* 00:01 ertesi gün */ const r: any = await sv.commit(3, s.nonce, 'txm'); expect(r.ok).toBe(true);
    const day0 = istDay(Date.UTC(2026, 5, 10, 20, 59, 0)); expect(r.grant.day).toBe(day0); expect((await sv.state(3)).used).toBe(0); expect((await sv.state(3)).left).toBe(3);
  });
  it('yinelenen nonce/tx ve başka hesabın tx tekrarı ödül vermez; bilinmeyen nonce reddedilir', async () => {
    const { sv } = mk(); const s: any = await sv.start(4, 'M'); expect(((await sv.commit(4, s.nonce, 'dup1')) as any).ok).toBe(true); expect(((await sv.commit(4, s.nonce, 'dup1')) as any).error).toBe('duplicate');
    const o: any = await sv.start(5, 'M'); expect(((await sv.commit(5, o.nonce, 'dup1')) as any).error).toBe('duplicate_tx'); expect(((await sv.commit(5, 'fdeadbeefdeadbeefdeadbeefdeadbeef', 'x2')) as any).error).toBe('unknown_nonce');
    expect((await sv.state(4)).used).toBe(1); expect((await sv.state(5)).used).toBe(0);
  });
  it('SSV: yanlış reklam birimi / geçersiz kullanıcı reddedilir; doğrusu verir; başka kullanıcının nonce\'u kullanılamaz', async () => {
    const { sv } = mk(); const s: any = await sv.start(6, 'M'); expect(((await sv.commitSsv('t1', '6', s.nonce, 'unitX', 'unitA')) as any).error).toBe('bad_ad_unit'); expect(((await sv.commitSsv('t1', '7', s.nonce, 'unitA', 'unitA')) as any).error).toBe('unknown_nonce');
    expect(((await sv.commitSsv('t1', '6', s.nonce, 'unitA', 'unitA')) as any).ok).toBe(true);
  });
  it('eşzamanlı 12 başlatma: en çok 3 rezervasyon; eşzamanlı 12 tamamlama: tam 3 kart', async () => {
    const { sv } = mk(); const ss: any[] = await Promise.all(Array.from({ length: 12 }, () => sv.start(8, 'M'))); const ok = ss.filter((x) => x.nonce); expect(ok.length).toBe(3);
    const rs: any[] = await Promise.all(ok.flatMap((x, i) => [sv.commit(8, x.nonce, 'c' + i), sv.commit(8, x.nonce, 'c' + i + 'b')])); expect(rs.filter((r) => r.ok).length).toBe(3); expect((await sv.state(8)).used).toBe(3);
  });
  it('yapılandırma yürürlükteyken değişse de başlamış talep kabul edilen teklifle tamamlanır; kapatılınca yeni talep yok', async () => {
    const { sv } = mk(undefined, () => 0.9999); const s: any = await sv.start(9, 'M'); await sv.setCfg({ ...ADPACK_DEFAULT, bands: [{ min: 80, max: 85, weight: 100 }] }, 'a', 'degisim');
    const r: any = await sv.commit(9, s.nonce, 'cfgtx'); expect(r.grant.gen).toBeLessThanOrEqual(70); expect(r.grant.cfgv).toBe(1);
    await sv.setCfg({ ...ADPACK_DEFAULT, enabled: false }, 'a', 'kapat'); expect(((await sv.start(9, 'M')) as any).error).toBe('disabled'); await sv.setCfg({ ...ADPACK_DEFAULT, daily: 0 }, 'a', 'sifir'); expect(((await sv.start(9, 'M')) as any).error).toBe('disabled');
  });
  it('ödül kalıcıdır: claim edilmeyen kart state\'te kalır, claim idempotent (çift eklenmez)', async () => {
    const { sv } = mk(); const r: any = await full(sv, 10, 'k1'); expect((await sv.state(10)).grants.length).toBe(1); const a: any = await sv.claim(10, r.grant.id); expect(a.ok).toBe(true); expect(((await sv.claim(10, r.grant.id)) as any).replay).toBe(true); expect((await sv.state(10)).grants.length).toBe(0); expect(((await sv.claim(11, r.grant.id)) as any).error).toBe('unknown_grant');
  });
  it('büyük çekiliş simülasyonu (200.000): bant oranları yapılandırmaya uyar, tüm GEN ≤ 70 ve bant içinde', () => {
    let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; const N = 200_000, bc = [0, 0, 0]; let max = 0, min = 99;
    for (let i = 0; i < N; i++) { const r = drawAdPack(ADPACK_DEFAULT, rnd(), rnd()); bc[r.band]++; max = Math.max(max, r.gen); min = Math.min(min, r.gen); const b = ADPACK_DEFAULT.bands[r.band]; expect(r.gen >= b.min && r.gen <= b.max).toBe(true); }
    const p = bc.map((c) => (c / N) * 100); expect(Math.abs(p[0] - 80)).toBeLessThan(0.6); expect(Math.abs(p[1] - 18)).toBeLessThan(0.6); expect(Math.abs(p[2] - 2)).toBeLessThan(0.3); expect(max).toBeLessThanOrEqual(70); expect(min).toBeGreaterThanOrEqual(50);
    expect(adPackOdds(ADPACK_DEFAULT)).toEqual([{ label: '50–59', pct: 80 }, { label: '60–65', pct: 18 }, { label: '66–70', pct: 2 }]);
  });
});
describe('V4.3.121 hesaba bağlı kart (istemci + sunucu uçları)', () => {
  const g = { id: 'abc123def456', gen: 57, seed: 'a1b2c3', gender: 'M' as const };
  it('paket envantere TEK kez girer, açılınca AR- kimlikli, tam sunucu GEN\'li kart olur; ikinci açma çoğaltmaz', () => {
    const s = mkSave('M-TR-1'); s.club.gender = 'M' as any; const a = P.grantAdPack(s, g), b = P.grantAdPack(s, g); expect(a.id).toBe(b.id); expect(P.pOf(s).inv.filter((x) => x.ad).length).toBe(1);
    const r = P.open(s, a.id); expect(r.ok).toBe(true); expect(r.player!.id).toBe('AR-abc123def456'); expect(r.player!.ovr).toBeGreaterThanOrEqual(g.gen - 1); expect(r.player!.ovr).toBeLessThanOrEqual(g.gen + 1); expect((r.player as any)._bound).toBe(true); expect(P.isBound(r.player)).toBe(true);
    P.grantAdPack(s, g); expect(P.pOf(s).inv.length).toBe(0); expect(s.players.filter((p) => p.id === 'AR-abc123def456').length).toBe(1);
  });
  it('satılamaz: fiyat 0, sat = serbest bırak (Altın yok); normal kart satışı değişmez', () => {
    const s = mkSave('M-TR-1'); const pk = P.grantAdPack(s, g); const p = P.open(s, pk.id).player!; const m0 = s.money; expect(G.salePrice(s, p)).toBe(0); const r = G.sell(s, p.id); expect(r.ok).toBe(true); expect(r.net).toBe(0); expect(s.money).toBe(m0); expect(s.players.some((x) => x.id === p.id)).toBe(false);
    const n = s.players.find((x) => !x.id.startsWith('AR-'))!; expect(G.salePrice(s, n)).toBeGreaterThan(0);
  });
  it('sunucu koruması: AR- kimlikli kart pazar/takas/kiralama/antrenman aktarımı gövdesinde 403; normal kimlik geçer', () => {
    const run = (body: any) => { let code = 0, nexted = false; const res: any = { status: (c: number) => { code = c; return res; }, json: () => res }; boundGuard()({ body, query: {}, params: {} } as any, res, () => { nexted = true; }); return { code, nexted }; };
    expect(run({ assetId: 'AR-abc' })).toEqual({ code: 403, nexted: false }); expect(run({ snap: { id: 'AR-x1' } }).code).toBe(403); expect(run({ ids: ['PP-1', 'AR-9'] }).code).toBe(403); expect(run({ assetA: 'AR-q' }).code).toBe(403);
    expect(run({ assetId: 'PP-PK-user-1' })).toEqual({ code: 0, nexted: true }); expect(run({ price: 100 }).nexted).toBe(true);
    const app = readFileSync('server/src/adpackRoutes.ts', 'utf8'); for (const p of ["'/api/gm'", "'/api/td'", "'/api/trainxfer'", "'/api/rental'"]) expect(app).toContain(p);
  });
  it('arayüz/yönetim metinleri ve görsel', () => {
    const u = readFileSync('web-app/src/ui/AdPackCard.tsx', 'utf8'); for (const k of ['Ücretsiz Futbolcu Paketi', 'Reklam İzle ve Aç', 'Kalan hak', 'Bugünkü paket hakkın doldu', 'hesaba bağlıdır', 'adfree.webp']) expect(u).toContain(k);
    const a = readFileSync('admin-panel/index.html', 'utf8'); expect(a).toContain('Reklamlı Futbolcu Paketi'); expect(a).toContain("['adpack','config.read']"); expect(readFileSync('admin-panel/console.html', 'utf8')).toContain("adpack:['🎬'");
    const m = readFileSync('web-app/src/screens/main.tsx', 'utf8'); expect(m).toContain('Reklam ödülü • Hesaba bağlı');
  });
});
