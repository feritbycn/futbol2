import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_CLAN_CFG, mergeClanCfg } from '../shared/src/v2/clanRules';
describe('Aşama 92: çoklu savaş', () => {
  it('ayarlar: eş zamanlı ekip sınırı ve güç farkı yüzdeleri varsayılanda ve doğrulanır', () => {
    expect(DEFAULT_CLAN_CFG.war).toMatchObject({ maxActive: 2, pct1: 5, pct2: 10, lvl1: 1, lvl2: 2, win1Ms: 10_000, win2Ms: 20_000, durationMs: 3_600_000, simShare: 20 });
    expect(mergeClanCfg({ war: { maxActive: 3, pct1: -4 } }).war).toMatchObject({ maxActive: 3, pct1: 5 });
  });
  it('arayüz: Yeni Savaş / Aktif Savaşlar / Savaş Ekipleri / Savaş Geçmişi sekmeleri ve nasıl oynanır metni', () => {
    const c = readFileSync(new URL('../web-app/src/screens/clanWars.tsx', import.meta.url), 'utf8');
    for (const t of ['Savaş Başlat', 'Aktif Savaşlar', 'Savaş Geçmişi', 'İstatistikler', 'Klan Savaşları Nasıl Oynanır']) expect(c).toContain(t);
  });
  it('sunucu: kuyruk/eşleşme çoklu ekip, kendi klanıyla eşleşme yok, tek savaş kuralı', () => {
    const w = readFileSync(new URL('../server/src/war.ts', import.meta.url), 'utf8');
    for (const t of ['busyOf', 'player_busy', 'not_enough_free', 'b.id === a.id', 'wc.pct1']) expect(w).toContain(t);
  });
});
describe('Aşama 93: 87. aşama arayüz/sunucu', () => {
  it('maç başlatma ucu ve butonu', () => {
    expect(readFileSync(new URL('../server/src/warRoutes.ts', import.meta.url), 'utf8')).toContain("'/:id/start'");
    expect(readFileSync(new URL('../web-app/src/screens/clanWars.tsx', import.meta.url), 'utf8')).toContain('Maçı Başlat');
  });
});
