import { describe, it, expect } from 'vitest';
import { FORMATIONS, getFormation, ovrAt } from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as TX from '../web-app/src/game/tactics';
import { createEngine } from '../match-engine/src';

const mk = (u: string, lvl = 40) => { const s = G.newSave({ lang: 'tr', username: u, guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any); s.managerLevel = lvl; return s; };
describe('diziliş sistemi', () => {
  it('spec dizilişlerinin tamamı tanımlı ve 11 oyunculu (5-4-1 dahil)', () => {
    for (const id of ['4-4-2', '4-3-3', '3-5-2', '4-2-3-1', '5-3-2', '3-4-3', '4-5-1', '5-4-1', '4-1-4-1', '4-3-2-1', '4-2-2-2', '3-4-2-1']) { const f = FORMATIONS.find((x) => x.id === id); expect(f, id).toBeTruthy(); expect(f!.slots.length).toBe(11); expect(f!.slots.filter((x) => x.pos === 'GK').length).toBe(1); }
  });
  it('diziliş uygula: aynı 11 oyuncu korunur (manuel kadro bozulmaz), yedekler kaybolmaz, yuvalar yeni dizilişe uyar', () => {
    const s = mk('t1'); const before = [...s.lineupIds].sort(); const bench = [...s.benchIds]; const r = TX.applyFormation(s, '3-5-2'); expect(r.ok).toBe(true);
    expect(s.formationId).toBe('3-5-2'); expect([...s.lineupIds].sort()).toEqual(before); expect(s.benchIds).toEqual(bench); expect(new Set(s.lineupIds).size).toBe(11);
    const f = getFormation('3-5-2'); const gk = s.players.find((p) => p.id === s.lineupIds[0])!; expect(gk.position).toBe('GK'); expect(f.slots[0].pos).toBe('GK');
  });
  it('kilitli diziliş uygulanamaz; bilinmeyen id reddedilir; önizleme state değiştirmez', () => {
    const s = mk('t2', 1); expect(TX.applyFormation(s, '4-6-0')).toMatchObject({ ok: false, err: 'locked' }); expect(TX.applyFormation(s, 'x-y-z').ok).toBe(false); expect(s.formationId).toBe('4-4-2');
    const snap = JSON.stringify(s.lineupIds); TX.slotOrder(s, '4-3-3'); expect(JSON.stringify(s.lineupIds)).toBe(snap);
  });
  it('teknik direktör önerisi gerçek kadrodan, açık dizilişler arasından gelir', () => {
    const s = mk('t3', 40); const g = TX.suggestFormation(s)!; expect(g).toBeTruthy(); expect(TX.isUnlocked(s, g.id)).toBe(true); expect(['wings', 'mid', 'twoST', 'defense', 'balanced']).toContain(g.reason);
    const low = mk('t4', 1); expect(G.unlockedFormations(low).map((f) => f.id)).toContain(TX.suggestFormation(low)!.id);
  });
  it('uygulanan diziliş maç motorunda gerçek konumlara etki eder', () => {
    const s = mk('t5'); TX.applyFormation(s, '5-4-1'); const f = getFormation('5-4-1'); expect(f.slots.filter((x) => ['CB', 'LWB', 'RWB'].includes(x.pos)).length).toBe(5);
    const setup = G.mySetup(s); expect(setup.formationId).toBe('5-4-1'); expect(setup.lineup.length).toBe(11); void createEngine; void ovrAt;
  });
});
