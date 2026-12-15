import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { RankFx } from '../server/src/rankFx';

const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
function mk(ttl = 20000) {
  const calls: any[] = []; let t = 1000; const audits: any[] = [];
  let users = [{ id: 7, rank: 1 }, { id: 3, rank: 2 }, { id: 9, rank: 3 }]; let clans = [{ id: 2, rank: 1 }];
  const gr: any = { lastWeek: async () => { calls.push({ cat: 'sport', period: 'wk', page: 1 }); return { week: 1, closedAt: 1000, users, clans }; } };
  const fx = new RankFx(new MemoryStore() as any, gr, () => t, (e) => audits.push(e), ttl);
  return { fx, calls, audits, tick: (n: number) => { t += n; }, setUsers: (u: any[]) => { users = u; }, setClans: (c: any[]) => { clans = c; } };
}

describe('Sıralama isim efektleri (sunucu)', () => {
  it('son tamamlanan haftanın (sport/wk) ilk üçü → tier; bireysel ve klan ayrı', async () => {
    const { fx, calls } = mk(); const v = await fx.view();
    expect(v.user).toEqual({ 7: 1, 3: 2, 9: 3 }); expect(v.clan).toEqual({ 2: 1 });
    expect(calls.every((c) => c.cat === 'sport' && c.period === 'wk')).toBe(true);
  });
  it('4. ve sonrası efekt almaz; sıralama değişince ttl sonrası güncellenir, ilk 3’ten düşen efekti kaybeder', async () => {
    const m = mk(); await m.fx.view();
    m.setUsers([{ id: 3, rank: 1 }, { id: 7, rank: 2 }, { id: 5, rank: 3 }, { id: 9, rank: 4 }]);
    expect((await m.fx.view()).user[3]).toBe(2); m.tick(21000); const v = await m.fx.view();
    expect(v.user).toEqual({ 3: 1, 7: 2, 5: 3 }); expect(v.user[9]).toBeUndefined();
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
    const g = rd('web-app/src/screens/globalRank.tsx'); expect(g).not.toMatch(/podium|podyum|FRAME|borderLeft|frame/i); expect(g).toContain("useState<'clan' | 'user'>('user')"); expect(g).toContain('grk-row');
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
