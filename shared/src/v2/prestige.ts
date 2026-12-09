// Şartname 16–17: Prestij kademeleri ve camia (taraftar) unvanları.
export const PRESTIGE_TIERS: { min: number; id: string; name: string }[] = [
  { min: 100, id: 'world', name: 'Dünya Markası' }, { min: 90, id: 'legendary', name: 'Efsanevi' }, { min: 75, id: 'elite', name: 'Elit' },
  { min: 60, id: 'respected', name: 'Saygın' }, { min: 40, id: 'known', name: 'Tanınmış' }, { min: 20, id: 'rising', name: 'Yükselen' }, { min: 0, id: 'local', name: 'Yerel' },
];
export const clampPrestige = (p: number) => (Number.isFinite(p) ? Math.max(0, Math.min(100, Math.round(p * 100) / 100)) : 0);
export function prestigeTier(p: number) { const v = clampPrestige(p); return PRESTIGE_TIERS.find((t) => v >= t.min)!; }

export const FAN_TITLES: { min: number; id: string; name: string }[] = [
  { min: 10_000_000, id: 'legend', name: 'Efsanevi Camia' }, { min: 5_000_000, id: 'global', name: 'Küresel İmparatorluk' }, { min: 1_000_000, id: 'worldGiant', name: 'Dünya Devi' },
  { min: 500_000, id: 'giant', name: 'Dev Camia' }, { min: 250_000, id: 'big', name: 'Büyük Camia' }, { min: 100_000, id: 'national', name: 'Ulusal Güç' },
  { min: 25_000, id: 'regional', name: 'Bölgesel Güç' }, { min: 5_000, id: 'city', name: 'Şehrin Takımı' }, { min: 1_000, id: 'rising', name: 'Yükselen Tribün' }, { min: 0, id: 'local', name: 'Yerel Topluluk' },
];
export function fanTitle(fans: number) { const v = Number.isFinite(fans) ? Math.max(0, Math.floor(fans)) : 0; return FAN_TITLES.find((t) => v >= t.min)!; }
