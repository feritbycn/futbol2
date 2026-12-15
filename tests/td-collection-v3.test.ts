import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { TD_CHARS } from '../web-app/src/game/coachCatalog';
import * as K from '../web-app/src/game/coach';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

describe('50 teknik direktör kartı', () => {
  it('50 benzersiz karakter: 30 erkek (20 standart + 10 premium 5★), 20 kadın; her görsel dosyası var; orijinal PNG saklı', () => {
    expect(TD_CHARS.length).toBe(50); expect(new Set(TD_CHARS.map((c) => c.id)).size).toBe(50); expect(new Set(TD_CHARS.map((c) => c.img)).size).toBe(50); expect(new Set(TD_CHARS.map((c) => c.name)).size).toBe(50);
    expect(TD_CHARS.filter((c) => c.g === 'M').length).toBe(30); expect(TD_CHARS.filter((c) => c.g === 'F').length).toBe(20);
    const prem = TD_CHARS.filter((c) => c.grp === 'premium'); expect(prem.length).toBe(10); expect(prem.every((c) => c.stars === 5 && c.g === 'M')).toBe(true);
    const std = TD_CHARS.filter((c) => c.g === 'M' && c.grp === 'standart'); for (const n of [1, 2, 3, 4]) expect(std.filter((c) => c.stars === n).length).toBe(5);
    const f = TD_CHARS.filter((c) => c.g === 'F'); expect(f.some((c) => c.stars === 5)).toBe(true); expect(Math.min(...f.map((c) => c.stars))).toBe(1);
    for (const c of TD_CHARS) { expect(existsSync(`web-app/public/assets/td/${c.id.toLowerCase()}.webp`)).toBe(true); }
    expect(existsSync('assets-src/teknik-direktor/Erkek/Premium/erkek_td_30.png')).toBe(true); expect(existsSync('assets-src/teknik-direktor/Kadin/kadin_td_20.png')).toBe(true);
  });
  it('paket oranları: her pakette toplam %100; erkek 5★ premium yalnız Premium pakette; oranlar önceden hesaplanır', () => {
    for (const g of ['M', 'F'] as const) for (const t of ['bronze', 'silver', 'gold', 'premium'] as const) { const o = K.oddsFor(t, g); expect(Math.round(o.reduce((a, x) => a + x.pct, 0) * 10) / 10).toBe(100); }
    expect(K.oddsFor('gold', 'M').some((o) => o.stars === 5)).toBe(false); expect(K.oddsFor('premium', 'M').some((o) => o.stars === 5)).toBe(true); expect(K.oddsFor('gold', 'F').some((o) => o.stars === 5)).toBe(true);
    const s = mkSave('M-TR-4') as any; s.diamonds = 1e6; const seen = new Set<string>(); for (const t of ['bronze', 'silver', 'gold'] as const) for (let i = 0; i < 40; i++) { const pk = K.buyPack(s, t).pack!; const c = K.openPack(s, pk.id).coach!; seen.add(c.cid!); expect(K.charOf(c.cid)!.grp).not.toBe('premium'); }
    expect(seen.size).toBeGreaterThan(5);
  });
  it('premium pakette premium karakterler çıkabilir; yıldız veri kaydından (cid), seviye yıldızdan bağımsız; açılış idempotent', () => {
    const s = mkSave('M-TR-4') as any; s.diamonds = 1e6; let prem = 0; for (let i = 0; i < 60; i++) { const pk = K.buyPack(s, 'premium').pack!; const c = K.openPack(s, pk.id).coach!; expect(K.openPack(s, pk.id).err).toBe('already_opened'); expect(c.stars).toBe(K.charOf(c.cid)!.stars); if (K.charOf(c.cid)!.grp === 'premium') prem++; }
    expect(prem).toBeGreaterThan(0); const lv = new Set(K.coachSt(s).owned.map((c) => c.level)); expect(lv.size).toBeGreaterThan(1);
  });
  it('kadın ve erkek aynı yıldızda aynı GEN aralığı/ücret kuralı; takım cinsiyetine uygun havuz', () => {
    const m = K.makeCatalogCoach('x', TD_CHARS.find((c) => c.g === 'M' && c.stars === 3)!, 't'), f = K.makeCatalogCoach('x', TD_CHARS.find((c) => c.g === 'F' && c.stars === 3)!, 't'); const [lo, hi] = K.GEN_RANGE[3]; for (const c of [m, f]) { expect(c.gen).toBeGreaterThanOrEqual(lo); expect(c.gen).toBeLessThanOrEqual(hi); expect(c.salary).toBe(K.coachSalary(c.gen, 3)); }
    const sf = mkSave('F-TR-4', 'F') as any; expect(K.market(sf).every((c) => K.charOf(c.cid)!.g === 'F')).toBe(true); const sm = mkSave('M-TR-4') as any; expect(K.market(sm).every((c) => K.charOf(c.cid)!.g === 'M' && c.stars < 5)).toBe(true);
  });
  it('pazar/arama: işe alma gerçek finans kaydı, aynı karakter ikinci kez alınamaz, kayıt yeniden yüklemede korunur', () => {
    const s = mkSave('M-TR-4') as any; s.money = 1e9; const c = K.market(s).find((x) => x.stars === 2)!; const m0 = s.money; expect(K.hireCandidate(s, c.id).ok).toBe(true); expect(s.money).toBe(m0 - c.fee); expect(K.coachSt(s).cur!.cid).toBe(c.cid);
    expect(K.market(s).some((x) => x.cid === c.cid)).toBe(false); const re = JSON.parse(JSON.stringify(s)); expect(K.coachSt(re).cur!.cid).toBe(c.cid); expect(K.coachSt(re).cur!.stars).toBe(2);
  });
  it('eski (kartsız) TD kaydı bozulmaz: yalnız görsel eşleme deterministik, istatistikler aynı', () => {
    const s = mkSave('M-TR-4') as any; const old = K.makeCoach('legacy', 'M', 60, 70, 'x'); const before = JSON.stringify(old); const a = K.portraitChar(old, 'M'), b = K.portraitChar(old, 'M'); expect(a.id).toBe(b.id); expect(a.grp).not.toBe('premium'); expect(JSON.stringify(old)).toBe(before); void s;
  });
  it('şampiyonluk ödülü ücretsiz karakter verir, sezon başına bir kez; 5★ erkek premium dışına verilmez', () => {
    const s = mkSave('M-TR-4') as any; const c = K.grantCupReward(s); expect(c).not.toBeNull(); expect(c!.stars).toBeGreaterThanOrEqual(3); expect(K.grantCupReward(s)).toBeNull();
    for (let i = 0; i < 6; i++) { s.season++; K.grantCupReward(s); } expect(K.coachSt(s).owned.length).toBeGreaterThan(3); expect(K.coachSt(s).owned.every((x) => (K.charOf(x.cid)!.g === 'M'))).toBe(true);
  });
  it('maç sonrası gelişim yıldızı değiştirmez (yıldız ≠ seviye)', () => {
    const s = mkSave('M-TR-4') as any; const ch = TD_CHARS.find((c) => c.g === 'M' && c.stars === 1)!; const c = K.makeCatalogCoach('lv', ch, 't'); K.coachSt(s).owned.push(c); expect(K.assign(s, c.id, true).ok).toBe(true);
    for (let i = 0; i < 200; i++) K.afterMatch(s, { id: `fx${i}`, round: i }, 3, 0); expect(K.coachSt(s).cur!.stars).toBe(1); expect(K.coachSt(s).cur!.level).toBeGreaterThan(1); void G;
  });
});
