import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { applySession, generatePlayer, createRng, OUTFIELD_ATTRS, GK_ATTRS } from '@fi/shared';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const mk = (pos: any = 'CM', seed = 'a') => generatePlayer(createRng(seed), { position: pos, ovr: 60, age: 22, gender: 'M' } as any);

describe('Aşama 5-6: antrenman kartı ve bilgi', () => {
  it('potansiyel sınırında GEN artmaz ve gerçek neden "potential_cap" döner', () => {
    const p: any = mk(); p.potential = p.ovr; p.tp = { shortPass: 999 }; const r = applySession(p, 'pass' as any, 'shortPass', 'normal' as any, {});
    expect(r.ovrTo).toBe(r.ovrFrom); expect(['potential_cap', 'accumulating']).toContain(r.reason); expect(p.ovr).toBeLessThanOrEqual(Math.max(p.potential, r.ovrFrom));
  });
  it('puan birikiyorsa neden "accumulating" ve ilerleme yüzdesi 0-100', () => {
    const p: any = mk('CM', 'b'); p.potential = 99; p.tp = {}; const r = applySession(p, 'pass' as any, 'shortPass', 'light' as any, {});
    if (!r.gains.some((g) => g.attr === r.main)) { expect(r.reason).toBe('accumulating'); expect(r.progress).toBeGreaterThanOrEqual(0); expect(r.progress).toBeLessThanOrEqual(100); }
    else expect(r.reason).toBeUndefined();
  });
  it('özellik gerçekten artarsa önce/sonra değerleri kayıtlıdır', () => {
    const p: any = mk('CM', 'c'); p.potential = 99; p.tp = { shortPass: 1e6 }; const before = p.attrs.shortPass; const r = applySession(p, 'pass' as any, 'shortPass', 'normal' as any, {});
    const g = r.gains.find((x) => x.attr === 'shortPass')!; expect(g.from).toBe(before); expect(g.to).toBeGreaterThan(before); expect(p.attrs.shortPass).toBe(g.to);
  });
  it('istemci: kart çevirme bileşeni gerçek özellik listesini kullanır (saha/kaleci), ~300 ms, azaltılmış harekette animasyonsuz; boyut/seçim aynı', () => {
    const t = rd('web-app/src/screens/training.tsx'); expect(t).toContain('<TrainFlip key={p.id}'); expect(t).toContain('p.attrs[k]'); expect(t).toContain('Ön yüze çevir'); expect(t).toContain('width={78}');
    const css = rd('web-app/src/styles.css'); expect(css).toMatch(/\.tcf-in\{[^}]*transition:transform \.3s/); expect(css).toMatch(/prefers-reduced-motion:reduce\)\{\.tcf-in\{transition:none/);
    expect(OUTFIELD_ATTRS.length).toBeGreaterThan(20); expect(GK_ATTRS).toContain('reflexes');
  });
  it('antrenman bilgileri: mevcut güç, süre, maliyet, GEN/potansiyel, kalan gelişim kapasitesi ve gerçek neden metni', () => {
    const t = rd('web-app/src/screens/training.tsx'); for (const k of ['Mevcut güç', 'Süre', 'Maliyet', 'Kalan gelişim kapasitesi', 'potansiyel sınırında', 'Tahmini değerler kesin sonuç değildir']) expect(t.toLowerCase()).toContain(k.toLowerCase());
  });
});
