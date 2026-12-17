import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
import { poolFor, GM, eligibility, nearestValid, refValue } from '@fi/shared';
import { mkSave } from './simlib';
import * as GS0 from '../web-app/src/game/state'; void GS0;
import { applyInbox } from '../web-app/src/game/gmInbox';
import { isListed, markListed } from '../web-app/src/game/gmSync';
const snap = { name: 'X', ovr: 75, age: 24, potential: 80, seasonsLeft: 2, position: 'ST', nationality: 'TR', gender: 'M' as const };
const card = (id: string) => ({ id, name: snap.name, ovr: snap.ovr, position: snap.position, portrait: 'p', stars: 3, level: 2 });
function mk() { let t = 1_700_000_000_000; const g = new GlobalMarket(new MemoryStore() as any, () => t, () => 0.5); return { g, adv: (ms: number) => { t += ms; } }; }
const other = (not: string[] = []) => { for (let i = 0; i < 500; i++) { const u = `b${i}`; if (poolFor(u) !== poolFor('s1') && !not.includes(u)) return u; } throw new Error('x'); };
const same = () => { for (let i = 0; i < 500; i++) { const u = `c${i}`; if (poolFor(u) === poolFor('s1')) return u; } throw new Error('x'); };
const price = () => nearestValid(refValue(snap)).down;
const L = (g: GlobalMarket, id = 'a1', uid = 's1') => g.list(uid, { assetId: id, source: 'academy', snap, price: price(), card: card(id) } as any);
const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');

describe('V4.3.44 Global Pazar', () => {
  it('paket kaynaklı kartlar uygun; gelişim satın alımı/kiralık/bilinmeyen engelli', () => {
    for (const s of ['paid_pack', 'paid_guaranteed', 'free_pack', 'normal_transfer', 'academy']) expect(eligibility(s as any), s).toBe('eligible');
    expect(eligibility('paid_dev' as any)).toBe('career_bound'); expect(eligibility(undefined as any)).toBe('review');
  });
  it('iptal/fiyat düzenleme sunucuda yok; rota 410', () => {
    const { g } = mk(); expect((g as any).cancel).toBeUndefined(); expect((g as any).edit).toBeUndefined();
    const app = read('../server/src/app.ts'); expect(app).toMatch(/\/api\/gm\/cancel[\s\S]{0,160}410/);
  });
  it('tutarsız/eksik kart reddedilir', async () => {
    const { g } = mk(); expect((await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: price() } as any)).err).toBe('bad_card');
    expect((await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: price(), card: { ...card('a1'), ovr: 99 } } as any)).err).toBe('bad_card');
  });
  it('ilan: anında İlanlarım\'da beklemede; çift ilan yok; süre dolunca kilit açılır ve yeni fiyatla tekrar ilan edilir', async () => {
    const { g, adv } = mk(); const r = await L(g); expect(r.ok).toBe(true);
    const m = await g.mine('s1'); expect(m.length).toBe(1); expect(m[0].status).toBe('waiting'); expect(await g.isLocked('a1')).toBe(true);
    expect((await L(g)).err).toBe('locked');
    adv(GM.listingMs + GM.delayMaxMs + 1000); expect(await g.isLocked('a1')).toBe(false); expect((await g.mine('s1'))[0].status).toBe('expired');
    const r2 = await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: nearestValid(price() * 0.9).down, card: card('a1') } as any); expect(r2.ok).toBe(true);
  });
  it('görünürlük: satıcı havuzu dışındaki alıcı yayından sonra görür; kendi ilanını/aynı havuz alamaz; satıcı kimliği sızmaz', async () => {
    const { g, adv } = mk(); const r = await L(g); const b = other(); const c = same();
    expect((await g.browse(b, {})).total).toBe(0); adv(GM.delayMaxMs + GM.refreshMs + 60_000);
    expect((await g.browse(b, {})).total).toBe(1); expect((await g.browse(c, {})).total).toBe(0); expect((await g.browse('s1', {})).total).toBe(0);
    await g.earn('s1', 9_000_000, 'k0'); expect((await g.buy('s1', r.listing!.id)).err).toBe('own_listing');
    await g.earn(c, 9_000_000, 'k1'); expect((await g.buy(c, r.listing!.id)).ok).toBe(false);
    expect(JSON.stringify(await g.browse(b, {}))).not.toMatch(/s1|sellerId/);
  });
  it('atomik satış: alıcıya kart, satıcıdan kaldırma; ack idempotent; çift teslim yok', async () => {
    const { g, adv } = mk(); const r = await L(g); const b = other(); adv(GM.delayMaxMs + GM.refreshMs + 60_000); await g.earn(b, 9_000_000, 'k2');
    expect((await g.buy(b, r.listing!.id)).ok).toBe(true); expect((await g.buy(b, r.listing!.id)).ok).toBe(false);
    const ib = await g.inbox(b); const is = await g.inbox('s1'); expect(ib.receive.length).toBe(1); expect(ib.receive[0].card.id).toBe('a1'); expect(is.remove.length).toBe(1); expect(ib.remove.length).toBe(0);
    expect(await g.ack(b, ib.receive.map((x) => x.id))).toBe(1); expect(await g.ack(b, ib.receive.map((x) => x.id))).toBe(0); expect((await g.inbox(b)).receive.length).toBe(0);
    expect((await g.mine('s1'))[0].status).toBe('sold');
  });
  it('istemci: applyInbox satıcıdan çıkarır, alıcıya ekler, iki kez uygulanınca çoğalmaz; isListed koruması', () => {
    const s: any = mkSave('M-TR-1'); const gone = s.players[0]; const box: any = { receive: [], remove: [{ id: 'k1', assetId: gone.id }] }; const n0 = s.players.length;
    applyInbox(s, box); applyInbox(s, box); expect(s.players.length).toBe(n0 - 1); expect(s.players.some((p: any) => p.id === gone.id)).toBe(false);
    const b: any = mkSave('M-TR-1'); b.players = b.players.filter((p: any) => p.id !== gone.id); const rb: any = { receive: [{ id: 'k2', assetId: gone.id, card: gone }], remove: [] }; const m0 = b.players.length; applyInbox(b, rb); applyInbox(b, rb); expect(b.players.length).toBe(m0 + 1); expect(b.players.filter((p: any) => p.id === gone.id).length).toBe(1);
    const t: any = { players: [] }; markListed(t, 'q', Date.now() + 5000); expect(isListed(t, 'q')).toBe(true); expect(isListed(t, 'q', Date.now() + 9000)).toBe(false);
  });
  it('arayüz: iptal/düzenle yok, onay metni ve düğmeler, Altın dışı para birimi yok', () => {
    const ui = read('../web-app/src/screens/gmarket.tsx'); expect(ui).not.toMatch(/Fiyatı Düzenle|İlanı Kaldır|gm\/cancel/);
    expect(ui).toContain('Futbolcunuzu satışa çıkardıktan sonra ilan fiyatını değiştiremez veya ilanı geri çekemezsiniz. Satış gerçekleşene ya da ilan süresi dolana kadar beklemeniz gerekmektedir.');
    expect(ui).toMatch(/Satışa Çıkar/); expect(ui).toMatch(/Vazgeç/); expect(ui).not.toMatch(/₺|€|\bTL\b|USD|EUR|\$\s?\d|\(\$\)/); expect(ui).not.toMatch(/confirm\(/);
    expect(read('../web-app/src/styles.css')).toMatch(/\.gm-grid/);
  });
});
