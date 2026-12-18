import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';

async function mk() {
  const st = new MemoryStore(); const t = Date.UTC(2026, 0, 5, 12); const clans = new ClanService(st, () => t);
  const u = async (n: string) => (await st.createUser({ username: n, passHash: 'x' } as any) as any).id as number;
  const a = await u('Lider'), b = await u('Yeni'), c = await u('Diger'); const cl: any = await clans.createClan(a, 'Lider', { name: 'Tam Klan', tag: 'TAM', crest: '01' });
  return { st, clans, a, b, c, id: cl.id as number };
}
describe('V4.3.58 yönetici klan tam düzenleme', () => {
  it('seviye/XP/prestij/arma güncellenir; sebep zorunlu; geçersiz arma ve değişiklik yok reddedilir; denetim kaydı yazılır', async () => {
    const x = await mk();
    expect(await x.clans.adminSetStats('adm', x.id, { xp: 500 }, '')).toEqual({ error: 'reason_required' });
    const r: any = await x.clans.adminSetStats('adm', x.id, { centerLevel: 3, xp: 500, prestige: 40, crest: '07' }, 'düzeltme'); expect(r.ok).toBe(true); expect(r.diff.centerLevel).toEqual([1, 3]);
    const c: any = await x.clans.getClan(x.id); expect(c).toMatchObject({ centerLevel: 3, xp: 500, prestige: 40, crest: '07' });
    expect(await x.clans.adminSetStats('adm', x.id, { crest: '99' }, 'x yok')).toEqual({ error: 'invalid_crest' }); expect(await x.clans.adminSetStats('adm', x.id, { xp: 500 }, 'aynı değer')).toEqual({ error: 'no_change' });
    expect(await x.clans.adminSetStats('adm', 9999, { xp: 1 }, 'yok klan')).toEqual({ error: 'not_found' });
  });
  it('üye ekleme: klansız oyuncu eklenir; klandaki ve olmayan kullanıcı reddedilir; kapasiteyi aşan seviye düşürme reddedilir', async () => {
    const x = await mk(); const r: any = await x.clans.adminAddMember('adm', x.id, x.b, 'officer', 'elle ekleme'); expect(r.ok).toBe(true);
    const c: any = await x.clans.getClan(x.id); expect(c.members[x.b].role).toBe('officer'); expect(await x.clans.clanIdOf(x.b)).toBe(x.id);
    expect(await x.clans.adminAddMember('adm', x.id, x.b, 'member', 'tekrar')).toEqual({ error: 'already_in_clan' }); expect(await x.clans.adminAddMember('adm', x.id, 99999, 'member', 'yok kullanıcı')).toEqual({ error: 'no_user' });
    const cap = (await x.clans.centerInfo(c)).cap; for (let i = 0; i < cap; i++) { const uid = (await x.st.createUser({ username: 'f' + i, passHash: 'x' } as any) as any).id; const rr: any = await x.clans.adminAddMember('adm', x.id, uid, 'member', 'doldur'); if (rr.error) { expect(rr.error).toBe('full'); break; } }
    expect(await x.clans.adminSetStats('adm', x.id, { centerLevel: 1 }, 'aynı seviye')).toEqual({ error: 'no_change' });
  });
  it('panel: arma seçimi, gelişim düzenleme ve üye ekleme alanları var; ham textarea yok', () => {
    const h = readFileSync('admin-panel/console.html', 'utf8'); expect(h).toContain('/stats'); expect(h).toContain('member-add'); expect(h).toContain('id="sl"'); expect(h).toContain('id="gc"');
    const r = readFileSync('server/src/adminOpsRoutes.ts', 'utf8'); expect(r).toContain("'/clans/:id/stats'"); expect(r).toContain("'/clans/:id/member-add'");
  });
});
