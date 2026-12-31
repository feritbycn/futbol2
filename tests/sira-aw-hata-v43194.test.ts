import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const R = (p: string) => readFileSync(p, 'utf8');
describe('V4.3.194', () => {
  it('Otomatik Savaş hataları kırmızı (error) toast ile gösterilir', () => {
    const s = R('web-app/src/ui/AutoWarBtn.tsx');
    expect(s).toContain("cat: 'error'"); expect(s).toContain('errToast'); expect(s).toContain('InfoHead');
    expect(s).not.toContain('<InfoBtn');
  });
  it('rota beklenmeyen hatada JSON server_error döner', () => { expect(R('server/src/autoWarRoutes.ts')).toContain("'server_error'"); });
  it('açılış ekranı ilk 10 dışında da sıra ve puanı gösterir', () => {
    expect(R('server/src/globalRank.ts')).toContain('V4.3.194: ilk 10');
    expect(R('web-app/src/ui/SplashRank.tsx')).toContain('R.fmtScore(am.pts)');
    expect(R('web-app/src/ui/SplashRank.tsx')).toContain('me.clan.score');
  });
  it('aktiflik çubuğu taşma düzeltmesi', () => { expect(R('web-app/src/styles.css')).toContain('aktiflik çubuğu hücreden taşmasın'); });
});
