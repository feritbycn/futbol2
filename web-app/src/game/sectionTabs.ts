// V3/9: yönetim merkezlerinin kardeş ekranları arasında sekme çubuğu (ekranlar silinmeden tek merkez gibi gezilir).
export const SECTION_GROUPS: Record<string, string[]> = {
  'Antrenman Merkezi': ['training', 'development', 'fitness'],
  'Teknik Direktör Merkezi': ['coachHub', 'autotd', 'assistant', 'packs'],
  'Sağlık ve Disiplin': ['health', 'discipline', 'fdk', 'emergency'],
  'Taktikler': ['tactics', 'formations', 'templates'],
  'Kariyer Pazarı': ['worldMarket', 'transfer', 'loans', 'watchlist'],
  'Kadro ve görevler': ['locker', 'cards', 'officialSquad'],
};
export function sectionOf(route: string): { name: string; routes: string[] } | null {
  for (const [name, routes] of Object.entries(SECTION_GROUPS)) if (routes.includes(route)) return { name, routes };
  return null;
}
