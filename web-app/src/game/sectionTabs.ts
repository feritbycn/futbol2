// V3/9: yönetim merkezlerinin kardeş ekranları arasında sekme çubuğu (ekranlar silinmeden tek merkez gibi gezilir).
export const SECTION_GROUPS: Record<string, string[]> = {
  'Antrenman Merkezi': ['training', 'development', 'fitness'],
  'Teknik Direktör Merkezi': ['coachHub', 'autotd', 'assistant', 'packs'],
  'Sağlık ve Disiplin': ['health', 'discipline', 'fdk', 'emergency'],
  'Taktikler': ['tactics', 'formations', 'templates'],
  'Başarılar': ['teamProfile', 'cupMuseum', 'achievements'],
  'Maçlar': ['fixtures', 'league', 'cups', 'matches', 'oppAnalysis', 'calendar'],
  'Kariyer Pazarı': ['worldMarket', 'transfer', 'loans', 'watchlist'],
  'Kadro ve görevler': ['locker', 'cards', 'officialSquad'],
};
export function sectionOf(route: string): { name: string; routes: string[] } | null {
  for (const [name, routes] of Object.entries(SECTION_GROUPS)) if (routes.includes(route)) return { name, routes };
  return null;
}
/** Etiketi translation anahtarı olmayan sekmeler. */
export const TAB_LABEL: Record<string, [string, string]> = { calendar: ['Kariyer Takvimi', 'Career Calendar'], teamProfile: ['Takım profili', 'Team profile'], cupMuseum: ['Kupa müzesi', 'Trophy museum'], achievements: ['Başarılar', 'Achievements'], fixtures: ['Fikstür', 'Fixtures'], league: ['Puan Durumu', 'Standings'], cups: ['Kupalar', 'Cups'], matches: ['Maç Geçmişi', 'Match history'], oppAnalysis: ['Analiz', 'Analysis'], skorx: ['SkorX', 'SkorX'] };
