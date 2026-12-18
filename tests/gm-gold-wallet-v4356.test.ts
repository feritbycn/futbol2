import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { applyInbox } from '../web-app/src/game/gmInbox';

describe('V4.3.56 Global Pazar: Altın ve arayüz', () => {
  it('istemci: gold kayıtları üst çubuktaki Altın\'a işlenir (eksi/artı), alt sınır 0, hepsi ack edilir', () => {
    const s: any = { players: [], money: 1000 }; const r = applyInbox(s, { receive: [], remove: [], gold: [{ id: 'gold-1', amount: -400 }, { id: 'gold-2', amount: 250 }, { id: 'gold-3', amount: -99999 }] });
    expect(s.money).toBe(0); expect(r.ack).toEqual(['gold-1', 'gold-2', 'gold-3']);
    const t: any = { players: [], money: 1000 }; applyInbox(t, { receive: [], remove: [], gold: [{ id: 'g', amount: 500 }] }); expect(t.money).toBe(1500);
  });
  it('arayüz: Pazar cüzdanı ve "Sistem" etiketi yok; satın alma/teklif öncesi Altın eşitlenir', () => {
    const u = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); expect(u).not.toContain('Pazar cüzdanı'); expect(u).not.toContain("{L('Sistem', 'System')}"); expect(u).toContain('await syncNow()');
  });
  it('sunucu: sistem ilanlarında GEN 90+ üretilmez ve mevcutlar kaldırılır', () => {
    const g = readFileSync('server/src/gmarket.ts', 'utf8'); expect(g).toContain('Math.min(89, V2.pickOvr'); expect(g).toContain('Number(l.snap?.ovr) >= 90');
  });
});
