import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { toastFromEvent } from '../web-app/src/game/matchToasts';
describe('V4.3.88 arka planda maç sesleri', () => {
  const c = { mySide: 'home' as const, home: 'A', away: 'B', tr: true };
  it('bildirim olay türünü (snd) taşır: gol, yenilen gol, kırmızı, penaltı', () => {
    expect(toastFromEvent({ key: 'k1', type: 'goal', side: 'home', minute: 10, score: [1, 0] } as any, c, 'detailed')!.snd).toBe('goal');
    expect(toastFromEvent({ key: 'k2', type: 'goal', side: 'away', minute: 11, score: [1, 1] } as any, c, 'detailed')!.snd).toBe('goal');
    expect(toastFromEvent({ key: 'k3', type: 'red', side: 'home', minute: 50 } as any, c, 'important')!.snd).toBe('red');
    expect(toastFromEvent({ key: 'k4', type: 'penaltySaved', side: 'home', minute: 60 } as any, c, 'detailed')!.snd).toBe('penaltySaved');
  });
  it('MatchToast: canlı ekranda çift ses yok, diğer ekranlarda gol/kart sesi çalar', () => {
    const s = readFileSync('web-app/src/ui/MatchToast.tsx', 'utf8'); expect(s).toContain("screenNow !== 'live'"); expect(s).toContain("'goal', 'penaltyScored'"); expect(s).toContain('setSfxEnabled(!!st.sound)');
  });
});
