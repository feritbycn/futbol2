import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import * as FX from '../web-app/src/game/packFx';
import * as SFX from '../web-app/src/game/packSfx';
import * as P from '../web-app/src/game/packs';
import { ECO, applyEcoCfg } from '../web-app/src/game/ecoCfg';
import { mergeEco, ECO_DEFAULTS } from '../server/src/ecoCfg';
import { mkSave } from './simlib';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const DEF = JSON.parse(JSON.stringify(ECO.packFx));
beforeEach(() => { applyEcoCfg({ packFx: DEF }); });
describe('Aşama 1-3: kademe GERÇEK GEN\'e göre; plan ve zaman çizelgesi', () => {
  it('GEN aralıkları: <60=0, 60-69=1, 70-79=2, 80-84=3, 85-89=4, 90+=5; paket türüne bağlı değil', () => {
    const m: [number, number][] = [[50, 0], [59, 0], [60, 1], [69, 1], [70, 2], [79, 2], [80, 3], [84, 3], [85, 4], [89, 4], [90, 5], [99, 5]]; for (const [g, k] of m) expect(FX.tierOf(g)).toBe(k);
    expect(rd('web-app/src/game/packFx.ts')).not.toMatch(/packType|rarity/);
  });
  it('süreler spec ile uyumlu: 2 / 2-3 / 3-4 / 4-5 / 5-6 / 6-8 sn; efsanevide stadyum+havai fişek+konfeti+yazı; düşükte yok', () => {
    const secs = [50, 65, 75, 82, 87, 92].map((g) => FX.planFor(g).secs); expect(secs[0]).toBe(2); expect(secs[1]).toBeGreaterThanOrEqual(2); expect(secs[1]).toBeLessThanOrEqual(3); expect(secs[2]).toBeGreaterThanOrEqual(3); expect(secs[2]).toBeLessThanOrEqual(4); expect(secs[3]).toBeGreaterThanOrEqual(4); expect(secs[3]).toBeLessThanOrEqual(5); expect(secs[4]).toBeGreaterThanOrEqual(5); expect(secs[4]).toBeLessThanOrEqual(6); expect(secs[5]).toBeGreaterThanOrEqual(6); expect(secs[5]).toBeLessThanOrEqual(8);
    const lg = FX.planFor(95); expect(lg).toMatchObject({ stadium: true, fireworks: true, confetti: true, legendText: true, lightning: true, zoom: true }); const lo = FX.planFor(55); expect(lo).toMatchObject({ stadium: false, fireworks: false, confetti: false, legendText: false, lightning: false, zoom: false });
    expect(FX.planFor(82)).toMatchObject({ lightning: true, zoom: true, fireworks: false }); expect(FX.planFor(72).stadium).toBe(true);
  });
  it('azaltılmış mod (hareket azaltma / düşük kalite): kısa, havai fişek/şimşek/konfeti yok, 30 FPS, az parçacık; kapalıysa hiç efekt yok', () => {
    const r = FX.planFor(95, { reduceMotion: true }); expect(r.mode).toBe('reduced'); expect(r.secs).toBeLessThanOrEqual(2); expect(r).toMatchObject({ fireworks: false, confetti: false, lightning: false, zoom: false, stadium: false, fps: 30 }); expect(FX.particleCount(r)).toBeLessThanOrEqual(14); expect(FX.particleCount(FX.planFor(95))).toBeLessThanOrEqual(48);
    expect(FX.planFor(95, { lowQuality: true }).mode).toBe('reduced'); expect(FX.planFor(95, { soundOn: false }).sound).toBe(false); applyEcoCfg({ packFx: { enabled: false } }); expect(FX.planFor(95).mode).toBe('none');
  });
  it('zaman çizelgesi sıralı ve toplam süreyi aşmaz', () => { for (const g of [50, 65, 75, 82, 87, 95]) { const t = FX.timeline(FX.planFor(g)); const a = [t.rise, t.tear, t.cardUp, t.reveal, t.flip, t.end]; for (let i = 1; i < a.length; i++) expect(a[i]).toBeGreaterThan(a[i - 1]); expect(t.end).toBe(FX.planFor(g).secs * 1000); } });
});
describe('Aşama 5: yönetim ayarları doğrulaması (sunucu + istemci)', () => {
  it('sunucu: 6 kademe şart, alt sınırlar artan, süre 1-12 kenetlenir, çakışma reddedilir; eski kayıtta packFx yoksa varsayılan', () => {
    const t = ECO_DEFAULTS.packFx.tiers; expect(mergeEco(ECO_DEFAULTS, { packFx: { tiers: t.slice(0, 5) } })).toEqual({ ok: false, err: 'fx_tiers_count' });
    const bad = t.map((x, i) => ({ ...x, min: i === 3 ? 70 : x.min })); expect(mergeEco(ECO_DEFAULTS, { packFx: { tiers: bad } })).toEqual({ ok: false, err: 'fx_range_order' });
    const ok = mergeEco(ECO_DEFAULTS, { packFx: { sound: false, tiers: t.map((x, i) => ({ ...x, secs: i === 5 ? 99 : x.secs, light: 500 })) } }) as any; expect(ok.ok).toBe(true); expect(ok.cfg.packFx.sound).toBe(false); expect(ok.cfg.packFx.tiers[5].secs).toBe(12); expect(ok.cfg.packFx.tiers[0].light).toBe(100); expect(ok.cfg.packFx.tiers[0].min).toBe(0);
    expect(mergeEco(ECO_DEFAULTS, {})).toMatchObject({ ok: true, cfg: { packFx: { enabled: true } } });
  });
  it('istemci: geçersiz ayar yok sayılır, geçerli uygulanır; admin görünümü kayıtlı (önizleme sunucuya yazmaz)', () => {
    applyEcoCfg({ packFx: { tiers: [{ min: 0, secs: 1 }] } }); expect(ECO.packFx.tiers).toHaveLength(6); applyEcoCfg({ packFx: { tiers: DEF.tiers.map((x: any, i: number) => ({ ...x, min: i === 0 ? 0 : x.min + 1 })) } }); expect(FX.tierOf(60)).toBe(0); expect(FX.tierOf(61)).toBe(1);
    const a = rd('admin-panel/index.html'); expect(a).toContain('async packfx(el)'); expect(a).toContain('gerçek futbolcu/ödül oluşmaz'); expect(rd('admin-panel/console.html')).toContain("'c:packfx'"); const demo = a.slice(a.indexOf('const demo=(i)'), a.indexOf('el.querySelectorAll(\'[data-pv]\')')); expect(demo).not.toMatch(/api\(/);
  });
});
describe('Aşama 6: ses', () => {
  it('ses özgün sentez (dosya yok); ayar kapalı/0 → sessiz; AudioContext yoksa güvenle false', () => {
    expect(SFX.volumeOf({ sound: false })).toBe(0); expect(SFX.volumeOf({ sound: true, vol: { master: 0.5, fx: 0.5 } })).toBeCloseTo(0.25); expect(SFX.volumeOf(undefined)).toBe(0); expect(SFX.play('tear', 2, 0)).toBe(false); expect(SFX.play('legend', 5, 1)).toBe(false);
    const src = rd('web-app/src/game/packSfx.ts'); expect(src).not.toMatch(/\.(mp3|wav|ogg)/); expect(src).toContain('createOscillator');
    expect(SFX.scheduleFor(5, true).some((x) => x.kind === 'legend')).toBe(true); expect(SFX.scheduleFor(0, true).some((x) => x.kind === 'legend' || x.kind === 'crowd')).toBe(false);
  });
});
describe('Aşama 4/7: sonuç ekranı ve güvenlik', () => {
  it('sonuç alanları ve butonlar (V4.3.64: Futbolcu Detayları/Mağazaya Dön kaldırıldı); Tekrar Paket Aç yeni satın alma ONAYI ister, kendiliğinden satın almaz', () => {
    const s = rd('web-app/src/screens/packs.tsx'); for (const k of ['Genel güç', 'Potansiyel', 'Yaş', 'Mevki', 'Yıldız', 'Kart kalitesi', 'Piyasa değeri', 'Kadroya Git', 'Tekrar Paket Aç', 'Onayla, satın al ve aç']) expect(s).toContain(k);
    const i = s.indexOf("setAgain(res.rec.type)"); expect(i).toBeGreaterThan(0); expect(s.slice(i - 80, i + 40)).not.toContain('buyPack'); expect(s).toContain('disabled={!have}'); expect(s).toContain('!r.again');
  });
  it('sonuç animasyondan ÖNCE belirlenir: open() sonucu kalıcı; atlama/yeniden açma aynı oyuncuyu verir, ikinci açma yok, tek ücret', () => {
    const s = mkSave('M-TR-1'); s.money = 5e6; const b = P.buy(s, 'gold', 'store', P.packPrice('gold', 'money'), 'money'); expect(b.ok).toBe(true); const m1 = s.money; const id = b.pack!.id;
    const a = P.open(s, id); expect(a.ok).toBe(true); const n = s.players.length; const c = P.open(s, id); expect(c.again).toBe(true); expect(c.rec!.playerId).toBe(a.rec!.playerId); expect(s.players.length).toBe(n); expect(s.money).toBe(m1);
    const fxBefore = JSON.stringify(P.pOf(s).results); applyEcoCfg({ packFx: { enabled: false } }); const d = P.open(s, id); expect(JSON.stringify(P.pOf(s).results)).toBe(fxBefore); expect(d.rec!.ovr0).toBe(a.rec!.ovr0);
  });
  it('efekt modülleri olasılık/sonuç kodunu içe aktarmaz; animasyon yalnız prop ile gelen oyuncuyu gösterir; yanıp sönme yok', () => {
    for (const f of ['web-app/src/game/packFx.ts', 'web-app/src/screens/packOpen.tsx']) { const t = rd(f); expect(t).not.toMatch(/PACKS\b|rollOvr|generatePlayer|P\.open|probSum/); }
    const css = rd('web-app/src/styles.css'); const blk = css.slice(css.indexOf('sinematik paket açılışı')); expect(blk).not.toMatch(/steps\(|infinite[^;]*\b0\.\d{1,2}s\b/); expect(blk).toContain('prefers-reduced-motion');
    const c = rd('web-app/src/screens/packOpen.tsx'); expect(c).toContain('clearTimeout'); expect(c).toContain('SFX.stopAll()'); expect(c).toContain('done.current');
  });
});
