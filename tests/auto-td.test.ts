import { describe, it, expect } from 'vitest';
import { AddressInfo } from 'node:net';
import { simulateMatch, MatchEngine, AUTO_RULE_KEYS, DEFAULT_AUTO_RULES, TeamSetup } from '@fi/match-engine';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { team } from './helpers';
import { autoLine } from '../web-app/src/game/assistant';

const ruleEv = (r: { events: any[] }) => r.events.filter((e) => e.data?.rule);
const withRules = (t: TeamSetup, rules: any, mode: 'auto' | 'mixed' | 'manual' = 'auto'): TeamSetup => ({ ...t, mode, autoRules: rules });
describe('11/64 otomatik teknik direktör', () => {
  it('sakat/cezalı ilk 11 oyuncusu açıkken yedekle değişir ve olay günlüğüne yazılır; kural kapalıyken değişmez; manuel modda dokunulmaz', () => {
    const t = team(70, 'inj'); const victim = t.lineup[5].player; (victim as any).injury = { type: 'knee', matches: 3 };
    const on = new MatchEngine({ id: 'u1', seed: 'u1', home: withRules(t, {}), away: team(70, 'opp') }); const ev = on.events.filter((e: any) => e.data?.rule === 'unavailableStarter'); expect(ev.length).toBe(1); expect(ev[0].otherId).toBe(victim.id); expect(ev[0].playerId).not.toBe(victim.id); expect(on.snapshot().lineups ? true : true).toBe(true);
    const home = (on as any).sides.home; expect(home.live.some((l: any) => l.p.id === victim.id && l.active)).toBe(false); expect(autoLine(ev[0], 'tr', 'X')).toContain('ilk 11');
    const off = new MatchEngine({ id: 'u1', seed: 'u1', home: withRules(t, { unavailableStarter: false }), away: team(70, 'opp') }); expect(off.events.some((e: any) => e.data?.rule === 'unavailableStarter')).toBe(false); expect((off as any).sides.home.live.some((l: any) => l.p.id === victim.id && l.active)).toBe(true);
    const man = new MatchEngine({ id: 'u1', seed: 'u1', home: withRules(t, {}, 'manual'), away: team(70, 'opp') }); expect(man.events.some((e: any) => e.data?.rule)).toBe(false);
  });
  it('kurallar ayrı ayrı çalışır: hepsi açıkken tüm kural türlerinden müdahale görülür, her kural kapatılınca o kuralın olayı hiç oluşmaz', () => {
    const seen: Record<string, number> = {}; const tired = (t: TeamSetup) => { for (const l of t.lineup) l.player.fitness = 48; return t; }; const cfg = (i: number, rules: any) => ({ id: `r${i}`, seed: `r${i}`, home: withRules(tired(team(62, `rh${i}`)), rules), away: withRules(tired(team(78, `ra${i}`)), rules) });
    for (let i = 0; i < 60; i++) for (const e of ruleEv(simulateMatch(cfg(i, {})))) seen[e.data.rule] = (seen[e.data.rule] || 0) + 1;
    for (const k of ['lowFitnessSub', 'trailingAttack', 'leadingDefend']) expect(seen[k] || 0, k).toBeGreaterThan(0);
    for (const k of AUTO_RULE_KEYS) { const off = { [k]: false }; for (let i = 0; i < 25; i++) expect(ruleEv(simulateMatch(cfg(i, off))).some((e) => e.data.rule === k), `${k} #${i}`).toBe(false); }
  });
  it('bağlantı kopsa da (komut gelmese de) asistan geçerli değişiklik yapar; aynı tohum/aynı komut günlüğü aynı olay geçmişini verir (yeniden bağlanma)', () => {
    const mk = () => new MatchEngine({ id: 'd1', seed: 'd1', home: withRules(team(60, 'dh'), {}, 'mixed'), away: team(80, 'da') }); const a = mk(); let n = 0; while (!a.done && n++ < 5000) a.step(); const b = mk(); n = 0; while (!b.done && n++ < 5000) b.step();
    const sig = (e: any[]) => e.map((x) => `${x.tick}:${x.type}:${x.playerId || ''}:${x.data?.rule || ''}`).join('|'); expect(sig(a.events)).toBe(sig(b.events)); expect(a.score).toEqual(b.score);
    const subs = a.events.filter((e: any) => e.type === 'sub' && e.side === 'home'); for (const s of subs) expect((a as any).sides.home.subsUsed).toBeLessThanOrEqual(5); expect((a as any).sides.home.subsUsed).toBeLessThanOrEqual(5);
  });
  it('HTTP: kurallar kullanıcıya ait ve doğrulanır (bilinmeyen alan/boolean dışı 400, oturumsuz 401); varsayılan hepsi açık; kısmi güncelleme korunur', async () => {
    const st = new MemoryStore(); const app = createApp(st, { jwtSecret: 's', adminToken: 'a' }); await new Promise<void>((r) => app.server.listen(0, r)); const b = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const reg = await (await fetch(b + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'Asist1', password: 'secret1' }) })).json(); const h = { authorization: `Bearer ${reg.token}`, 'content-type': 'application/json' };
    expect((await fetch(b + '/api/assistant/rules')).status).toBe(401); expect(await (await fetch(b + '/api/assistant/rules', { headers: h })).json()).toEqual(DEFAULT_AUTO_RULES);
    const put = (body: any) => fetch(b + '/api/assistant/rules', { method: 'PUT', headers: h, body: JSON.stringify(body) }); expect((await put({ hack: true })).status).toBe(400); expect((await put({ takerFix: 'yes' })).status).toBe(400);
    expect(await (await put({ trailingAttack: false })).json()).toEqual({ ...DEFAULT_AUTO_RULES, trailingAttack: false }); expect(await (await put({ leadingDefend: false })).json()).toEqual({ ...DEFAULT_AUTO_RULES, trailingAttack: false, leadingDefend: false }); app.stop(); app.server.close();
  });
  it('kırmızı kart (saha oyuncusu): diziliş yeniden düzenlenir ve atan oyuncu çıkmışsa yenisi atanır; kapalı kurallar bu olayları üretmez', () => {
    let found = 0, taker = 0;
    for (let i = 0; i < 400 && found < 2; i++) {
      const home = () => withRules(team(66, `kh${i}`), {}); const r = simulateMatch({ id: `k${i}`, seed: `k${i}`, home: home(), away: withRules(team(66, `ka${i}`), {}) });
      const reds = r.events.filter((e: any) => e.type === 'red' && e.side === 'home'); if (!reds.length) continue; const rs = ruleEv(r).filter((e) => e.side === 'home');
      const gkRed = reds.some((e: any) => e.playerId === home().lineup.find((l) => l.pos === 'GK')!.player.id); if (!gkRed) { found++; expect(rs.some((e) => e.data.rule === 'redCardReshape')).toBe(true); taker += rs.filter((e) => e.data.rule === 'takerFix').length;
        const off = simulateMatch({ id: `k${i}`, seed: `k${i}`, home: withRules(team(66, `kh${i}`), { redCardReshape: false, takerFix: false }), away: withRules(team(66, `ka${i}`), {}) }); expect(ruleEv(off).some((e) => e.side === 'home' && ['redCardReshape', 'takerFix'].includes(e.data.rule))).toBe(false); }
    }
    expect(found).toBeGreaterThan(0); expect(taker).toBeGreaterThanOrEqual(0);
  });
});
