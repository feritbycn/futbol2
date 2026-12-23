import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
const r = (p: string) => readFileSync(p, 'utf8');
describe('V4.3.11 üst bölüm XP, uyarı kapısı, moderatör logosu', () => {
  it('Ana sayfadaki eski menajer kartı kaldırıldı; XP çubuğu üst bölümde (gerçek xp/gereken)', () => {
    expect(r('web-app/src/screens/main.tsx')).not.toContain('className="card mgr"');
    const c = r('web-app/src/ui/common.tsx');
    expect(c).toContain('<HdrXp xp={s.xp} level={s.managerLevel}'); expect(c).toContain('xpForNextLevel(level)'); expect(c).toContain('<RoleTag uid={getSess()?.id} />');
    expect(c.indexOf('hc-l1')).toBeLessThan(c.indexOf('<RoleTag uid={getSess()?.id}')); expect(c.indexOf('<RoleTag uid={getSess()?.id}')).toBeLessThan(c.indexOf('<HdrXp'));
    expect(r('web-app/src/styles.css')).toMatch(/\.hc-xp i\{[^}]*transition:width/);
  });
  it('uyarı ve efekt pencereleri açılış ekranı bitmeden gösterilmez', () => {
    const a = r('web-app/src/App.tsx'); expect(a).toMatch(/\{booted && <><RewardPopup \/>[^]*<AlertHost \/>/); expect(a).toContain('useStartupGate(screen'); expect(r('web-app/src/ui/Presenter.tsx')).toContain("screen === 'splash'"); expect(a).toMatch(/\{booted && <><FxOverlay/);
  });
  it('kullanıcı adı arayüzde gösterilmez (hesap/kimlik verisi silinmez)', () => {
    for (const f of ['managerHome', 'saveSafety', 'account']) expect(r(`web-app/src/screens/${f}.tsx`)).not.toMatch(/<b>\{(s|sess)\.username\}<\/b>|: \{sess\.username\}/);
    expect(r('web-app/src/screens/onboarding.tsx')).toContain('username');
  });
  it('sistem moderatörü: yeni şeffaf logo, kalın mavi ad; yalnız m.sys için', () => {
    const c = r('web-app/src/screens/chat.tsx'); expect(c).toContain('sysmod-shield-96.webp'); expect(c).toContain("m.sys ? ' ch-sysnm'");
    expect(c).toMatch(/m\.sys \|\| m\.uid === 0 \? <img className="ch-sysav"/);
    expect(existsSync('web-app/public/assets/icons/sysmod-shield-256.webp')).toBe(true);
    const buf = readFileSync('web-app/public/assets/icons/sysmod-shield-256.webp'); expect(buf.slice(8, 12).toString()).toBe('WEBP'); expect(buf.includes(Buffer.from('ALPH')) || buf.includes(Buffer.from('VP8L'))).toBe(true);
    expect(r('web-app/src/styles.css')).toMatch(/\.ch-nm\.ch-sysnm\{color:#60BFFF;font-weight:900/);
  });
});
