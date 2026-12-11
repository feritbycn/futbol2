import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { mergeSeasonCfg, SEASON_DEFAULTS } from '../server/src/seasonCfg';
import { SC, applySeasonCfg } from '../web-app/src/game/seasonCfg';
import { milestone } from '../web-app/src/game/contractFlow';
describe('20/20 sezon ayarları', () => {
  it('sunucu doğrulaması: sınırlar, bozuk değer varsayılan, uyarı günleri azalan', () => {
    expect(mergeSeasonCfg(null)).toEqual(SEASON_DEFAULTS);
    const c = mergeSeasonCfg({ celebMs: 99999, newSeasonMs: 1, extraMinShare: 5, improvedMin: 'x', warnDays: [3, 5, 1], bulkSeasons: 9 });
    expect(c.celebMs).toBe(6000); expect(c.newSeasonMs).toBe(2000); expect(c.extraMinShare).toBe(0.9); expect(c.improvedMin).toBe(2); expect(c.warnDays).toEqual([10, 5, 1]); expect(c.bulkSeasons).toBe(3);
    expect(mergeSeasonCfg({ warnDays: [14, 7, 2] }).warnDays).toEqual([14, 7, 2]);
  });
  it('istemci: geçerli ayar uygulanır, geçersiz yok sayılır, uyarı aşamaları ayardan gelir', () => {
    applySeasonCfg({ celebMs: 4500, newSeasonMs: 99999, warnDays: [14, 7, 2] }); expect(SC.celebMs).toBe(4500); expect(SC.newSeasonMs).toBe(3000); expect(SC.warnDays).toEqual([14, 7, 2]);
    expect(milestone(14)).toBe(10); expect(milestone(7)).toBe(5); expect(milestone(2)).toBe(1); expect(milestone(15)).toBeNull();
    applySeasonCfg({ warnDays: [1, 5, 10] }); expect(SC.warnDays).toEqual([14, 7, 2]);
    applySeasonCfg({ celebMs: 5000, warnDays: [10, 5, 1] });
  });
  it('yönetim paneli ve sunucu bağlantıları mevcut; yazma yetkili uç noktaya bağlı', () => {
    const a = readFileSync(new URL('../admin-panel/index.html', import.meta.url), 'utf8'); expect(a).toContain("'/admin/season-cfg'"); expect(a).toContain("has('config.write')");
    const app = readFileSync(new URL('../server/src/app.ts', import.meta.url), 'utf8'); expect(app).toContain('registerSeasonCfg(app'); const sv = readFileSync(new URL('../server/src/seasonCfg.ts', import.meta.url), 'utf8'); expect(sv).toContain("'/admin/season-cfg', admin");
  });
});
