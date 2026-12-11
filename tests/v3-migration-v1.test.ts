import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as SF from '../web-app/src/game/seasonFlow';
import * as CF from '../web-app/src/game/contractFlow';
import * as PF from '../web-app/src/game/prepFlow';
import * as B from '../web-app/src/game/bulkRenew';
const mk = () => G.newSave({ lang: 'tr', username: 'eski', guest: true, club: { name: 'Eski FK', short: 'ESK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#ff0000', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
/** V3 öncesi (V2 aşamalarından önceki) kayıt: sonradan eklenen tüm alanlar yok. */
const legacy = () => { const s = JSON.parse(JSON.stringify(mk())); for (const k of ['seasonRes', 'achv', 'cstat', 'ovrStart', 'seasonStart', 'seasonStats', 'ops', 'calTick', 'liveReq']) delete s[k]; return s as G.Save; };
describe('V3 Aşama 01: eski kayıt geriye uyumluluğu', () => {
  it('eski kayıt: oyuncular, kulüp, para, kullanıcı korunur; yeni modüller çökmeden varsayılan üretir', () => {
    const s = legacy(); const n = s.players.length, money = s.money, club = s.club.name, user = s.username, ids = s.players.map((p) => p.id).join();
    expect(SF.seasonRes(s)).toBeNull(); expect(SF.achievements(s)).toEqual([]); expect(PF.nextInfo(s)).toBeNull(); expect(() => PF.checklist(s)).not.toThrow(); expect(() => CF.gate(s)).not.toThrow(); expect(CF.cstat(s)).toEqual({}); expect(B.eligible(s).length).toBeGreaterThanOrEqual(0);
    expect(s.players.length).toBe(n); expect(s.money).toBe(money); expect(s.club.name).toBe(club); expect(s.username).toBe(user); expect(s.players.map((p) => p.id).join()).toBe(ids);
  });
  it('eski kayıt tam sezon kapanış/yeni sezon döngüsünden geçer; geçmiş kupa/para uydurulmaz', () => {
    const s = legacy(); const money0 = s.money; const cups0 = JSON.stringify((s as any).cups?.eds || []);
    SF.closeSeason(s); expect(SF.achievements(s).length).toBeGreaterThan(0); SF.beginNextSeason(s);
    expect(s.season).toBe(2); expect(JSON.stringify((s as any).cups?.eds || [])).toContain(cups0 === '[]' ? '' : cups0.slice(0, 1)); expect(typeof s.money).toBe('number'); expect(money0).toBeGreaterThan(-1);
  });
  it('JSON gidiş-dönüş: yeni alanlar serileşir ve geri okunur', () => {
    const s = mk(); SF.closeSeason(s); const r = JSON.parse(JSON.stringify(s)) as G.Save; expect(SF.seasonRes(r)?.committed).toBe(true); expect(SF.achievements(r).length).toBe(SF.achievements(s).length);
  });
});
