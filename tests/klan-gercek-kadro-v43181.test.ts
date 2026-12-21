import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { applyFx } from '../web-app/src/game/warSquad';
const rd = (f: string) => readFileSync(f, 'utf8');
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3_600_000;
async function clan(st: MemoryStore, svc: ClanService, pre: string, n: number) {
  const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `${pre}${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], `${pre}0`, { name: `Klan ${pre}`, tag: pre.toUpperCase().slice(0, 4), joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(us[i], `${pre}${i}`, c.id); return { id: c.id as number, us };
}
const POS = ['GK', 'LB', 'CB', 'CB', 'RB', 'LM', 'CM', 'CM', 'RM', 'ST', 'ST', 'GK', 'CB', 'CM', 'ST', 'RB', 'LM', 'CDM'] as S.Position[];
const squad = (uid: number, ovr: number) => { const players = POS.map((pos, i) => { const p: any = S.generatePlayer(S.createRng(`t${uid}:${i}`), { gender: 'M', nationality: 'TR', position: pos, ovr, index: i } as any); p.id = `P${uid}-${i}`; return p; }); return { players, lineupIds: players.slice(0, 11).map((p) => p.id), benchIds: players.slice(11).map((p) => p.id), formationId: '4-4-2', tactics: {}, chemistry: 60, morale: 60, tactical: 55, staffBonus: 0.01 }; };
describe('V4.3.181 klan savaşı: Takımım kadrosu, dondurma, maç etkileri', () => {
  it('güç Takımım formülüyle (ilk 11 ortalaması, 1 ondalık) sunucuda yeniden hesaplanır; sahte ovr kabul edilmez', async () => {
    const st = new MemoryStore(); const t = { v: T0 }; const svc = new ClanService(st, () => t.v); const war = new WarService(svc, st, () => t.v); const A = await clan(st, svc, 'ab', 6); const u = A.us[0];
    t.v += 5000; const sq: any = squad(u, 88); sq.players[0].ovr = 99; const r: any = await war.submitSquad(u, sq); expect(r.ok).toBe(true);
    const real = Math.round((sq.players.slice(0, 11).reduce((a: number, p: any) => a + S.computeOvr(p.attrs, p.position), 0) / 11) * 10) / 10; expect(r.power).toBe(real); expect(await war.rating(u)).toBe(real);
    t.v += 5000; expect(((await war.submitSquad(u, { ...squad(u, 80), players: [] })) as any).error).toBe('bad_squad');
    t.v += 5000; const bad: any = squad(u, 80); bad.players[3].attrs = { x: 500 }; expect(((await war.submitSquad(u, bad)) as any).error).toBe('bad_attrs');
  });
  it('kilitlenince kadro donar; sonraki değişiklik maçı etkilemez; maç etkileri üretilir, ceza klana özeldir ve bir kez işlenir', async () => {
    const st = new MemoryStore(); const t = { v: T0 }; const svc = new ClanService(st, () => t.v); const war = new WarService(svc, st, () => t.v);
    const A = await clan(st, svc, 'ab', 10), B = await clan(st, svc, 'ba', 10); for (const u of [...A.us, ...B.us]) { await war.submitSquad(u, squad(u, 70 + (u % 5))); }
    await war.findWars(A.us[0]); await war.findWars(B.us[0]); const made = await war.matchmake(); const w0: any = await war.getWar(made[0]); const u = w0.pairs![0][0];
    const frozen: any = await war.snaps.frozen(w0.id, u); expect(frozen).toBeTruthy(); const pwr = frozen.power;
    t.v += 6000; await war.submitSquad(u, squad(u, 40)); expect(((await war.snaps.frozen(w0.id, u)) as any).power).toBe(pwr); // kilit sonrası değişiklik donmuş kadroyu etkilemez
    const s1: any = await war.startMatch(u, w0.id); expect(s1.ok).toBe(true); expect(s1.replay.res.cfg.home.lineup.length).toBe(11);
    const fx: any = await war.fxOf(u, w0.id); expect(fx.items.length).toBe(1); const it = fx.items[0]; expect(it.fx.players.length).toBeGreaterThan(10); expect(it.fx.moraleDelta).toBeGreaterThanOrEqual(-4);
    const other = w0.pairs![0][1]; const fo: any = await war.fxOf(u, w0.id); expect(JSON.stringify(fo.items[0].fx.players)).not.toContain(`P${other}-`); // rakibin oyuncu listesi sızmaz (maçın oyuncusu özeti hariç)
    const again: any = await war.startMatch(u, w0.id); expect(again.error).toBe('already_played');
    // aynı oyuncu eşzamanlı ikinci maç: aynı kullanıcı farklı savaşta kilitli (sunucu koruması)
    const lv: any = await st.kvGet(`warlive:${u}`); expect(lv.until).toBeGreaterThan(t.v);
    // istemci: aynı anahtar ikinci kez uygulanmaz
    const ps = it.fx.players[0]; const save: any = { players: [{ id: ps.id, fitness: 90, fatigue: 0, xp: 0, level: 1, devPoints: 0, form: 50, morale: 50, injury: null, suspension: 0, yAcc: 0 }] };
    expect(applyFx(save, { ...it, key: `${w0.id}:0` })).toBe(true); const after = JSON.stringify(save.players[0]); expect(applyFx(save, { ...it, key: `${w0.id}:0` })).toBe(false); expect(JSON.stringify(save.players[0])).toBe(after);
    expect(save.players[0].suspension).toBe(0); expect(save.players[0].yAcc).toBe(0); expect(save.warRep.length).toBe(1);
  });
  it('arayüz: bildirim sistemi, rapor, kadro eşitleme bağlı', () => {
    expect(rd('web-app/src/App.tsx')).toContain('useWarSquadSync'); expect(rd('web-app/src/screens/warLive.tsx')).toContain('WarReport'); const r = rd('web-app/src/ui/WarReport.tsx'); for (const k of ['Maçın oyuncusu', 'Hakem ve VAR kararları', 'Sakatlıklar', 'Kondisyon', 'klan savaş puanı']) expect(r).toContain(k);
    expect(rd('server/src/warRoutes.ts')).toContain("'/team-squad'");
  });
});
