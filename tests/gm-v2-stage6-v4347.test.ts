import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
const { identityGuard, repairLineup, autoPick, addToXI } = G;

const mkSave = () => { const s: any = G.newSave({ lang: 'tr', username: 'al', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); return s; };
const clone = (p: any, id: string) => ({ ...p, id });

describe('V4.3.47 Aşama 6 — kimlik başına tek kart', () => {
  it('aynı kimlik farklı kart kimlikleriyle bağımsız kart olabilir; kimlik anahtarı aynıdır', () => {
    const s = mkSave(); const a = s.players[0]; const b = clone(a, 'DUP-1');
    expect(S.identityKey(a)).toBe(S.identityKey(b)); expect(a.id).not.toBe(b.id);
  });
  it('otomatik kadro ve yedek: aynı kimlikten yalnız bir kart', () => {
    const s = mkSave(); const best = [...s.players].sort((x: any, y: any) => y.ovr - x.ovr)[0]; s.players.push(clone(best, 'DUP-2'), clone(best, 'DUP-3'));
    autoPick(s); const ids = [...s.lineupIds, ...s.benchIds]; const keys = ids.map((id: string) => S.identityKey(s.players.find((p: any) => p.id === id)));
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('elle bozulan kadro maç kurulumunda düzeltilir; ikinci kart ilk 11’e eklenemez', () => {
    const s = mkSave(); autoPick(s); const inXi = s.players.find((p: any) => p.id === s.lineupIds[3]); const d = clone(inXi, 'DUP-4'); s.players.push(d);
    expect(addToXI(s, 'DUP-4')).toBe(false);
    s.lineupIds[5] = 'DUP-4'; const g = identityGuard(s, s.lineupIds, s.benchIds); expect(g.fixed).toBeGreaterThanOrEqual(1);
    const keys = g.lineupIds.map((id: string) => S.identityKey(s.players.find((p: any) => p.id === id))); expect(new Set(keys).size).toBe(11);
    repairLineup(s); const k2 = s.lineupIds.map((id: string) => S.identityKey(s.players.find((p: any) => p.id === id))); expect(new Set(k2).size).toBe(11);
  });
  it('pid alanı varsa kimlik odur (pazar kartları)', () => { expect(S.identityKey({ pid: 'Pabc', name: 'x' })).toBe('Pabc'); });
});

import { readFileSync } from 'node:fs';
import { GM_CFG_DEFAULTS, validateGmCfg } from '../server/src/gmarket';
describe('V4.3.47 yönetim paneli ve Aşama 7 sözleşmesi', () => {
  it('Global Pazar V2 ayarları panelde var ve sunucuda doğrulanır', () => {
    const h = readFileSync('admin-panel/index.html', 'utf8'); for (const id of ['g-pm', 'g-dh', 'g-mh', 'g-bi', 'g-st', 'g-se', 'g-ip', 'g-ic', 'g-du', 'g-di', 'g-com', 'g-lv']) expect(h.includes(`'${id}'`) || h.includes(`"${id}"`)).toBe(true);
    expect(h).not.toMatch(/<textarea/); expect(validateGmCfg(GM_CFG_DEFAULTS)).toEqual([]); expect(validateGmCfg({ maxHours: 0 } as any).length).toBeGreaterThan(0);
  });
  it('yeni menajer: ilk 5 maç hedefleri 90/85/80/45/75 ve 6. maçtan itibaren koruma yok', () => {
    expect(S.NP_DEFAULTS.matches).toBe(5); expect(S.NP_DEFAULTS.targets).toEqual([90, 85, 80, 45, 75]);
  });
  it('maç tarihi ilerleme: 1–4 sınırsız (sayaç/sonsuzluk/afiş yok), 5–7 beş hak, 8+ üç hak', () => {
    const c = readFileSync('server/src/career.ts', 'utf8'); expect(c).toContain('unlimitedUntil: 4'); expect(c).toContain('midJumps: 5'); expect(c).toContain('freeJumps: 3');
    const m = readFileSync('web-app/src/screens/matchTimeCard.tsx', 'utf8'); expect(m).toContain('!unl &&'); expect(m).not.toContain('∞');
  });
});
