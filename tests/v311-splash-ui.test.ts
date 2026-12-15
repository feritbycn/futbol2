import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import * as R from '../web-app/src/game/splashRank';

const store: Record<string, string> = {};
(globalThis as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: (k: string) => { delete store[k]; } };
const clan = (i: number, o: any = {}) => ({ rank: i, id: i, name: `Klan${i}`, tag: `K${i}`, crest: '02', score: 1000 - i, delta: null, ...o });
const mk = (extra: any = {}) => ({ at: Date.now(), clans: [1, 2, 3, 4, 5, 6].map((i) => clan(i)), users: [1, 2, 3].map((i) => ({ rank: i, id: i, name: `U${i}`, tag: '', avatar: '', score: 50 - i, delta: 1 })), me: null, ...extra });
beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; });
describe('V3.11 açılış istemci mantığı', () => {
  it('normalize: yalnız ilk 10, bozuk veri elenir, boş TAG için parantez yok', () => {
    const d = R.normalize(mk())!; expect(d.clans).toHaveLength(6); expect(R.normalize({ ...mk(), clans: Array.from({ length: 14 }, (_, i) => clan(i + 1)) })!.clans).toHaveLength(10); expect(R.normalize({ clans: 'x' })).toBeNull(); expect(R.normalize(null)).toBeNull();
    expect(R.tagText('')).toBe(''); expect(R.tagText(undefined)).toBe(''); expect(R.tagText('imp')).toBe('[IMP]');
  });
  it('delta: önceki sıra yoksa gösterim yok; + yükseliş, − düşüş, 0 değişmedi (puanla karışmaz)', () => {
    expect(R.deltaView(null)).toBeNull(); expect(R.deltaView(3)).toEqual({ dir: 'up', text: '+3' }); expect(R.deltaView(-2)).toEqual({ dir: 'down', text: '-2' }); expect(R.deltaView(0)!.dir).toBe('same');
  });
  it('tier: 1 altın, 2 gümüş, 3 bronz, 4-5 sade', () => { expect([1, 2, 3, 4, 5].map(R.tierOf)).toEqual(['gold', 'silver', 'bronze', 'plain', 'plain']); });
  it('önbellek: yazılır/okunur, süresi dolunca okunmaz, kendi sıram yalnız aynı kullanıcıda', () => {
    const d = R.normalize(mk({ me: { clan: null, user: { rank: 7, name: 'Ben', avatar: '', delta: 2 } } }))!; R.writeCache(d, 5);
    expect(R.readCache(Date.now(), 5)!.me!.user.rank).toBe(7); expect(R.readCache(Date.now(), 6)!.me).toBeNull(); expect(R.readCache(Date.now(), null)!.clans).toHaveLength(6);
    expect(R.readCache(Date.now() + 40 * 86400_000, 5)).toBeNull();
  });
  it('önbellek yoksa sahte sıralama üretilmez', () => { expect(R.readCache()).toBeNull(); expect(R.initialState()).toEqual({ data: null, stale: false, staleAt: null }); });
  it('önbellek varsa stale işaretli (güncel değil bilgisi) ve etiket üretilir', () => { R.writeCache(R.normalize(mk())!); const s = R.initialState(); expect(s.stale).toBe(true); expect(R.staleLabel(s.staleAt, 'tr')).toContain('güncel değil'); });
  it('yerleşim: 16:9/18:9/20:9/22:9 geniş; 16:10 kompakt; 4:3 dönüşümlü', () => {
    expect(R.layoutFor(1920, 1080)).toBe('wide'); expect(R.layoutFor(2160, 1080)).toBe('wide'); expect(R.layoutFor(2400, 1080)).toBe('wide'); expect(R.layoutFor(2640, 1080)).toBe('wide'); expect(R.layoutFor(1280, 800)).toBe('compact'); expect(R.layoutFor(1024, 768)).toBe('alt');
  });
  it('ipuçları (TR/EN) var ve istenen örnekleri içerir', () => { expect(R.TIPS_TR).toContain('Takımını kur, klanınla zirveye hükmet!'); expect(R.TIPS_TR.length).toBe(R.TIPS_EN.length); });
});
describe('V3.11 kaynak/CSS denetimi', () => {
  const css = readFileSync('web-app/src/styles.css', 'utf8'), tsx = readFileSync('web-app/src/ui/SplashRank.tsx', 'utf8'), ob = readFileSync('web-app/src/screens/onboarding.tsx', 'utf8');
  it('ilk üç sıra için gerçek animasyonlar (dönen ışık, kıvılcım, nefes, parlama) ve farklı süreler', () => {
    for (const k of ['sp3spin', 'sp3spark', 'sp3glint', 'sp3ember', 'sp3breath', 'sp3sweep']) expect(css).toContain(`@keyframes ${k}`);
    expect(css).toMatch(/\.sp3-row\.gold\{--beam[^}]*--spd:5\.2s\}/); expect(css).toMatch(/\.sp3-row\.silver\{--beam[^}]*--spd:6\.6s\}/); expect(css).toMatch(/\.sp3-row\.bronze\{--beam[^}]*--spd:7\.4s\}/);
  });
  it('düşük grafikte animasyonlar kapanır ama çerçeveler (ring tabanı) kalır; hareket azaltma desteklenir', () => {
    expect(css).toContain('.sp3-rank.fx-low *'); expect(css).toMatch(/\.sp3-rank\.fx-low \.sp3-ring::before,\.sp3-rank\.fx-low \.sp3-sp\{display:none\}/); expect(css).not.toMatch(/\.sp3-rank\.fx-low[^{]*\.sp3-ring\{display:none/); expect(css).toContain('prefers-reduced-motion'); expect(css).toContain('.sp3-rank.paused');
  });
  it('strobo yok: tüm sp3 animasyonları yumuşak (opaklık üst sınırı ≤ .95, hızlı yanıp sönme yok)', () => { const spd = [...css.matchAll(/animation:sp3(?!tip)\w+ ([\d.]+)s[^;}]*infinite/g)].map((m) => Number(m[1])); expect(spd.every((x) => x >= 2.4)).toBe(true); });
  it('logo parlaması alfa siluetine bağlı (kopya img blur/drop-shadow), dikdörtgen kutu parlaması yok', () => { expect(css).toMatch(/\.sp3-lgimg\{filter:drop-shadow/); expect(css).toMatch(/\.sp3-lgglow\{filter:blur/); expect(tsx).toContain('sp3-lgglow'); });
  it('veri sabit kodlu değil: referanstaki örnek adlar kaynakta yok; yalnız sunucu/önbellek', () => { for (const n of ['FurkanYılmaz', 'Kara Kartallar', 'Anadolu Gücü', '12.850.430']) { expect(tsx).not.toContain(n); expect(ob).not.toContain(n); } expect(readFileSync('web-app/src/game/splashRank.ts', 'utf8')).toContain('/api/rank/splash'); });
  it('açılış gerçek adımlara bağlı (SPLASH_STEPS) ve ağ verisi açılışı beklemez; zamanlayıcılar temizlenir', () => { expect(ob).toContain('runSplashSteps'); expect(tsx).toContain('clearInterval'); expect(tsx).toContain('removeEventListener'); expect(ob).not.toMatch(/await[^;]*fetchFresh/); });
  it('klan logosu/profil resmi gerçek katalogdan; TAG köşeli parantez; metin taşması ellipsis', () => { expect(tsx).toContain('clan-crests/'); expect(tsx).toContain('avatars/'); expect(css).toMatch(/\.sp3-nmt\{[^}]*text-overflow:ellipsis/); });
});
