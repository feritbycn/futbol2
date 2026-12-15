import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('Aşama 41–42: profil sadeleştirme ve ücretli onay', () => {
  it('Tuttuğum Takım ve profil logosu arayüzden kalktı; kulüp logosu kullanılıyor', () => {
    const p = rd('web-app/src/screens/profile.tsx'); expect(p).not.toMatch(/FavCard|favTeam/); expect(p).not.toContain('k="avatar"'); expect(p).toContain('<Emblem club={s.club}');
    expect(existsSync(new URL('../web-app/src/screens/favTeam.tsx', import.meta.url))).toBe(false); expect(rd('web-app/src/game/routeMap.ts')).not.toContain('favTeam'); expect(rd('web-app/src/screens/liveScore.tsx')).not.toContain('favTeam');
    const sp = rd('web-app/src/ui/SplashRank.tsx'); expect(sp).toContain('L:${save.club.logo}');
  });
  it('onay penceresi dolar ücretini, bakiyeyi ve işlem sonrası bakiyeyi gösterir; Vazgeç ve Öde butonları; çift tıklama korumalı', () => {
    const p = rd('web-app/src/screens/profile.tsx'); expect(p).toContain('Öde ve Değiştir'); expect(p).toContain('düşülecektir. İşlemi onaylıyor musun?'); expect(p).toContain('Vazgeç'); expect(p).toContain('İşlem sonrası'); expect(p).toContain('disabled={!canGo'); expect(p).toContain('setBusy(true)'); expect(p).not.toMatch(/altın düşüldü/);
  });
  it('varsayılan ücretler: simge $25.000, kulüp adı $100.000 (panelden değişir)', async () => { const m = await import('../server/src/profileCfg'); expect(m.DEFAULT_PRICES.teamLogo).toBe(25_000); expect(m.DEFAULT_PRICES.clubName).toBe(100_000); });
});
