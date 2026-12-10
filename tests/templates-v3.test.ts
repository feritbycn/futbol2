import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as T from '../web-app/src/game/templates';
import { LIVE } from '../web-app/src/game/live';
import { mkSave, playRounds, type Policy } from './simlib';

const POL: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
describe('60/64 kadro ve taktik şablonları', () => {
  it('kaydet/uygula: diziliş, taktik, roller ve ilk 11 birebir geri gelir; aynı ad günceller; sınır ve doğrulama', () => {
    const s = mkSave('M-TR-1'); const f0 = s.formationId, xi0 = [...s.lineupIds], tac0 = { ...s.tactics }; const r = T.save(s, 'Ana 11', 'home'); expect(r.ok).toBe(true); expect(T.save(s, '  ', 'any')).toEqual({ ok: false, err: 'name' });
    const other = S.FORMATIONS.find((f) => f.id !== f0 && f.unlockLevel <= s.managerLevel)!; s.formationId = other.id; G.repairLineup(s); s.tactics = { ...s.tactics, mentality: 'veryAttacking' };
    const a = T.apply(s, r.tpl!.id); expect(a.ok).toBe(true); expect(a.replaced).toEqual([]); expect(s.formationId).toBe(f0); expect(s.lineupIds).toEqual(xi0); expect(s.tactics).toEqual(tac0); expect(T.tOf(s).active).toBe(r.tpl!.id);
    expect(T.save(s, 'ana 11', 'away').tpl!.id).toBe(r.tpl!.id); expect(T.tOf(s).list.length).toBe(1); for (let i = 0; i < T.MAX_TEMPLATES - 1; i++) expect(T.save(s, `T${i}`).ok).toBe(true); expect(T.save(s, 'fazla')).toEqual({ ok: false, err: 'limit' });
    s.lineupIds = s.lineupIds.slice(0, 10); expect(T.save(s, 'bozuk')).toMatchObject({ ok: false }); expect(T.apply(s, 'YOK')).toMatchObject({ ok: false, err: 'unknown' });
  });
  it('ZORUNLU: silinmiş/transfer edilmiş oyuncu şablonda otomatik uyarı; uygulamada aynı mevkiden uygun oyuncuyla değişir', () => {
    const s = mkSave('M-TR-1'); const t = T.save(s, 'Ana 11').tpl!; const out = s.players.find((p) => t.lineupIds.includes(p.id) && p.position !== 'GK')!; const pos = S.posGroup(out.position);
    s.players = s.players.filter((p) => p.id !== out.id); s.benchIds = s.benchIds.filter((x) => x !== out.id); const w = T.check(s, t); expect(w).toEqual([{ id: out.id, name: out.id, kind: 'missing' }]);
    const a = T.apply(s, t.id); expect(a.ok).toBe(true); expect(a.warnings.length).toBe(1); expect(a.replaced.length).toBe(1); expect(a.replaced[0]).toMatchObject({ from: out.id, why: 'missing' }); expect(s.lineupIds.includes(out.id)).toBe(false); expect(new Set(s.lineupIds).size).toBe(11); expect(s.lineupIds.every((id) => s.players.some((p) => p.id === id))).toBe(true);
    const rep = s.players.find((p) => p.id === a.replaced[0].to)!; expect(S.isAvailable(rep)).toBe(true); expect(S.posGroup(rep.position)).toBe(pos); expect(() => G.mySetup(s)).not.toThrow();
    const inj = s.players.find((p) => s.lineupIds.includes(p.id))!; inj.injury = { type: 'muscle', matchesLeft: 3 } as any; const sus = s.players.find((p) => s.lineupIds.includes(p.id) && p.id !== inj.id)!; sus.suspension = 1; const w2 = T.check(s, T.save(s, 'X').tpl!); expect(w2.map((x) => x.kind).sort()).toEqual(['injured', 'suspended']);
    const a2 = T.apply(s, T.tOf(s).list.find((x) => x.name === 'X')!.id); expect(a2.replaced.map((x) => x.why).sort()).toEqual(['injured', 'suspended']); expect(s.lineupIds.includes(inj.id)).toBe(false); expect(s.lineupIds.includes(sus.id)).toBe(false);
  });
  it('kilitli diziliş uygulanmaz; canlı maç sürerken deferred işaretlenir ve anlık görüntü (cfg) değişmez', () => {
    const s = mkSave('M-TR-1'); const t = T.save(s, 'Ana').tpl!; const locked = S.FORMATIONS.find((f) => f.unlockLevel > s.managerLevel); if (locked) { T.tOf(s).list[0].formationId = locked.id; expect(T.apply(s, t.id)).toMatchObject({ ok: false, err: 'formation_locked' }); T.tOf(s).list[0].formationId = t.formationId; }
    const snap = JSON.stringify(G.mySetup(s)); LIVE.id = 'FX'; const other = S.FORMATIONS.find((f) => f.id !== s.formationId && f.unlockLevel <= s.managerLevel)!; const t2 = T.save(s, 'B').tpl!; s.formationId = other.id; G.repairLineup(s); expect(T.apply(s, t2.id).deferred).toBe(true); LIVE.id = undefined; expect(snap).toBe(JSON.stringify(G.mySetup(s)));
  });
  it('otomatik rotasyon: yorgun starter → aynı grup dinç yedek; açıkken maç öncesi çalışır; kapalıyken dokunmaz; iç saha/deplasman şablonu', () => {
    const s = mkSave('M-TR-1'); const st = s.players.find((p) => s.lineupIds.includes(p.id) && p.position !== 'GK')!; const g = S.posGroup(st.position); const bn = s.players.find((p) => s.benchIds.includes(p.id) && S.posGroup(p.position) === g);
    if (!bn) return; st.fitness = 30; bn.fitness = 95; bn.ovr = Math.max(bn.ovr, st.ovr - 2); const xi = [...s.lineupIds]; expect(T.beforeMatch(s, 'home')).toEqual({ applied: null, rotated: 0 }); expect(s.lineupIds).toEqual(xi);
    T.setAuto(s, { autoRotate: true }); const r = T.beforeMatch(s, 'home'); expect(r.rotated).toBeGreaterThanOrEqual(1); expect(s.lineupIds.includes(st.id)).toBe(false); expect(s.benchIds.includes(st.id)).toBe(true); expect(new Set(s.lineupIds).size).toBe(11);
    const home = T.save(s, 'Ev', 'home').tpl!; const f4 = S.FORMATIONS.find((f) => f.id !== s.formationId && f.unlockLevel <= s.managerLevel)!; s.formationId = f4.id; G.repairLineup(s); T.save(s, 'Dep', 'away'); T.setAuto(s, { autoVenue: true, autoRotate: false }); expect(T.beforeMatch(s, 'home').applied).toBe(home.id); expect(s.formationId).toBe(home.formationId); expect(T.beforeMatch(s, 'away').applied).toBe(T.tOf(s).list.find((x) => x.name === 'Dep')!.id); expect(s.formationId).toBe(f4.id);
  });
  it('ZORUNLU: forma numarası 1–99 benzersiz; çakışma reddedilir; ayrılan oyuncunun numarası serbest kalır; otomatik atama çakışmaz', () => {
    const s = mkSave('M-TR-1'); const n = T.ensureNumbers(s); expect(n).toBe(s.players.length); const nums = T.numbers(s); const vals = Object.values(nums); expect(new Set(vals).size).toBe(vals.length); for (const v of vals) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(99); }
    const gk = s.players.filter((p) => p.position === 'GK').sort((x, y) => y.ovr - x.ovr || x.id.localeCompare(y.id))[0]; expect(nums[gk.id]).toBe(1); const [a, b] = s.players; expect(T.setNumber(s, a.id, nums[b.id])).toEqual({ ok: false, err: 'duplicate' }); expect(T.numberOf(s, a.id)).toBe(nums[a.id]);
    for (const bad of [0, 100, -3, 1.5, NaN]) expect(T.setNumber(s, a.id, bad as number)).toEqual({ ok: false, err: 'range' }); expect(T.setNumber(s, 'YOK', 5)).toEqual({ ok: false, err: 'unknown' }); expect(T.setNumber(s, a.id, nums[a.id])).toEqual({ ok: true });
    const used = new Set(Object.values(T.numbers(s))); const free = [...Array(99)].map((_, i) => i + 1).find((x) => !used.has(x))!; expect(T.setNumber(s, a.id, free)).toEqual({ ok: true }); expect(T.setNumber(s, b.id, free)).toEqual({ ok: false, err: 'duplicate' });
    s.players = s.players.filter((p) => p.id !== a.id); expect(T.setNumber(s, b.id, free)).toEqual({ ok: true }); expect(T.numbers(s)[a.id]).toBeUndefined(); expect(T.ensureNumbers(s)).toBe(0);
    playRounds(s, 2, POL); T.ensureNumbers(s); const v2 = Object.values(T.numbers(s)); expect(new Set(v2).size).toBe(v2.length); expect(v2.length).toBe(s.players.length);
  });
});
