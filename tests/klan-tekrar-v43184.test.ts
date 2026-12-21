import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const r = (p: string) => readFileSync(p, 'utf8');
describe('V4.3.184 klan tekrar/etiket/bildirim', () => {
  it('replay: oyun kulübü olmayan klan takımı çökmez (yedek tanım)', () => {
    const t = r('web-app/src/screens/replay.tsx');
    expect(t).toContain('const cdOf'); expect(t).not.toMatch(/G\.clubDef\(s, (r|rec)\.(home|away)\.id\)/);
  });
  it('klan tekrar kaydı gerçek klan etiketini (YLZ/ATN) ve rozeti taşır', () => {
    const t = r('web-app/src/screens/clanWars.tsx');
    expect(t).toContain('tagOf(hT'); expect(t).toContain('tagOf(aT'); expect(t).toContain('tags, crests });');
    expect(t).not.toContain("short: String(rp.home).slice(0, 3)");
  });
  it('maç sonu "Tamam" pop-up yok; rozet ve rapor butonu var', () => {
    expect(r('web-app/src/game/warBg.ts')).not.toContain('Klan maçı bitti');
    const w = r('web-app/src/screens/warLive.tsx'); expect(w).toContain('<Crest id={params.crests?.[0]}'); expect(w).toContain('Maç Raporu'); expect(w).toContain('setPitchLogos(h, a)');
  });
});
