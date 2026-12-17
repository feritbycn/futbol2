import './gmcardpatch';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { sectionOf } from '../web-app/src/game/sectionTabs';
const gm = readFileSync(new URL('../web-app/src/screens/gmarket.tsx', import.meta.url), 'utf8');
const mp = readFileSync(new URL('../web-app/src/ui/MarketPicker.tsx', import.meta.url), 'utf8');
describe('V3 Aşama 10: Transfer Pazarı birleşimi', () => {
  it('Online Pazar sekmeleri: Satılık, Tekliflerim, İlanlarım, Geçmiş; teklif sistemi sahte aktif değil', () => {
    for (const k of ['Satılık', 'Tekliflerim', 'İlanlarım', 'Geçmiş']) expect(gm).toContain(k);
    expect(gm).toContain('şu an kapalı'); expect(gm).toContain('/api/gm/ledger');
  });
  it('Kariyer Pazarı sekmeleri tek grup (Ara/Kulüpler/Serbest, Kiralık, Takip)', () => { expect(sectionOf('worldMarket')!.routes).toEqual(expect.arrayContaining(['transfer', 'loans', 'watchlist'])); });
  it('popup: iki görsel kart, gerçek durum, kapatma', () => { expect(mp).toContain('online_pazar.webp'); expect(mp).toContain('kariyer_pazari.webp'); expect(mp).toContain('checkOnline'); expect(mp).toContain('mkp-x'); });
});
