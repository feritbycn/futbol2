import { note } from './club';
import type { Player } from '@fi/shared';
import type { Save } from './state';
import * as G from './state';
import { api, getSess } from './online';
import { useStore } from './store';
import { listedMap } from './gmSync';

/** V4.3.44: Global Pazar teslimat senkronu. Sunucu kutusu: alıcıya KART teslimi, satıcıdan KALDIRMA emri. İdempotent uygulanır ve ack edilir. */
export const applyInbox = (s: Save, box: { receive: { id: string; assetId: string; card: Player; price?: number; at?: number }[]; remove: { id: string; assetId: string }[]; gold?: { id: string; amount: number }[] }): { got: number; gone: number; ack: string[] } => {
  let got = 0, gone = 0; const ack: string[] = [];
  /* V4.3.56: pazar işlemlerinin Altın farkı (alım/teklif = eksi, satış/iade = artı) üst çubuktaki Altın'a işlenir; ack'lenene kadar sunucuda kalır */
  const applied: Record<string, 1> = ((s as any).gmInboxApplied ||= {});
  for (const g of box.gold || []) {
    const a = Math.trunc(Number(g.amount)), k = 'gold:' + g.id;
    if (!applied[k] && Number.isSafeInteger(a) && a !== 0) {
      const before = Math.max(0, Math.floor(Number(s.money) || 0));
      s.money = Math.max(0, before + a); applied[k] = 1;
      if (s.leagueId && s.club) note(s, { cat: a > 0 ? 'sales' : 'transfers', amt: s.money - before, key: 'gm:' + g.id, note: 'global-market' });
    }
    ack.push(g.id);
  }
  for (const r of box.remove) { if (applied['remove:'+r.id]) { ack.push(r.id); continue; } applied['remove:'+r.id] = 1; const i = s.players.findIndex((p) => p.id === r.assetId); if (i >= 0) { s.players.splice(i, 1); delete (s.purchases || {})[r.assetId]; gone++; } delete ((s as any).gmCost || {})[r.assetId]; delete listedMap(s)[r.assetId]; ack.push(r.id); }
  for (const r of box.receive) { if (applied['receive:'+r.id]) { ack.push(r.id); continue; } if (r.card && r.card.id === r.assetId && !s.players.some((p) => p.id === r.assetId)) { const c = { ...r.card, fitness: 100, injury: null, suspension: 0, ...({ _src: 'normal_transfer' } as object) } as Player; s.players.push(c); got++; const pr = Math.trunc(Number(r.price)); if (Number.isFinite(pr) && pr > 0) ((s as any).gmCost ||= {})[r.assetId] = { price: pr, at: Number(r.at) || Date.now() }; /* V4.3.85: Pazar alış fiyatı (kart içinde değil; satıcının fiyatı alıcıya sızmaz) */ } if (r.card && r.card.id === r.assetId) { applied['receive:'+r.id] = 1; ack.push(r.id); } }
  if (gone || got) G.repairLineup(s); return { got, gone, ack };
};
let busy = false;
export async function syncGmInbox(): Promise<void> {
  if (busy || !getSess()) return; busy = true;
  try {
    const r = await api('GET', '/api/gm/inbox'); const box: any = r.data; if (!r.ok || !box || (!box.receive?.length && !box.remove?.length && !box.gold?.length)) return;
    let ack: string[] = []; useStore.getState().mutate((x: Save) => { ack = applyInbox(x, box).ack; });
    const saved = useStore.getState().save; if (!saved || !G.persist(saved, true).ok) return;
    if (ack.length) await api('POST', '/api/gm/inbox/ack', { ids: ack });
    { const gg = (box.gold || []).reduce((a: number, g: any) => a + Math.max(0, Math.trunc(Number(g.amount)) || 0), 0); if (gg > 0) void import('./goldFx').then((m) => m.announceCredit(gg, 0, 'Pazar', String(box.gold[0]?.id || Date.now()))).catch(() => undefined); } /* V4.3.96 */
  } catch { /* ağ hatası: sonraki turda yeniden denenir; kayıt değişmedi */ } finally { busy = false; }
}
