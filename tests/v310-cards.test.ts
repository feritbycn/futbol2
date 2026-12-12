import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { eliteTier, ELITE_TIERS, cardClass } from '../shared/src';
import { TROPHY_SPARK } from '../web-app/src/ui/TrophyImg';
describe('V3.10 90+ kart kademeleri', () => {
  it('89 normal (elit sınıfı), 90–99 premium; 100 ve üstü yok (sistem 99\'da biter)', () => {
    expect(eliteTier(89)).toBeNull(); for (let o = 90; o <= 99; o++) expect(eliteTier(o)!.lvl).toBe(o); expect(eliteTier(120)!.lvl).toBe(99); expect(ELITE_TIERS.length).toBe(10); expect(cardClass(89, 'M').id).toBe('elite');
  });
  it('90–99 birbirinden ayırt edilir: her seviyede çerçeve/arka plan/aura/süs imzası benzersiz; süs yoğunluğu seviyeyle artar', () => {
    const sig = (e: typeof ELITE_TIERS[0]) => JSON.stringify([e.frame, e.bg, e.aura, e.corners, e.strip, e.sweep, e.facets, e.laurel, e.crown, e.wings, e.plate, e.band2]); const set = new Set(ELITE_TIERS.map(sig)); expect(set.size).toBe(10);
    const score = (e: typeof ELITE_TIERS[0]) => e.corners + +e.strip + +e.sweep + +e.facets + +e.laurel + +e.crown + +e.wings + +(e.plate !== 'none'); for (let i = 1; i < 10; i++) expect(score(ELITE_TIERS[i])).toBeGreaterThanOrEqual(score(ELITE_TIERS[i - 1])); expect(score(ELITE_TIERS[9])).toBeGreaterThan(score(ELITE_TIERS[0]) + 6);
    expect(ELITE_TIERS[9].crown && ELITE_TIERS[9].wings).toBe(true); expect(ELITE_TIERS.slice(0, 9).some((e) => e.crown)).toBe(false);
  });
  it('kupa: parıltı noktaları [0,100] içinde; eski dikdörtgen/daire .tro-glow kaldırıldı; parlama/shine alfa maskeli', () => {
    for (const [k, pts] of Object.entries(TROPHY_SPARK)) { expect(pts.length).toBe(5); for (const [x, y] of pts) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(100); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(100); } void k; }
    const css = readFileSync('web-app/src/styles.css', 'utf8'); expect(css).not.toContain('.tro-glow'); expect(css).toMatch(/\.tro-shine\{[^}]*mask:var\(--tm\)/); expect(css).toMatch(/\.tro img\{filter:drop-shadow/);
    const tsx = readFileSync('web-app/src/ui/TrophyImg.tsx', 'utf8'); expect(tsx).not.toContain('tro-glow');
  });
  it('düşük modda sadeleşir: fx-low animasyon/çizgi/süs gizli; yüksek modda animasyon var; mini kartta ince süs gizli', () => {
    const css = readFileSync('web-app/src/styles.css', 'utf8'); expect(css).toMatch(/\.pc\.el\.fx-low \.el-strip[^{]*\{display:none\}/); expect(css).toMatch(/\.pc\.el\.fx-high \.el-strip\{animation:elstrip/); expect(css).toMatch(/\.pc\.el\.mini \.el-fine\{display:none\}/); expect(css).toContain('prefers-reduced-motion');
  });
});
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
describe('V3.10 kart çıktısı', () => {
  it('89 normal; 90–99 premium sınıf + seviye etiketi; küçük/orta/büyük boyutta metin katmanları korunur', async () => {
    const { PlayerCard } = await import('../web-app/src/ui/card'); const { generatePlayer, createRng } = await import('../shared/src');
    const mk = (ovr: number) => { const p: any = generatePlayer(createRng('r' + ovr), { position: 'ST', ovr, age: 25, gender: 'F' } as any); p.ovr = ovr; return p; };
    expect(renderToStaticMarkup(React.createElement(PlayerCard, { p: mk(89), variant: 'large' }))).not.toContain('data-el');
    for (const o of [90, 94, 99]) for (const v of ['mini', 'medium', 'large'] as const) { const h = renderToStaticMarkup(React.createElement(PlayerCard, { p: mk(o), variant: v })); expect(h).toContain(`data-el="${o}"`); expect(h).toContain('pc-ovr'); expect(h).toContain('pc-name'); expect(h).toContain('pc-pos'); expect(h).toContain('pc-stars'); }
    expect(renderToStaticMarkup(React.createElement(PlayerCard, { p: mk(99), variant: 'large' }))).toContain('Efsane Seviye');
  });
});
