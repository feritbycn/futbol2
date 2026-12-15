import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import * as T from '../web-app/src/game/stadiumTiers';
import { capacityOf } from '../web-app/src/game/stadium';
import * as P from '../web-app/src/game/packs';
import { mkSave } from './simlib';

const fresh = (gold = 100000) => { T.applyTierCfg(null); const s = mkSave('M-TR-4') as any; s.diamonds = gold; return s as G.Save; };
const up = (s: G.Save, n = 1) => { let r: any; for (let i = 0; i < n; i++) r = T.upgradeTier(s, T.newReq()); return r as T.UpRes; };

describe('kademeli stadyum', () => {
  it('seviye tablosu: 6 seviye, kapasiteler, gereken geliştirmeler 10/20/40/60/100 (toplam 230)', () => {
    const c = S.DEFAULT_STAD_TIER_CFG; expect(c.targets).toEqual([5000, 12500, 22000, 35000, 50000, 75000]); expect(c.needs).toEqual([10, 20, 40, 60, 100]); expect(c.needs.reduce((a, b) => a + b)).toBe(230); expect(S.STAD_TIERS.map((t) => t.img)).toEqual(['seviye_01', 'seviye_02', 'seviye_03', 'seviye_04', 'seviye_05', 'seviye_06']);
    expect(c.gold).toEqual([25, 40, 60, 90, 140]);
  });
  it('geliştirme başına kapasite: 5.000 başlangıç için +750,+475,+325,+250,+250 (10 adımda hedef tam)', () => {
    const c = S.DEFAULT_STAD_TIER_CFG; const sum = (lvl: number, entry: number) => { let t = 0; for (let i = 0; i < c.needs[lvl - 1]; i++) t += S.stepGain(lvl, i, entry, entry + t, c); return t; };
    expect(S.stepGain(1, 0, 5000, 5000, c)).toBe(750); expect(S.stepGain(2, 0, 12500, 12500, c)).toBe(475); expect(S.stepGain(3, 0, 22000, 22000, c)).toBe(325); expect(S.stepGain(4, 0, 35000, 35000, c)).toBe(250); expect(S.stepGain(5, 0, 50000, 50000, c)).toBe(250);
    for (const [l, e] of [[1, 5000], [2, 12500], [3, 22000], [4, 35000], [5, 50000]] as const) expect(e + sum(l, e)).toBe(c.targets[l]);
    expect(5000 + sum(1, 2000) - 5000).toBeGreaterThan(0); expect(2000 + sum(1, 2000)).toBe(12500); // daha küçük başlangıçtan da hedef tam tutar
  });
  it('doğru altın düşer, kapasite artar, ilerleme/toplam saklanır; yetersiz altında hiçbir şey değişmez', () => {
    const s = fresh(60); const cap0 = capacityOf(s); const t = T.ensureStt(s); expect(t.level).toBeGreaterThanOrEqual(1);
    const lv0 = t.level, g0 = P.goldOf(s); const r = up(s); expect(r.ok).toBe(true); expect(P.goldOf(s)).toBe(g0 - P.dCost(S.goldFor(lv0, 0))); expect(capacityOf(s)).toBeGreaterThan(cap0); expect(T.ensureStt(s)).toMatchObject({ step: 1, total: 1 });
    const poor = fresh(0); (poor as any).diamonds = 0; const c1 = capacityOf(poor); const before = JSON.stringify((poor as any).stt || null); const x = up(poor); expect(x).toMatchObject({ ok: false, err: 'no_gold' }); expect(P.goldOf(poor)).toBe(0); expect(capacityOf(poor)).toBe(c1); expect(T.ensureStt(poor).total).toBe(0); void before;
  });
  it('aynı istek anahtarı iki kez işlenmez (altın/kapasite/ilerleme tek kez)', () => {
    const s = fresh(100); const g = P.goldOf(s); const a = T.upgradeTier(s, 'req-1'); const cap = capacityOf(s); const b = T.upgradeTier(s, 'req-1'); expect(a.ok && b.ok && (b as any).dup).toBe(true); expect(P.goldOf(s)).toBe(g - (a as any).cost); expect(capacityOf(s)).toBe(cap); expect(T.ensureStt(s).total).toBe(1);
  });
  it('seviye 10 geliştirmeden önce açılmaz; 10.da açılır, ilerleme 0 olur, bekleyen kutlama + görselli haber + bir kez', () => {
    const s = fresh(); const t = T.ensureStt(s); t.level = 1; t.step = 0; t.entry = capacityOf(s); t.bonus += 5000 - capacityOf(s) > 0 ? 5000 - capacityOf(s) : 0; t.entry = capacityOf(s);
    for (let i = 0; i < 9; i++) { const r: any = up(s); expect(r.levelUp).toBe(false); } expect(t.level).toBe(1); expect(t.pending).toBeNull();
    const r: any = up(s); expect(r.levelUp).toBe(true); expect(t.level).toBe(2); expect(t.step).toBe(0); expect(T.tierView(s).need).toBe(20); expect(t.pending?.level).toBe(2);
    const e = C.ensureEco(s); const n = e.news.filter((x) => x.key === 'stadtier.news'); expect(n.length).toBe(1); expect(n[0].img).toBe('stadium-tiers/seviye_02.webp'); expect(n[0].p).toMatchObject({ tier: 2 });
    expect(T.tierImg(2)).toBe('stadium-tiers/seviye_02.webp'); expect(T.tierView(s).img).toBe('stadium-tiers/seviye_02.webp'); expect(capacityOf(s)).toBeGreaterThanOrEqual(12500 - 1);
  });
  it('taraftar sayısı ile kapasite ayrı; memnuniyet ≤ 100, azalan getiri; seviye atlama küçük adımdan büyük', () => {
    const s = fresh(); const e = C.ensureEco(s); e.sat = 99.8; up(s, 5); expect(e.sat).toBeLessThanOrEqual(100); const small = S.fanPctFor(3, false), big = S.fanPctFor(3, true); expect(big).toBeGreaterThan(small); expect(S.satFor(3, true)).toBeGreaterThan(S.satFor(3, false));
    const s2 = fresh(); const f0 = C.ensureEco(s2).fans, c0 = capacityOf(s2); up(s2); const f1 = C.ensureEco(s2).fans; expect(f1 / f0).toBeLessThan(1.02); expect(capacityOf(s2)).toBeGreaterThan(c0); expect((f1 - f0) / f0).not.toBeCloseTo((capacityOf(s2) - c0) / c0, 3);
  });
  it('6. seviyeden sonra geliştirme sürer (artan maliyet, azalan kazanç, azami kapasite sınırı); yeni seviye açılmaz', () => {
    const s = fresh(1e9); const t = T.ensureStt(s); t.level = 6; t.post = 0; t.entry = capacityOf(s); const c0 = capacityOf(s); const r: any = up(s); expect(r.ok).toBe(true); expect(r.levelUp).toBe(false); expect(t.level).toBe(6); expect(capacityOf(s)).toBeGreaterThan(c0);
    expect(S.goldFor(6, 50)).toBeGreaterThan(S.goldFor(6, 0)); t.bonus = S.DEFAULT_STAD_TIER_CFG.maxCap; const x: any = up(s); expect(x.ok).toBe(false); expect(x.err).toBe('max'); expect(T.tierView(s).nextLevel).toBeNull();
  });
  it('mevcut kayıt bozulmaz: eski kayıt kapasitesini korur; büyük stadyum düşürülmez; kayıt/yükleme sonrası ilerleme kalır', () => {
    const s = fresh(); const cap = capacityOf(s); const t = T.ensureStt(s); expect(capacityOf(s)).toBe(cap); expect(t.level).toBe(S.levelForCap(cap)); up(s, 3);
    const re = JSON.parse(JSON.stringify(s)) as G.Save; expect(T.ensureStt(re)).toMatchObject({ total: 3, step: 3 }); expect(capacityOf(re)).toBe(capacityOf(s));
    (s as any).stt = undefined; (s as any).stadiumStage = 7; const big = capacityOf(s); expect(T.ensureStt(s).level).toBe(S.levelForCap(big)); expect(capacityOf(s)).toBe(big);
  });
  it('yönetici ayarı: geçersiz değerler yok sayılır, geçerli ayar maliyet/kapasiteyi değiştirir; ilerleme silinmez', () => {
    expect(S.mergeStadTierCfg({ targets: [5, 4, 3, 2, 1, 0] }).targets).toEqual(S.DEFAULT_STAD_TIER_CFG.targets); expect(S.mergeStadTierCfg({ gold: [1, 2, 3] }).gold).toEqual(S.DEFAULT_STAD_TIER_CFG.gold);
    const s = fresh(); up(s, 2); T.applyTierCfg({ gold: [9, 9, 9, 9, 9] }); expect(T.tierView(s).cost).toBe(P.dCost(9)); expect(T.ensureStt(s).total).toBe(2); T.applyTierCfg(null);
  });
  it('HTTP: /api/stadium/config herkese açık; admin ayarı RBAC arkasında; FCM şablonu stadiumLevel mevcut', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: await r.json().catch(() => null) }; };
    const c = await j('GET', '/api/stadium/config'); expect(c.d.cfg.targets[5]).toBe(75000); expect(c.d.tiers.length).toBe(6);
    expect((await j('PUT', '/admin/stadium-cfg', { maxCap: 300000 })).s).toBeGreaterThanOrEqual(401); const H = { 'x-admin-token': 'adm' };
    const ok = await j('PUT', '/admin/stadium-cfg', { maxCap: 300000, gold: [6, 11, 16, 26, 41] }, H); expect(ok.s).toBeLessThan(300); expect((await j('GET', '/api/stadium/config')).d.cfg).toMatchObject({ maxCap: 300000, gold: [6, 11, 16, 26, 41] }); server.close();
  });
  it('seviyeye özel gelir/bakım: seviye yükseldikçe maç başına net etki artar; memnuniyet geliri etkiler; ayar doğrulanır', () => {
    const c = S.DEFAULT_STAD_TIER_CFG; const a = S.tierMatchEconomy(1, 5000, 70, c), b = S.tierMatchEconomy(6, 75000, 70, c); expect(a.income).toBe(0); expect(b.income).toBeGreaterThan(b.upkeep); expect(S.tierMatchEconomy(5, 50000, 100, c).income).toBeGreaterThan(S.tierMatchEconomy(5, 50000, 0, c).income);
    expect(S.mergeStadTierCfg({ upkeep: [1, 2] }).upkeep).toEqual(c.upkeep); expect(S.mergeStadTierCfg({ upkeep: [0, 1, 2, 3, 4, 5], incomePerFan: [0, 1, 1, 2, 2, 3] })).toMatchObject({ upkeep: [0, 1, 2, 3, 4, 5], incomePerFan: [0, 1, 1, 2, 2, 3] });
  });
  it('kişisel stadyum geliştirmesi klan verisine ve TL bakiyesine dokunmaz (klan stadyumu bağımsız)', () => {
    const s = fresh(); (s as any).clan = { id: 7, tag: 'ABC', treasury: 123456 }; const money = s.money; const clan = JSON.stringify((s as any).clan); up(s, 4); expect(JSON.stringify((s as any).clan)).toBe(clan); expect(s.money).toBe(money);
  });
});
