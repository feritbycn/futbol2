import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
import { applyInbox } from '../web-app/src/game/gmInbox';
import { buyCostOf } from '../web-app/src/game/gm';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
const others = () => { const out: string[] = []; for (let i = 0; i < 500 && out.length < 1; i++) { const u = `b${i}`; if (S.poolFor(u) !== S.poolFor('s1')) out.push(u); } return out; };
describe('V4.3.85 alış fiyatı kaydı ve gösterimi', () => {
  it('sunucu kutusu fiyatı taşır; istemci gmCost kaydeder; satılınca silinir; transfer alımı purchases ile de görünür', async () => {
    let t = 1_700_000_040_000; const st = new MemoryStore(); const g = new GlobalMarket(st as any, () => t, () => 0.5); g.strictCards = true; const [b] = others(); const p = rngp(75, 5); await st.kvPut('cardreg:'+p.id,{owner:'s1',legacy:false,card:p,hist:[]});
    await g.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 200_000, card: p, kind: 'fixed', hours: 24 } as any); t += 310_000; await g.earn(b, 1_000_000, 'f1');
    const it: any = ((await g.browse(b, { tab: 'sale' })) as any).items[0]; expect((await g.buy(b, it.id, it.price)).ok).toBe(true);
    const box: any = await g.inbox(b); expect(box.receive[0].price).toBe(it.price);
    const s: any = { players: [], purchases: {}, lineupIds: [], benchIds: [], formationId: '4-3-3' }; const r = applyInbox(s, box); expect(r.got).toBe(1); expect(buyCostOf(s, p.id)).toBe(it.price);
    s.purchases['z9'] = { cost: 123_000, value: 1 }; expect(buyCostOf(s, 'z9')).toBe(123_000); expect(buyCostOf(s, 'yok')).toBeUndefined();
    applyInbox(s, { receive: [], remove: [{ id: 'x', assetId: p.id }], gold: [] } as any); expect(buyCostOf(s, p.id)).toBeUndefined();
  });
  it('arayüz: Geçmiş sekmesi yok; alış fiyatı detay/satış/ilanlarım', () => {
    const v = readFileSync('web-app/src/screens/gmV2.tsx', 'utf8'); expect(v).not.toContain("['hist', 'Geçmiş'"); expect(v).toContain('<CostLine'); expect(v).toContain("L('Alış fiyatı', 'Bought for')"); expect(readFileSync('web-app/src/screens/main.tsx', 'utf8')).toContain("'Alış fiyatı'");
  });
});
