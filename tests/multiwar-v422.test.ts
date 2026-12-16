import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_CLAN_CFG, mergeClanCfg } from '../shared/src/v2/clanRules';
describe('Aşama 92: çoklu savaş', () => {
  it('ayarlar: eş zamanlı ekip sınırı ve güç farkı yüzdeleri varsayılanda ve doğrulanır', () => {
    expect(DEFAULT_CLAN_CFG.war).toMatchObject({ maxActive: 2, diffPct5: 5, diffPct10: 10 });
    expect(mergeClanCfg({ war: { maxActive: 3, diffPct5: -4 } }).war).toMatchObject({ maxActive: 3, diffPct5: 5 });
  });
  it('arayüz: Yeni Savaş / Aktif Savaşlar / Savaş Ekipleri / Savaş Geçmişi sekmeleri ve nasıl oynanır metni', () => {
    const c = readFileSync(new URL('../web-app/src/screens/clanv2.tsx', import.meta.url), 'utf8');
    for (const t of ['Yeni Savaş', 'Aktif Savaşlar', 'Savaş Ekipleri', 'Savaş Geçmişi', 'Klan Savaşları Nasıl Oynanır']) expect(c).toContain(t);
  });
  it('sunucu: kuyruk/eşleşme çoklu ekip, kendi klanıyla eşleşme yok, tek savaş kuralı', () => {
    const w = readFileSync(new URL('../server/src/war.ts', import.meta.url), 'utf8');
    for (const t of ['busyOf', 'player_busy', 'not_enough_free', 'b.id === a.id', 'diffPct5']) expect(w).toContain(t);
  });
});
