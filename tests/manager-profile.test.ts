import { describe, it, expect } from 'vitest';
import { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { needsTeam, FREE_SCREENS, managerTitle, badgesOf, teamCount, hasTeam } from '../web-app/src/game/manager';
import { newSave, world } from '../web-app/src/game/state';
import { shortOf } from '@fi/shared';

const mk = (pending: boolean) => { const lg = world().leagues.find((l: any) => l.gender === 'M')!; const sv: any = newSave({ lang: 'tr', username: 'Menajer1', guest: false, email: '', club: { name: 'X FK', short: shortOf('X FK'), country: 'TR', leagueId: lg.id, gender: 'M', colors: ['#111', '#fff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } }); if (pending) sv.pendingClub = true; return sv; };
describe('8/64 menajer profili', () => {
  it('takımsız hesap: profil/haber/klan/sıralama/ayarlar açık; takım gerektiren menüler korumalı; takım kurulunca hepsi açık', () => {
    const s = mk(true); for (const f of ['home', 'profile', 'news', 'clan', 'ranking', 'settings', 'team']) expect(needsTeam(s, f)).toBe(false);
    for (const f of ['tactics', 'league', 'transfer', 'training', 'prematch', 'live', 'stadium', 'jobs', 'calendar', 'matches']) expect(needsTeam(s, f)).toBe(true);
    const t = mk(false); for (const f of [...FREE_SCREENS, 'tactics', 'live', 'transfer']) expect(needsTeam(t, f)).toBe(false);
    expect(teamCount(s)).toBe(0); expect(hasTeam(s)).toBe(false); expect(teamCount(t)).toBe(1);
  });
  it('unvan seviyeyle yükselir; rozetler yalnız alınmış başarımlardır', () => {
    expect(managerTitle(1, 'tr')).toBe('Çaylak Menajer'); expect(managerTitle(12, 'en')).toBe('Experienced Manager'); expect(managerTitle(99, 'tr')).toBe('İmparator');
    const s = mk(true); expect(badgesOf(s)).toEqual([]); s.claimed.push('AfirstWin', 'Xother'); expect(badgesOf(s)).toEqual(['firstWin']);
  });
  it('hesap: kayıt → çıkış-hepsi eski jetonu iptal eder → yeniden giriş aynı kimlik; kurtarma kodu şifreyi sıfırlar; yanlış şifre silmez, doğru şifre siler', async () => {
    const st = new MemoryStore(); const app = createApp(st, { jwtSecret: 's', adminToken: 'a' }); await new Promise<void>((r) => app.server.listen(0, r)); const b = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, body?: any, tok?: string) => fetch(b + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const reg = await (await j('POST', '/api/register', { username: 'Profil1', password: 'secret1' })).json(); expect(reg.recoveryCode).toBeTruthy(); const id = reg.user.id;
    expect((await j('POST', '/api/register', { username: 'profil1', password: 'secret1' })).status).toBeGreaterThanOrEqual(400); // benzersiz ad (büyük/küçük harf duyarsız)
    expect((await j('POST', '/api/logout-all', {}, reg.token)).status).toBe(200); expect((await j('GET', '/api/me', undefined, reg.token)).status).toBe(401);
    const lg = await (await j('POST', '/api/login', { username: 'Profil1', password: 'secret1' })).json(); expect(lg.user.id).toBe(id);
    const rc = await j('POST', '/api/recover', { username: 'Profil1', recoveryCode: reg.recoveryCode, newPassword: 'newpass1' }); expect(rc.status).toBe(200);
    const lg2 = await (await j('POST', '/api/login', { username: 'Profil1', password: 'newpass1' })).json(); expect(lg2.user.id).toBe(id);
    expect((await j('DELETE', '/api/account', { password: 'yanlis' }, lg2.token)).status).toBe(401); expect((await j('GET', '/api/me', undefined, lg2.token)).status).toBe(200);
    expect((await j('DELETE', '/api/account', { password: 'newpass1' }, lg2.token)).status).toBe(200); expect((await j('POST', '/api/login', { username: 'Profil1', password: 'newpass1' })).status).toBeGreaterThanOrEqual(400); app.stop(); app.server.close();
  });
});
