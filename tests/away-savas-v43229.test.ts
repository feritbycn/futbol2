import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as G from '../web-app/src/game/state';
import * as NL from '../web-app/src/game/notifLog';
import * as R from '../web-app/src/game/awayReport';
const H = 3600_000; const mk = (): G.Save => { const s = G.newSave({ lang: 'tr', username: 'w', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any); (s as any).seasonStarted = true; return s; };
const hist = (id: string, at: number, a: number, b: number, w: string, side = 'a') => ({ id, at, side, result: { a, b, winner: w }, goals: { f: 5, a: 4 }, A: { name: 'Biz', tag: 'BIZ', crest: '02' }, B: { name: 'Onlar', tag: 'ONL', crest: 'ai:x' } });
const T: Record<string, [string, string]> = { w30: ['Maça 30 dakika', 'Klan savaşı — 14:00'], w5: ['Maça 5 dakika', 'Klan savaşı — 14:00'], wready: ['Klan maçı için hazır ver', 'Klan maçı için senin hazır vermen bekleniyor.'], wdone: ['Klan savaşı sonuçlandı', 'Klan savaşının sonucu belli oldu.'] };
const setup = () => { const s = mk(); const at = Date.now() - 5 * H; NL.sync(s, at - H); NL.touchSeen(s, at); const put = (k: string, id: string, t: number) => NL.addEntry(s, { id: `srv:${k}${id}`, cat: 'clan', icon: 'bell', title: T[k][0], body: T[k][1], go: 'clan/wars', k: `${k}:${id}${/^(wready|wdone)$/.test(k) ? ':7' : ''}` }, at + t); return { s, at, put }; };
const clan = (s: G.Save) => R.buildReport(s).cats.find((c) => c.id === 'clan')!;
describe('V4.3.229 sen yokken: klan savaşı gruplama', () => {
  it('biten savaşın eski bildirimleri özete girmez, savaş kimliğiyle o savaşın altında durur; hiçbir kayıt silinmez', () => {
    const { s, at, put } = setup(); for (const [i, id] of ['A1', 'B2', 'C3'].entries()) { put('w30', id, H + i * H); put('w5', id, H + i * H + 1); put('wdone', id, H + i * H + 2); put('wready', id, H + i * H + 3); }
    put('w5', 'SUREN', 4.9 * H); put('w30', 'SUREN', 4.5 * H); const n0 = (s as any).nlog.length; NL.takeAwayDigest(s, undefined, undefined, { wars: { n: 3, w: 1, d: 1, l: 1, names: [] } }); R.openRep(s);
    let c = clan(s); expect(c).toMatchObject({ n: 4, wdl: { w: 1, d: 1, l: 1 } }); expect(c.old).toHaveLength(12); expect(c.items).toHaveLength(1); // geçmiş gelmeden de özet doğru
    R.addWars(s, [hist('A1', at + H + 2, 9, 3, 'a'), hist('B2', at + 2 * H + 2, 6, 6, 'b', 'b'), hist('C3', at + 3 * H + 2, 3, 3, 'draw'), hist('ESKI', at - H, 9, 0, 'a')].map((x) => R.warRow(x)!)); c = clan(s);
    expect(c.wars!.map((w) => [w.key, w.res, w.sc, w.op.n, w.notes.length])).toEqual([['war:C3', 'D', [3, 3], 'Onlar', 4], ['war:B2', 'W', [6, 6], 'Biz', 4], ['war:A1', 'W', [9, 3], 'Onlar', 4]]); expect(c.wdl).toEqual({ w: 2, d: 1, l: 0 }); expect(c.old).toEqual([]); expect(c.lines).toEqual(['3 klan savaşı sonuçlandı.', '1 klan gelişmesi.']);
    expect(c.items[0].title).toBe('Maça 5 dakika: Klan savaşı — 14:00'); expect(c.items[0].notes).toHaveLength(1); expect((s as any).nlog.filter((x: any) => /^w/.test(x.k || '')).length).toBe(14); expect((s as any).nlog.length).toBeGreaterThanOrEqual(n0);
  });
  it('sunucu olayı ile geçmişteki aynı savaş iki kez sayılmaz', () => {
    const { s, at } = setup(); NL.takeAwayDigest(s, undefined, undefined, { wars: { n: 1, w: 1, d: 0, l: 0, names: [] } }); R.openRep(s, [{ key: 'n:9', kind: 'news', type: 'war_result', ts: at + H + 5, go: 'clanWar', data: { result: 'W', mine: 9, theirs: 3, opponent: 'Onlar' } }]); expect(clan(s).wars!.map((w) => w.key)).toEqual(['n:9']); R.addWars(s, [R.warRow(hist('A1', at + H, 9, 3, 'a'))!]); expect(clan(s).wars!.map((w) => w.key)).toEqual(['war:A1']); expect(clan(s).n).toBe(1);
  });
  it('başlık yinelenmez; aynı metinli kayıtlar sayısıyla tek satır', () => {
    expect(R.joinTitle('Duyuru', 'Duyuru: bakım var')).toBe('Duyuru: bakım var'); expect(R.joinTitle('Klan savaşı bitmek üzere!', 'Maçını oyna')).toBe('Klan savaşı bitmek üzere! Maçını oyna'); expect(R.joinTitle('Klan savaşı sonuçlandı', 'Klan savaşının sonucu belli oldu.')).toBe('Klan savaşının sonucu belli oldu.'); expect(R.joinTitle('Ödül', '50')).toBe('Ödül: 50');
    expect(R.foldSame([{ key: '1', title: 'a' }, { key: '2', title: 'a' }, { key: '3', title: 'b' }]).map((x) => [x.title, x.rep])).toEqual([['a', 2], ['b', undefined]]);
  });
  it('kategoriler kapalı başlar', () => { const a = readFileSync('web-app/src/screens/away.tsx', 'utf8'); expect(a).not.toContain("?? c.id === 'matches'"); expect(a).toContain('on={!!openMem.on[c.id]}'); });
});
