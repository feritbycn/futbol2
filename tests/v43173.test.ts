import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf-8');
describe('V4.3.173', () => {
  it('klan sohbetinde engelle yok; yan listede bot rozeti sığmaz diye kaldırıldı', () => { const c = rd('web-app/src/screens/clanCenter.tsx'); expect(c).not.toMatch(/Engelle/); expect(c).not.toMatch(/<AiBadge \/>/); });
  it('haftalık sıralama iki sütun + başlıkta Bu Hafta/Geçen Hafta', () => { const g = rd('web-app/src/screens/globalRank.tsx'); expect(g).toMatch(/className="grk-list"/); expect(g).toMatch(/back right=\{subTabs\}/); expect(rd('web-app/src/styles.css')).toMatch(/\.grk-list\{display:grid;grid-template-columns:repeat\(2/); });
  it('SSV: sunucu birimi .env yoksa üretim birimine düşer; SSV günlüğü yönetici ucu var', () => { expect(rd('server/src/app.ts')).toMatch(/ca-app-pub-4446596500153010\/1309670944' \/\* V4\.3\.173/); const r = rd('server/src/clanRoutes.ts'); expect(r).toMatch(/\/ssv-log/); expect(r).toMatch(/ssvLog\.unshift/); });
  it('üst menü boyutları eski haline döndü (yalnız altın/elmas küçük)', () => { const c = rd('web-app/src/styles.css'); expect(c).toMatch(/V4\.3\.173: menü\/üst çubuk/); expect(c).not.toMatch(/\.thead h1\{font-size:17px/); });
});
import { it as it2, expect as ex2 } from 'vitest';
it2('savaş geçmişi sonuç bloğu rozet stilinden ayrıldı', () => { ex2(rd('web-app/src/styles.css')).toMatch(/\.cw-h \.cw-res\{display:block;height:auto/); });
