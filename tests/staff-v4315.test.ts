import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { Roles } from '../server/src/roles';

describe('V4.3.15 yetki rozeti / görev bildirimi / ekip gizliliği', () => {
  it('üst profilde yetki rozeti tek (FxName rozetsiz, ayrı RoleTag tek); seviye rozeti logonun altında', () => {
    const c = readFileSync('web-app/src/ui/common.tsx', 'utf8'); const bar = c.slice(c.indexOf('export function ProfileBar'));
    expect(bar).toContain('badge={false}'); expect((bar.match(/<RoleTag/g) || []).length).toBe(1); expect(bar.indexOf('hc-lv')).toBeLessThan(bar.indexOf('<RoleTag')); expect(bar).not.toMatch(/<b>\{s\.club\.name\}<\/b><\/FxName><i className="hc-lv"/);
    const p = readFileSync('web-app/src/screens/profile.tsx', 'utf8'); expect(p).toContain('badge={false}');
    const rt = readFileSync('web-app/src/ui/RoleTag.tsx', 'utf8'); expect(rt).toContain("manager: '#FF7272'"); expect(rt).toContain("admin: '#C595FF'"); expect(rt).toContain("mod: '#60BFFF'"); expect(rt).toContain("support: '#5DDC92'");
  });
  it('görev bildirimi: yönlendirme yok, Tamam okundu işaretler', () => {
    const app = readFileSync('server/src/app.ts', 'utf8'); expect(app).toMatch(/tpl: 'roleChange', go: ''/); expect(app).toContain('Yeni görevin:');
    const al = readFileSync('web-app/src/ui/AlertHost.tsx', 'utf8'); expect(al).toContain('NL.markRead'); expect(al).toContain('cur.go &&'); expect(readFileSync('web-app/src/game/alerts.ts', 'utf8')).toContain('go: it.go || undefined');
    expect(readFileSync('server/src/push.ts', 'utf8')).toContain("m.go !== ''"); expect(readFileSync('server/src/push.ts', 'utf8')).toContain("['Yönetim görevin güncellendi', '{name}']");
  });
  it('yönetim ekibi listesi: yalnız kurucu veya izin verilen hesap; sunucuda zorunlu', async () => {
    const st = new MemoryStore(); const roles = new Roles(st, () => 1_700_000_000_000, [1]);
    const a = await (st as any).createUser?.call(st, 'x') ; void a;
    expect(await roles.canViewTeam(1)).toBe(true); expect(await roles.canViewTeam(7)).toBe(false);
    const r = readFileSync('server/src/rolesRoutes.ts', 'utf8'); expect(r).toContain("if (!(await roles.canViewTeam(uid(q)))) return r.status(403)"); expect(r).toContain("'/roles/team-access'");
    expect((await roles.setTeamView(7, 8, true, { reason: 'deneme', confirm: true }) as any).error).toBe('forbidden'); // kurucu olmayan izin veremez
    expect(readFileSync('web-app/src/screens/staffTeam.tsx', 'utf8')).toContain('yetkin yok');
  });
});
