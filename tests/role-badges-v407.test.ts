import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, statSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ex = (p: string) => existsSync(new URL(`../${p}`, import.meta.url));
describe('Aşama 19: yetkili rozetleri (sağlanan PNG varlıkları)', () => {
  it('5 yetkili rozeti büyük+küçük boyutta var; OYUNCU rozeti uygulamada kullanılmaz; dosyalar hafif', () => {
    for (const r of ['founder', 'manager', 'admin', 'mod', 'support']) for (const s of ['', '-s']) { const p = `web-app/public/assets/roles/${r}${s}.webp`; expect(ex(p)).toBe(true); expect(statSync(new URL(`../${p}`, import.meta.url)).size).toBeLessThan(40_000); }
    expect(ex('web-app/public/assets/roles/player.webp')).toBe(false); expect(rd('web-app/src/ui/RoleTag.tsx')).not.toMatch(/player/);
  });
  it('rozet yalnız sunucu etiketinden; normal oyuncuda null (boş alan yok); metin alternatifi; ortak FxName bileşeniyle her ekranda', () => {
    const r = rd('web-app/src/ui/RoleTag.tsx'); expect(r).toContain('if (!x) return null'); expect(r).toMatch(/aria-label=\{x\.role === 'mod' \? .*'Moderatör'.* : x\.label\}/); expect(r).toContain('useStaff'); expect(r).not.toMatch(/username|club\.name/);
    const f = rd('web-app/src/ui/FxName.tsx'); expect(f).toContain('<RoleTag uid={id} />'); expect(f).toContain("kind === 'user'"); for (const s of ['web-app/src/ui/common.tsx', 'web-app/src/screens/globalRank.tsx', 'web-app/src/screens/clanCenter.tsx', 'web-app/src/screens/friends.tsx']) expect(rd(s)).toContain('FxName'); expect(rd('web-app/src/screens/profile.tsx')).toContain('size="lg"');
    expect(rd('web-app/src/styles.css')).toContain('.rbadge-sm');
  });
  it('rozet etiketi sunucuda doğrulanır: rol askıya/süre dolunca etiket yok (roles.tagOf roleOf kullanır)', () => { const s = rd('server/src/roles.ts'); expect(s).toContain('async tagOf'); expect(s).toMatch(/tagOf[^\n]*roleOf/); expect(s).toContain('r.until <= this.now()'); });
});

import { MemoryStore as MS2 } from '../server/src/store';
import { Roles } from '../server/src/roles';
describe('Aşama 19: rozet yönetimi', () => {
  it('rozet ayarı gerekçe ister, sınırları doğrular, rol bazlı gizleme ve audit', async () => {
    const aud: any[] = []; const r = new Roles(new MS2() as any, () => 5, [], async (e) => { aud.push(e); });
    expect((await r.badgeCfg())).toMatchObject({ sizeSm: 22, sizeLg: 64, glow: 'normal', hidden: [] });
    expect(((await r.setBadgeCfg({ sizeSm: 20 }, 'c')) as any).error).toBe('reason_required'); expect(((await r.setBadgeCfg({ sizeSm: 99, reason: 'deneme' }, 'c')) as any).error).toBe('bad_size_sm');
    expect(((await r.setBadgeCfg({ glow: 'neon' as any, reason: 'deneme' }, 'c')) as any).error).toBe('bad_glow'); expect(((await r.setBadgeCfg({ hidden: ['founder'], reason: 'deneme' }, 'c')) as any).error).toBe('bad_hidden');
    const ok: any = await r.setBadgeCfg({ sizeSm: 26, sizeLg: 80, glow: 'high', hidden: ['mod'], reason: 'görünürlük' }, 'c'); expect(ok.ok).toBe(true); expect(await r.badgeCfg()).toMatchObject({ sizeSm: 26, glow: 'high', hidden: ['mod'] }); expect(aud.length).toBe(1);
    const src = readFileSync(new URL('../web-app/src/ui/RoleTag.tsx', import.meta.url), 'utf8'); expect(src).toContain('bc.hidden.includes'); expect(src).toContain('boxShadow');
  });
});
