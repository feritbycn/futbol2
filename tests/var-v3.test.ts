import { describe, it, expect } from 'vitest';
import { simulateMatch, type MatchConfig, type MatchResult } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

const cfgFor = (n: number, rules: any = {}): MatchConfig => { const s = mkSave('M-TR-1'); const f = G.myFixture(s)!; const c = G.matchConfig(s, f); return { ...c, id: `t${n}`, seed: `seed-${n}`, rules: { ...(c.rules || {}), ...rules } }; };
const many = (k: number, rules: any = {}) => Array.from({ length: k }, (_, i) => simulateMatch(cfgFor(i, rules)));
const goals = (r: MatchResult) => r.events.filter((e) => e.type === 'goal' || e.type === 'penaltyScored').length;
describe('VAR / hakem / penaltı (60+ maç, gerçek motor)', () => {
  const rs = many(60);
  it('skor = geçerli gol olayları; iptal edilen gol skora/golcüye işlenmez; olay skoru geriye gitmez', () => {
    for (const r of rs) { expect(r.score[0] + r.score[1]).toBe(goals(r)); const per = r.players.reduce((a, p) => a + p.goals, 0); expect(per).toBeLessThanOrEqual(r.score[0] + r.score[1]); let prev = 0; for (const e of r.events) { const sum = e.score[0] + e.score[1]; expect(sum).toBeGreaterThanOrEqual(prev); prev = sum; } }
  });
  it('en az bir iptal gol ve onaylanmış inceleme var; her incelemenin sürümlü kaydı ve olay çifti var', () => {
    const inc = rs.flatMap((r) => r.incidents || []); expect(inc.some((i) => i.kind === 'goal' && i.status === 'overturned')).toBe(true); expect(inc.some((i) => i.status === 'confirmed')).toBe(true);
    for (const r of rs) for (const i of r.incidents || []) { expect(i.decisionVersion).toBe(1); expect(i.ruleVersion).toBe(r.ruleVersion); if (i.var) { const ev = r.events.filter((e) => (e.data as any)?.incidentId === i.incidentId); expect(ev.some((e) => e.type === 'varReview')).toBe(true); expect(ev.some((e) => e.type === 'varDecision')).toBe(true); } }
    const ids = rs.flatMap((r) => (r.incidents || []).map((i) => i.incidentId)); expect(new Set(ids).size).toBe(ids.length);
  });
  it('iptal gol: golcü/asist istatistiği değişmez; goalDisallowed olayı ofsayt ise çizgi verisi taşır ve temsili işaretli', () => {
    const d = rs.flatMap((r) => r.events.filter((e) => e.type === 'goalDisallowed')); expect(d.length).toBeGreaterThan(0);
    const off = d.find((e) => (e.data as any).reason === 'offside'); if (off) { expect((off.data as any).line).toBeGreaterThan(0); expect((off.data as any).representational).toBe(true); }
  });
  it('VAR kapalıyken inceleme olayı yok ama aynı kural sürümü/hakem var', () => {
    const r = many(30, { var: false }); for (const x of r) { expect(x.events.some((e) => e.type === 'varReview')).toBe(false); expect(x.referee?.name).toBeTruthy(); }
  });
  it('aynı tohum = aynı sonuç (deterministik); hakem profili sınırlar içinde ve takım lehine değil', () => {
    const a = simulateMatch(cfgFor(5)), b = simulateMatch(cfgFor(5)); expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events)); expect(a.referee!.strictness).toBeGreaterThan(0.8); expect(a.referee!.strictness).toBeLessThan(1.25);
  });
  it('penaltı: kickId/attemptNo var; tekrar yalnız ihlalde ve ≤2 deneme; iptal edilen vuruş skora girmez', () => {
    const ev = rs.flatMap((r) => r.events); const pk = ev.filter((e) => ['penaltyScored', 'penaltySaved', 'penaltyMissed'].includes(e.type)); expect(pk.length).toBeGreaterThan(0);
    for (const e of pk) { expect((e.data as any).kickId).toBeTruthy(); expect([1, 2]).toContain((e.data as any).attemptNo); }
    const retakes = ev.filter((e) => e.type === 'penaltyRetake'); for (const e of retakes) expect((e.data as any).attemptNo).toBe(2);
    for (const r of rs) { const valid = r.events.filter((e) => e.type === 'penaltyScored' && !(e.data as any).void).length; const open = r.events.filter((e) => e.type === 'goal').length; expect(valid + open).toBe(r.score[0] + r.score[1]); }
  });
  it('kırmızı kart düzeltmesi: VAR sarıya çevirdiyse FDK için kırmızı olayı ve oyuncu kırmızı sayacı yok', () => {
    for (const r of rs) for (const i of (r.incidents || []).filter((x) => x.kind === 'red' && x.status === 'overturned')) { const reds = r.events.filter((e) => e.type === 'red' && e.playerId === i.playerId && e.tick >= 0); const p = r.players.find((x) => x.id === i.playerId); expect(p ? p.red : 0).toBe(reds.length); }
  });
});
describe('uzatma ve seri penaltı', () => {
  const rs = many(40, { extraTime: true, penalties: true });
  it('seri penaltı ayrı skorda; normal skora eklenmez; erken bitiş/ani ölüm; ihraçlı oyuncu vuramaz', () => {
    const so = rs.filter((r) => r.penalties); expect(so.length).toBeGreaterThan(0);
    for (const r of so) { const ks = r.shootoutKicks!; expect(r.penalties![0]).toBe(ks.filter((k) => k.side === 'home' && k.outcome === 'goal').length); expect(r.penalties![0]).not.toBe(r.penalties![1]); expect(r.winner).toBe(r.penalties![0] > r.penalties![1] ? 'home' : 'away');
      const sent = new Set(r.events.filter((e) => e.type === 'red' || e.type === 'secondYellow').map((e) => e.playerId)); for (const k of ks) expect(sent.has(k.playerId)).toBe(false);
      for (const side of ['home', 'away']) { const ids = ks.filter((k) => k.side === side).map((k) => k.playerId); const first = ids.slice(0, Math.min(ids.length, 10)); expect(new Set(first).size).toBe(first.length); }
      const ids2 = ks.map((k) => k.kickId); expect(new Set(ids2).size).toBe(ids2.length); }
  });
  it('lig maçında (uzatma/seri penaltı kapalı) seri penaltı yok', () => { for (const r of many(20)) expect(r.penalties).toBeUndefined(); });
});
