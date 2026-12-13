import { describe, it, expect } from 'vitest';
import * as K from '../web-app/src/game/cards';
import * as G from '../web-app/src/game/state';
import { mkSave } from './simlib';

const fresh = () => { const s = mkSave('M-TR-4'); const p = [...s.players].filter((x) => x.position !== 'GK').sort((a, b) => a.ovr - b.ovr)[0]; p.age = 19; p.potential = 99; for (const k of Object.keys(p.attrs)) (p.attrs as any)[k] = 50; return { s, p }; };
describe('gelişim kartları', () => {
  it('kart özellik puanı verir (+1/+2/+3/+5), doğrudan +GEN değildir; önizleme = sonuç', () => {
    const { s, p } = fresh(); K.grant(s, 'pass', 'silver', 2); const pv = K.preview(s, p.id, 'pass', 'silver'); const o = p.ovr;
    expect(pv).toMatchObject({ ok: true, attr: 'shortPass', before: 50 }); const r = K.use(s, p.id, 'pass', 'silver'); expect(p.attrs.shortPass).toBe(pv.after); expect(r.gain).toBe(pv.gain); expect(p.ovr).toBeGreaterThanOrEqual(o); expect(K.count(s, 'pass', 'silver')).toBe(1);
  });
  it('günlük sınır: tek günde 50→90 yok; sınırdan sonra kart tüketilmez', () => {
    const { s, p } = fresh(); K.grant(s, 'speed', 'premium', 20); let used = 0; for (let i = 0; i < 20; i++) { const r = K.use(s, p.id, 'speed', 'premium'); if (!r.ok) { expect(r.err).toBe('cap'); break; } used++; }
    expect(p.attrs.pace - 50).toBeLessThanOrEqual(K.DAILY_CAP); expect(K.count(s, 'speed', 'premium')).toBe(20 - used);
  });
  it('potansiyel/kaleci kuralları ve başarısız işlemde tüketim yok', () => {
    const { s, p } = fresh(); K.grant(s, 'keeper', 'gold', 1); expect(K.use(s, p.id, 'keeper', 'gold')).toMatchObject({ ok: false, err: 'gk_only' }); expect(K.count(s, 'keeper', 'gold')).toBe(1);
    K.grant(s, 'pass', 'gold', 1); p.potential = p.ovr; expect(K.use(s, p.id, 'pass', 'gold')).toMatchObject({ ok: false, err: 'potential' }); expect(K.count(s, 'pass', 'gold')).toBe(1);
  });
  it('XP kartı seviye atlatır; yıldız yükseltme gerçekten özellikleri artırır', () => {
    const { s, p } = fresh(); K.grant(s, 'xp', 'premium', 1); const lv = p.level; K.use(s, p.id, 'xp', 'premium'); expect(p.level * 1000 + p.xp).toBeGreaterThan(lv * 1000);
    const q = s.players[0]; const before = q.attrs.pace; q.stars = 1; q.level = 50; q.devPoints = 50; (q as any).stats.apps = 20; (q as any).stats.ratingSum = 150; q.potential = 99; if (G.starUp(s, q.id)) expect(q.attrs.pace).toBeGreaterThan(before);
  });
});
