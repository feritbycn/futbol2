import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { generatePlayer, createRng, applySession, planTransfer, poolPoints, ledger, feeFor, normXf, XF_DEFAULT, needFor, contOvr, PTS_PER_UNIT, type Player } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { TrainXfer } from '../server/src/trainXfer';
const mk = (seed: number, o: any = {}): Player => generatePlayer(createRng(seed), { gender: 'M', position: 'ST', ovr: 60, age: 20, ...o });
const train = (p: Player, n: number) => { for (let i = 0; i < n; i++) applySession(p, 'shoot', 'finishing', 'intense', {}); };
const sumUnits = (p: Player) => Object.values(ledger(p)).reduce((a, b) => a + (b || 0), 0);
describe('V4.3.22 antrenman aktarımı: kurallar', () => {
  it('antrenman defteri yalnız antrenmanla dolar; yeni oyuncuda 0; XP/doğal güç ayrı', () => {
    const p = mk(1, { potential: 99 }); expect(poolPoints(p)).toBe(0); const xp0 = p.xp, tp0 = JSON.stringify(p.attrs); train(p, 12); expect(poolPoints(p)).toBeGreaterThan(300); expect(p.xp).toBeGreaterThan(xp0); expect(JSON.stringify(p.attrs)).not.toBe(tp0);
  });
  it('%10 kayıp: alınan puan = teslim + kayıp; kaynak düşer, hedef artar; toplam gelişim ÇOĞALMAZ', () => {
    const a = mk(2, { potential: 99 }), b = mk(3, { potential: 99, ovr: 58 }); train(a, 30); const pool = poolPoints(a); const c = XF_DEFAULT; const before = sumUnits(a) + sumUnits(b);
    const pl = planTransfer(a, b, Math.min(pool, 800), c); expect(pl.ok).toBe(true); expect(pl.delivered).toBeLessThan(pl.taken); expect(Math.abs(pl.delivered - Math.round(pl.taken * 0.9))).toBeLessThanOrEqual(2); expect(pl.lost).toBe(pl.taken - pl.delivered);
    const after = sumUnits(pl.src) + sumUnits(pl.tgt); expect(after).toBeLessThan(before); expect(before - after).toBeCloseTo(pl.lost / PTS_PER_UNIT, 1); expect(pl.src.ovr).toBeLessThanOrEqual(a.ovr); expect(pl.tgt.ovr).toBeGreaterThanOrEqual(b.ovr);
    expect(a.id).toBe(pl.src.id); expect(pl.src.potential).toBe(a.potential); expect(pl.src.stars).toBe(a.stars); expect(pl.src.level).toBe(a.level); expect(pl.src.skills).toEqual(a.skills); expect(poolPoints(a)).toBe(pool); // girdi değişmez
  });
  it('potansiyel sınırı: hedefe sığmayan puan kaynakta kalır; sığmıyorsa işlem engellenir', () => {
    const a = mk(4, { potential: 99 }), b = mk(5, { ovr: 60 }); train(a, 40); b.potential = b.ovr; // hedef potansiyelde
    const pl = planTransfer(a, b, Math.min(poolPoints(a), 2000), XF_DEFAULT); if (pl.ok) { expect(pl.tgt.ovr).toBeLessThanOrEqual(b.potential); expect(pl.taken).toBeLessThan(Math.min(poolPoints(a), 2000)); expect(poolPoints(pl.src)).toBe(poolPoints(a) - pl.taken); } else expect(pl.err).toBe('no_room');
    const c = mk(6, { ovr: 60 }); c.potential = c.ovr + 1; const p2 = planTransfer(a, c, Math.min(poolPoints(a), 5000), XF_DEFAULT); if (p2.ok) expect(p2.tgt.ovr).toBeLessThanOrEqual(c.potential);
  });
  it('doğrulamalar: aynı oyuncu, puan yok, min/max, kayıp 0 ve ücret dilimleri; aynı puan iki kez kullanılamaz', () => {
    const a = mk(7, { potential: 99 }), b = mk(8, { potential: 99 }); expect(planTransfer(a, a, 100, XF_DEFAULT).err).toBe('same'); expect(planTransfer(a, b, 100, XF_DEFAULT).err).toBe('no_points'); train(a, 30);
    expect(planTransfer(a, b, 10, XF_DEFAULT).err).toBe('below_min'); expect(planTransfer(a, b, 10001, XF_DEFAULT).err).toBe('above_max'); expect(planTransfer(a, b, 100, { ...XF_DEFAULT, enabled: false }).err).toBe('disabled');
    const c = XF_DEFAULT; expect([500, 501, 1000, 2500, 5000, 10000].map((x) => feeFor(c, x))).toEqual([2500, 5000, 5000, 12500, 25000, 50000]); expect(feeFor(c, 10001)).toBeNull();
    const p1 = planTransfer(a, b, 300, c); expect(p1.ok).toBe(true); const left = poolPoints(p1.src); const p2 = planTransfer(p1.src, mk(9, { potential: 99 }), 99999, { ...c, max: 100000, tiers: [{ upTo: 100000, fee: 1 }] }); expect(p2.taken).toBeLessThanOrEqual(left + 1); // kalan puandan fazlası alınamaz
    const z = planTransfer(a, b, 300, { ...c, lossPct: 0 }); expect(z.lost).toBe(0);
  });
  it('yeniden aktarım: hedefe gelen puan tekrar aktarılabilir ve her seferinde yeni kayıp uygulanır', () => {
    const a = mk(10, { potential: 99 }), b = mk(11, { potential: 99, ovr: 55 }), d = mk(12, { potential: 99, ovr: 55 }); train(a, 40); const p1 = planTransfer(a, b, 1000, XF_DEFAULT); expect(p1.ok).toBe(true); const bPool = poolPoints(p1.tgt); expect(bPool).toBeGreaterThan(0);
    const p2 = planTransfer(p1.tgt, d, bPool, XF_DEFAULT); expect(p2.ok).toBe(true); expect(p2.delivered).toBeLessThan(p2.taken);
  });
  it('normXf sınırlar ve dilim doğrulaması', () => { const c = normXf({ daily: 999, tiers: [{ upTo: 5, fee: 1 }, { upTo: 3, fee: 2 }] }); expect(c.daily).toBe(50); expect(c.tiers[0].upTo).toBe(3); expect(normXf({ tiers: [{ upTo: 5, fee: 1 }, { upTo: 5, fee: 2 }] }).tiers).toEqual(XF_DEFAULT.tiers); expect(contOvr(mk(1))).toBeGreaterThan(0); void needFor; });
});
describe('V4.3.22 antrenman aktarımı: sunucu', () => {
  it('günlük 3 / haftalık 21 limit, iptal hak düşürmez, çift opId tek işlem, ücret/kayıp doğrulaması, gün yenilenmesi, admin ayar+istatistik', async () => {
    let clock = Date.UTC(2026, 11, 16, 9, 0, 0); const st = new MemoryStore(); const x = new TrainXfer(st, () => clock);
    const body = (i: number, over: any = {}) => ({ opId: `op-test-${i}-${Math.random().toString(36).slice(2, 8)}`, srcId: 'A' + i, tgtId: 'B' + i, srcName: 'A', tgtName: 'B', taken: 500, delivered: 450, lost: 50, gold: 2500, srcGen: [60, 59], tgtGen: [55, 56], ...over });
    expect((await x.commit(1, body(1, { gold: 100 }))).ok).toBe(false); expect((await x.commit(1, body(1, { delivered: 500, lost: 0 }))).ok).toBe(false); expect((await x.commit(1, body(1, { taken: 20, delivered: 18, lost: 2 }))).ok).toBe(false); expect((await x.commit(1, body(1, { srcId: 'A1', tgtId: 'A1' }))).ok).toBe(false);
    const s0 = await x.status(1); expect(s0.daily.left).toBe(3); const o1 = body(1); expect((await x.commit(1, o1)).ok).toBe(true); const dup = await x.commit(1, o1); expect((dup as any).dup).toBe(true); expect((await x.status(1)).daily.used).toBe(1); // aynı opId çift sayılmaz
    const o2 = body(2); await x.commit(1, o2); expect((await x.cancel(1, o2.opId)).ok).toBe(true); expect((await x.status(1)).daily.used).toBe(1); expect((await x.cancel(1, o2.opId)).ok).toBe(false); // iptal hakkı iade eder, tekrar iptal edilemez
    expect((await x.commit(1, body(3))).ok).toBe(true); expect((await x.commit(1, body(4))).ok).toBe(true); const lim = await x.commit(1, body(5)); expect((lim as any).err).toBe('daily_limit'); expect((await x.status(1)).daily.left).toBe(0); expect((await x.status(1)).resetInMs).toBeGreaterThan(0);
    expect((await x.commit(2, body(6))).ok).toBe(true); // başka hesabın hakkı ayrı
    clock += 15 * 3600_000; expect((await x.status(1)).daily.left).toBe(3); // sunucu gün başlangıcında yenilenir (istemci saatine bağlı değil)
    for (let d = 0; d < 6; d++) { for (let i = 0; i < 3; i++) await x.commit(7, body(100 + d * 3 + i)); clock += 24 * 3600_000; }
    const wk = await x.status(7); expect(wk.weekly.used).toBeLessThanOrEqual(21); expect((await x.setCfg({ weekly: 2, reason: 'test' }, 'a')).ok).toBe(true); expect((await x.commit(8, body(200))).ok).toBe(true); expect((await x.commit(8, body(201))).ok).toBe(true); expect(((await x.commit(8, body(202))) as any).err).toBe('weekly_limit');
    expect((await x.setCfg({ daily: 99, reason: 'test' }, 'a')).ok).toBe(false); expect((await x.setCfg({ daily: 4 }, 'a')).ok).toBe(false); expect((await x.setCfg({ max: 20000, reason: 'test' }, 'a')).ok).toBe(false); // dilimler azami miktarı kapsamalı
    expect((await x.setCfg({ enabled: false, reason: 'test' }, 'a')).ok).toBe(true); expect(((await x.commit(9, body(300))) as any).err).toBe('disabled');
    const v = await x.adminView(); expect(v.stats.ops).toBeGreaterThan(3); expect(v.stats.gold).toBe(v.stats.ops * 2500); expect(v.stats.lost).toBe(v.stats.ops * 50); const u = await x.userView(1); expect(u.history.length).toBeGreaterThan(0); expect(u.totals.ops).toBe(3);
  });
  it('HTTP: kimlik doğrulama, durum ve admin uçları', async () => {
    const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k', adminToken: 'bt' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { status: r.status, d }; };
    const ADM = { 'x-admin-token': 'bt' };
    try {
      expect((await j('GET', '/api/trainxfer/status')).status).toBe(401); expect((await j('GET', '/admin/trainxfer')).status).toBe(401);
      const r = await j('POST', '/api/register', { username: 'xferci', password: 'secret12' }); const h = { authorization: `Bearer ${r.d.token || r.d.tok}` }; const s = await j('GET', '/api/trainxfer/status', undefined, h); expect(s.d.daily.left).toBe(3); expect(s.d.loss).toBe(10); expect(s.d.tiers.length).toBe(5);
      const c = await j('POST', '/api/trainxfer/commit', { opId: 'http-op-0001', srcId: 'a', tgtId: 'b', taken: 1000, delivered: 900, lost: 100, gold: 5000, srcGen: [70, 69], tgtGen: [60, 61] }, h); expect(c.status).toBe(200); expect(c.d.status.daily.left).toBe(2);
      expect((await j('POST', '/api/trainxfer/commit', { opId: 'http-op-0002', srcId: 'a', tgtId: 'b', taken: 1000, delivered: 900, lost: 100, gold: 1 }, h)).status).toBe(400);
      expect((await j('PUT', '/admin/trainxfer/cfg', { daily: 5, reason: 'test' }, ADM)).status).toBe(200); expect((await j('GET', '/api/trainxfer/status', undefined, h)).d.daily.limit).toBe(5);
      const ad = await j('GET', '/admin/trainxfer', undefined, ADM); expect(ad.d.stats.ops).toBe(1); expect(ad.d.stats.gold).toBe(5000); expect(ad.d.stats.lost).toBe(100); const hi = await j('GET', '/api/trainxfer/history', undefined, h); expect(hi.d.items.length).toBe(1);
    } finally { server.close(); }
  }, 60_000);
});
import { readFileSync } from 'node:fs';
describe('V4.3.22 arayüz kayıtları', () => {
  it('menü, ekran, rota, yönetim görünümü ve kısıtlar bağlı; XP/görev çağrısı yok', () => {
    const main = readFileSync('web-app/src/screens/main.tsx', 'utf8'), app = readFileSync('web-app/src/App.tsx', 'utf8'), scr = readFileSync('web-app/src/screens/trainXfer.tsx', 'utf8'), mod = readFileSync('web-app/src/game/trainXfer.ts', 'utf8');
    expect(main).toContain("go('trainXfer'"); expect(app).toContain('trainXfer: TrainXferScreen'); expect(scr).toContain('Günlük antrenman aktarımı hakkını kullandın. Hakların yenilendiğinde tekrar aktarım yapabilirsin.'); expect(scr).toContain('Aktarım kaybı'); expect(scr).toContain('Nasıl çalışır?');
    for (const r of ["'loan'", "'market'", "'training'", "'live'"]) expect(mod).toContain(r); expect(mod).not.toMatch(/Goals\.|\.xp \+=|addXp|mission/i); expect(mod).toContain('/api/trainxfer/cancel');
    const idx = readFileSync('admin-panel/index.html', 'utf8'), con = readFileSync('admin-panel/console.html', 'utf8'); expect(idx).toContain('async trainxfer(el)'); expect(idx).toContain("['trainxfer','config.read']"); expect(con).toContain("trainxfer:['🔄','Antrenman Aktarımı Yönetimi'"); expect(con).toContain("'c:trainxfer'"); expect(idx).not.toContain('<textarea');
    for (const p of ['Günlük aktarım limiti', 'Haftalık aktarım limiti', 'kayıp oranı', 'Minimum aktarım miktarı', 'Toplam harcanan altın', 'Toplam kaybedilen puan', 'Şüpheli işlem kayıtları', 'Kullanıcı aktarım geçmişi']) expect(idx).toContain(p);
  });
});
