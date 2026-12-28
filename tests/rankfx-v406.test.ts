import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { RankFx } from '../server/src/rankFx';

const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
function mk(ttl = 20000) {
  let t = 1000; const audits: any[] = []; let wk = 50; let arch: any = null;
  const gr: any = { weekInfo: () => ({ key: String(wk), endsAt: t + 5000 }), lastWeek: async () => arch, podium: async () => { throw new Error('canlı sıra kullanılmamalı'); } };
  const fx = new RankFx(new MemoryStore() as any, gr, () => t, (e) => audits.push(e), ttl);
  return { fx, audits, tick: (n: number) => { t += n; }, setWeek: (w: number) => { wk = w; }, setArch: (a: any) => { arch = a; } };
}
const A = (week: number) => ({ week, closedAt: 777, users: [{ rank: 1, id: 7, score: 90 }, { rank: 2, id: 3, score: 80 }, { rank: 3, id: 9, score: 70 }, { rank: 4, id: 5, score: 60 }], clans: [{ rank: 1, id: 2, score: 9 }, { rank: 2, id: -1000005, score: 8 }, { rank: 3, id: 4, score: 0 }] });

describe('Geçen Haftanın Şampiyonları efekti (sunucu)', () => {
  it('efekt TAMAMLANAN haftanın arşivlenmiş ilk üçüne verilir; bireysel ve klan ayrı; 4. sıra ve 0 puan almaz; başlangıç/bitiş sunucudan', async () => {
    const m = mk(); m.setArch(A(49)); const v = await m.fx.view();
    expect(v.user).toEqual({ 7: 1, 3: 2, 9: 3 }); expect(v.clan).toEqual({ 2: 1, '-1000005': 2, '-5': 2 });
    expect(v).toMatchObject({ week: 49, startsAt: 777, endsAt: 6000 });
  });
  it('yeni haftanın canlı sırası efekt vermez (podium çağrılmaz); arşiv yoksa ya da eski haftaysa efekt yok', async () => {
    const m = mk(); expect((await m.fx.view()).user).toEqual({}); m.setArch(A(40)); m.tick(21000); expect((await m.fx.view()).user).toEqual({});
  });
  it('hafta dönünce eski efektler kalkar, yeni tamamlanan haftanın ilk üçü otomatik atanır; hafta içinde değişmez', async () => {
    const m = mk(); m.setArch(A(49)); expect((await m.fx.view()).user[7]).toBe(1);
    m.setArch({ ...A(49), users: [{ rank: 1, id: 99, score: 5 }] }); m.tick(5000); expect((await m.fx.view()).user[7]).toBe(1); /* ttl dolmadı: önbellek */
    m.setWeek(51); m.setArch({ ...A(50), users: [{ rank: 1, id: 99, score: 5 }] }); m.tick(21000); const v = await m.fx.view();
    expect(v.user).toEqual({ 99: 1 }); expect(v.user[7]).toBeUndefined();
  });
  it('kapalıyken boş haritalar; açık/kapalı + yoğunluk ayarı gerekçe ister, geçersiz değer reddedilir ve denetim kaydı düşer', async () => {
    const { fx, audits } = mk();
    expect((await fx.setCfg({ enabled: false }, 'a') as any).err).toBe('reason_required');
    expect((await fx.setCfg({ intensity: 'ultra', reason: 'deneme' }, 'a') as any).err).toBe('bad_intensity');
    expect((await fx.setCfg({ enabled: 'yes' as any, reason: 'deneme' }, 'a') as any).err).toBe('bad_enabled');
    expect((await fx.setCfg({ enabled: false, intensity: 'high', reason: 'kapatıldı' }, 'admin1')).ok).toBe(true);
    const v = await fx.view(); expect(v).toMatchObject({ enabled: false, intensity: 'high', user: {}, clan: {} });
    expect(audits).toHaveLength(1); expect(audits[0]).toMatchObject({ admin: 'admin1', path: 'rankfx.cfg', after: { enabled: false, intensity: 'high' } });
  });
  it('varsayılan: açık / normal; genel uç yalnız id ve tier döndürür, kullanıcı yazma yolu yok', async () => {
    const { fx } = mk(); expect(await fx.cfg()).toMatchObject({ enabled: true, intensity: 'normal' });
    const app = rd('server/src/app.ts'); expect(app).toMatch(/app\.get\('\/api\/rankfx'/); expect(app).not.toMatch(/app\.(put|post|patch|delete)\('\/api\/rankfx/);
    expect(app).toMatch(/app\.put\('\/admin\/rankfx', admin/); expect(rd('server/src/adminAuth.ts')).toMatch(/\\\/admin\\\/rankfx/);
  });
});

describe('Sıralama isim efektleri (istemci/statik)', () => {
  it('efekt tüm istenen ekranlarda kullanılır', () => {
    for (const f of ['ui/common.tsx', 'screens/globalRank.tsx', 'screens/profile.tsx', 'screens/friends.tsx', 'screens/clanCenter.tsx']) expect(rd(`web-app/src/${f}`), f).toContain('<FxName');
    expect(rd('web-app/src/screens/friends.tsx').match(/<FxName/g)!.length).toBeGreaterThanOrEqual(2);
    expect(rd('web-app/src/screens/clanCenter.tsx').match(/<FxName/g)!.length).toBeGreaterThanOrEqual(4);
  });
  it('podyum/büyük kart yok: sıralama satırları tek tip, çerçeve renkleri kaldırıldı; bireysel varsayılan', () => {
    const g = rd('web-app/src/screens/globalRank.tsx'); expect(g).not.toMatch(/podium|podyum|FRAME|borderLeft|frame/i); expect(g).toContain("pr?.scope === 'clan' ? 'clan' : 'user')"); expect(g).toContain('grk-row');
    expect(rd('web-app/src/styles.css')).toMatch(/\.grk-row\{[^}]*height:52px/);
  });
  it('efekt kaynağı sunucu haritası; kıdem/kategori yok; reduced-motion ve başlatma bağlı', () => {
    const c = rd('web-app/src/game/rankFx.ts'); expect(c).toContain('/api/rankfx'); expect(rd('web-app/src/App.tsx')).toContain('startRankFx()');
    const css = rd('web-app/src/styles.css'); expect(css).toMatch(/prefers-reduced-motion[\s\S]*\.fx/); expect(css).toMatch(/\.fx-1/); expect(css).toMatch(/\.fx-2/); expect(css).toMatch(/\.fx-3/);
    const f = rd('web-app/src/ui/FxName.tsx'); expect(f).toContain('IntersectionObserver'); expect(f).not.toMatch(/localStorage|purchase|buy/i);
  });
  it('yönetim paneli: klasik görünüm + konsol kaydı', () => {
    expect(rd('admin-panel/index.html')).toMatch(/async rankfx\(el\)/); expect(rd('admin-panel/console.html')).toMatch(/c:rankfx/);
  });
});
