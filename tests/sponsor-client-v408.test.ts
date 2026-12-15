import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { leagueName, setLeagueOverride } from '@fi/shared';
import * as SP from '../web-app/src/game/sponsors';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const mk = (o: any): SP.SpItem => ({ id: 'a', sponsor: 'X Markası', company: 'X', logo: null, adImg: null, title: '', slots: ['league'], country: null, league: null, season: null, weight: 1, priority: 0, rotateSec: 0, presentText: null, slogan: null, presentSec: 2, endsAt: Date.now() + 1e6, ...o });
describe('Aşama 47–49 istemci', () => {
  it('lig görünen adı sponsorla değişir, sponsor bitince eski ad geri gelir; kimlik değişmez', () => {
    const lg = { id: 'M-TR-1', names: { tr: 'Türkiye Elit Ligi', en: 'Turkey Elite League' } } as any;
    SP.SP.items = [mk({})]; SP.applyNames(); expect(leagueName(lg, 'tr')).toBe('X Markası Türkiye Elit Ligi'); expect(lg.id).toBe('M-TR-1'); SP.SP.items = [mk({ endsAt: Date.now() - 1 })]; SP.applyNames(); expect(leagueName(lg, 'tr')).toBe('Türkiye Elit Ligi'); setLeagueOverride(null);
  });
  it('rotasyon: en yüksek öncelik kazanır; sponsor yoksa null', () => { SP.SP.items = [mk({ id: 'a', slots: ['homeBanner'], priority: 1 }), mk({ id: 'b', slots: ['homeBanner'], priority: 5 })]; expect(SP.pick('homeBanner')!.id).toBe('b'); expect(SP.pick('market')).toBeNull(); SP.SP.items = []; });
  it('arayüz: sponsor yoksa boş alan yok; sunum atlanır; ilk 10 maç korumasında gösterilmez; mutlak konumlu reklam şeridi yok', () => {
    const s = rd('web-app/src/ui/SponsorStrip.tsx'); expect(s).toContain('if (!it) return null'); expect(s).not.toContain('position: \'absolute\'');
    const i = rd('web-app/src/ui/SponsorIntro.tsx'); expect(i).toContain('protIndex'); expect(i).toContain('Atla'); expect(i).toContain('Math.min(3, Math.max(1'); const p = rd('web-app/src/screens/packOpen.tsx'); expect(p).toContain('SponsorIntro');
    for (const f of ['main', 'market', 'globalRank', 'match']) expect(rd(`web-app/src/screens/${f}.tsx`)).toContain('<SponsorStrip');
  });
});
