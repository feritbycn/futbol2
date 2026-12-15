import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as V from '../web-app/src/game/vdClient';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
describe('Aşama 22: takip listesi ve deep link (istemci)', () => {
  it('filtreler spec ile aynı; bağlılık = 100 − risk; durum renkleri (rakip turuncu, tercih kırmızı, hazır altın)', () => {
    expect(V.FILTERS.map((f) => f[1])).toEqual(['Tümü', 'Takip', 'Teklifler', 'Sözlü Anlaşma', 'Rakip Teklif', 'Transfer Hazır', 'Tamamlananlar']); expect(V.stayProb(17)).toBe(83); expect(V.stayProb(60)).toBe(40);
    expect(V.STATE_TXT.rival[2]).toBe('#ff9f43'); expect(V.STATE_TXT.chosen_other[2]).toBe('#ff6b6b'); expect(V.STATE_TXT.ready[2]).toBe('#ffd24a');
  });
  it('push dokunuşu doğrudan anlaşma ekranını açar (ana sayfa/pazar değil); ekran kayıtlı; gözlemcide ön anlaşma düğmesi dönem kapalıyken', () => {
    expect(rd('web-app/src/game/push.ts')).toContain("go('vdDeal', {"); expect(rd('web-app/src/App.tsx')).toContain('vdDeal: VdDeal'); const v = rd('web-app/src/screens/v34.tsx'); expect(v).toContain('Ön Anlaşma Yap'); expect(v).toContain("q.err === 'transfer.windowClosed'");
    const s = rd('web-app/src/screens/vdScreens.tsx'); for (const k of ['Başlangıç riski', 'Bağlı kalma olasılığı', 'Kalan reklam hakkı', 'Değerlendirmeye kalan', 'Görüşmeden çekil', 'bağlayıcı garanti yoktur', 'desteklenmiyor; ödül verilmez']) expect(s).toContain(k);
    expect(s).not.toMatch(/Math\.random/);
  });
});

describe('bildirim merkezi entegrasyonu', () => {
  it('vdDeal hem anlık bildirim (id) hem bildirim merkezi kaydı (deal) parametresini açar; sunucu izinli ekran listesinde', () => {
    const rdf = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
    expect(rdf('web-app/src/screens/vdScreens.tsx')).toContain('params?.id || params?.deal'); expect(rdf('server/src/app.ts')).toContain("'vdDeal', 'vdwatch'"); expect(rdf('web-app/src/screens/notifcenter.tsx')).toContain('params: n.params');
  });
});
