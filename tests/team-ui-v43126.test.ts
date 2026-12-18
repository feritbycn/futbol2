import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { holdFor, msOf } from '../web-app/src/game/matchHold';
import { PAUSE_DEFAULT, mergePause } from '../web-app/src/game/varCfg';
import { EFFECT_TEXT, OPTIONS } from '../web-app/src/game/press';
import { applyLocal, SHORT_RE } from '../web-app/src/game/profileFees';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
describe('V4.3.126 Takımım / basın / takım adı / maç duraklama', () => {
  it('tek Disiplin Merkezi düğmesi: cezalı+sakat sayısı; ikisi varsa seçim penceresi, tek kaldıysa doğrudan o çözüm; uyarı satırı ve "Kartlar küçük" yok', () => {
    const m = rd('web-app/src/screens/main.tsx'); expect(m).toContain('nSus > 0 && nInj > 0 ? setPickFix(true) : nInj > 0 ? setFixOpen(true) : go(\'discipline\')'); expect(m).toContain('Önce hangisini çözmek istersin?');
    expect(m).not.toContain('Kartlar küçük'); expect(m).not.toContain('className="sm o-warnp"');
  });
  it('yedek kartları sahadaki ilk 11 kart genişliğini kullanır (--pit-cw)', () => { expect(rd('web-app/src/ui/BenchStrip.tsx')).toContain("setProperty('--pit-cw'"); expect(rd('web-app/src/screens/main.tsx')).toContain('setPitchCw(L.cw)'); expect(rd('web-app/src/styles.css')).toContain('var(--pit-cw,44px)'); });
  it('basın toplantısı: her seçeneğin gerçek etkisi yazılı ve bildirim panelinde gösterilir', () => {
    for (const k of Object.keys(OPTIONS)) for (const o of (OPTIONS as any)[k]) expect(EFFECT_TEXT[`${k}:${o.id}`], `${k}:${o.id}`).toBeTruthy();
    expect(EFFECT_TEXT['striker:deny'][0]).toContain('morali +2'); expect(rd('web-app/src/screens/notifcenter.tsx')).toContain("cur.go === 'press' && <PressEffects />");
  });
  it('takım adı değişirken kısa ad da değişir, EK ÜCRET YOK (ücret yalnız ad değişiminden)', () => {
    expect(SHORT_RE.test('TRK')).toBe(true); expect(SHORT_RE.test('T')).toBe(false); expect(SHORT_RE.test('ABCDE')).toBe(false);
    const s: any = { money: 1000, club: { name: 'Eski FK', short: 'ESK' }, profileHist: [] }; const r = applyLocal(s, 'clubName', 'Yeni FK', 0, 'op1', 'yen'); expect(r.ok).toBe(true); expect(s.club.name).toBe('Yeni FK'); expect(s.club.short).toBe('YEN'); expect(s.money).toBe(1000);
    const pf = rd('web-app/src/game/profileFees.ts'); expect(pf).not.toMatch(/shortTag[^;]*(price|book)/); // etiket için ayrı ücret/defter satırı yok
    const s2: any = { money: 1000, club: { name: 'A FK', short: 'AAA' }, profileHist: [] }; applyLocal(s2, 'clubName', 'B FK', 0, 'op2', 'x!'); expect(s2.club.short).toBe('AAA'); // geçersiz etiket yok sayılır
  });
  it('oyuncu değişikliği de maç dakikasını kısa süre durdurur; penaltı/kırmızı/VAR duraklaması korunur', () => {
    expect(PAUSE_DEFAULT.sub).toBe(2000); expect(mergePause({}).sub).toBe(2000); expect(holdFor([{ type: 'sub' }])).toEqual({ ms: 2000, kind: 'sub' });
    expect(holdFor([{ type: 'penaltyAwarded' }])?.kind).toBe('penalty'); expect(holdFor([{ type: 'red' }])?.kind).toBe('red'); expect(msOf('sub')).toBe(2000);
  });
});
