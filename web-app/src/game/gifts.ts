/** V4.3.244 — Yönetim hediyeleri (istemci). Hak sunucudadır; ödül yalnız sunucu "alındı" dedikten sonra kayda işlenir.
 *  Kayıp yok: istekten ÖNCE işlem kimliği (op) kayda yazılır; yanıt yolda kaybolursa aynı op ile yeniden sorulur. Çift yok: işlenen hediye kimliği kayıtta tutulur. */
import { create } from 'zustand';
import { CARD_STORE_MAX, createRng, generatePlayer, type PackType, type Player } from '@fi/shared';
import * as G from './state';
import * as C from './club';
import * as D from './discipline';
import * as P from './packs';
import { hintGain } from './earnLog';
import { api, getSess } from './online';
import { useStore } from './store';
import * as NL from './notifLog';

export interface GCard { name: string; position: string; gen: number; age: number; gender: 'M' | 'F'; nat?: string }
export interface GRw { type: 'money' | 'diamonds' | 'xp' | 'pack' | 'product' | 'player'; amount: number; pack?: PackType; product?: string; card?: GCard }
export interface Gift { id: string; title: string; desc: string; rewards: GRw[]; at: number; exp: number; seed: string; st: 'wait' | 'claimed'; claimedAt?: number; /** V4.3.261: Online Arena haftalık ödülü */ arena?: { rank: number; wk: number } }
interface St { waiting: Gift[]; claimed: Gift[]; later: Record<string, 1>; loaded: boolean }
export const useGifts = create<St>(() => ({ waiting: [], claimed: [], later: {}, loaded: false }));
/** Ertelenen hediye kaybolmaz; bu oturumda pencere yeniden açılmaz, Hediyeler bölümünde bekler. */
export const later = (id: string) => useGifts.setState((s) => ({ later: { ...s.later, [id]: 1 } }));
export const nextGift = (s: St) => s.waiting.find((g) => !s.later[g.id]) || null;
interface Mem { ops: Record<string, string>; done: Record<string, number> }
const mem = (s: G.Save): Mem => ((s as any).gifts ||= { ops: {}, done: {} });

/** Yöneticinin belirlediği futbolcu: aynı hediye her zaman aynı kartı üretir. */
export function cardOf(g: Pick<Gift, 'id' | 'seed'>, c: GCard, i = 0): Player {
  const p = generatePlayer(createRng(`gcard:${g.seed}:${i}`), { gender: c.gender, ovr: c.gen, position: c.position as any, age: c.age, nationality: c.nat, index: 900 + i, seedKey: `${g.id}-${i}` });
  p.id = `GP-${g.id}-${i}`; p.name = c.name; if ('shortName' in p) (p as any).shortName = c.name.split(' ').slice(-1)[0]; p.form = Math.max(p.form, 60); (p as any)._src = 'free_pack'; (p as any)._ovr0 = p.ovr; p.contract = { ...p.contract, seasonsLeft: Math.max(2, p.contract.seasonsLeft) }; return p;
}
/** Ödülleri kayda işler (hediye başına bir kez). Para defterde "Yönetim hediyesi" satırıdır. Paketler envantere girer; içerik mevcut paket sistemiyle açılışta belirlenir. */
export function applyGift(s: G.Save, g: Gift): { ok: boolean; packs: string[] } {
  const m = mem(s); if (m.done[g.id]) return { ok: false, packs: [] }; const packs: string[] = []; let n = 0; let dia = 0;
  g.rewards.forEach((r, i) => { const a = Math.max(1, Math.floor(r.amount || 1));
    if (r.type === 'money') C.book(s, { cat: g.arena ? 'other' : 'adminGift', amt: a, key: `gift:${g.id}:${i}`, note: g.title.slice(0, 40) } as any); else if (r.type === 'diamonds') { s.diamonds += a; dia += a; } else if (r.type === 'xp') G.addXp(s, a);
    else if (r.type === 'product') { const inv: any = D.disc(s).inv; inv[r.product!] = (inv[r.product!] || 0) + a; } else if (r.type === 'player' && r.card) { const p = cardOf(g, r.card, i); if (!s.players.some((x) => x.id === p.id)) s.players.push(p); }
    else if (r.type === 'pack') for (let k = 0; k < a; k++) packs.push(P.grantGiftPack(s, r.pack!, { gift: g.id, n: n++, seed: g.seed }, g.arena ? 'Online Arena haftalık ödülü' : undefined).id); });
  if (dia) hintGain(g.arena ? 'shown' : 'adminGift', 0, dia); m.done[g.id] = Date.now(); delete m.ops[g.id]; const ks = Object.keys(m.done); if (ks.length > 400) delete m.done[ks[0]]; return { ok: true, packs };
}
const saveNow = async () => { const sv = useStore.getState().save as G.Save | null; if (sv) { G.persist(sv, true); const { syncNow } = await import('./adminSync'); void syncNow().catch(() => undefined); } };
const mut = <T,>(f: (x: G.Save) => T): T => useStore.getState().mutate(f as any) as unknown as T;
export type ClaimRes = { ok: true; packs: string[] } | { ok: false; err: string };
let busy = false;
/** Gösterilen ödül penceresini kapatır (alınmış ödül listeden düşer). */
export const dismiss = (id: string) => useGifts.setState((q) => ({ waiting: q.waiting.filter((x) => x.id !== id) }));
/** keep: ödül ekranı alındıktan sonra da sonucu göstersin diye bekleyen listede tutulur; ekran `dismiss` ile kapatır. */
export async function claim(g: Gift, keep = false): Promise<ClaimRes> {
  if (busy) return { ok: false, err: 'busy' }; const s = useStore.getState().save as G.Save | null; if (!s || !getSess()) return { ok: false, err: 'offline' };
  const cards = g.rewards.filter((r) => r.type === 'player').length; if (cards && s.players.length + cards > CARD_STORE_MAX) return { ok: false, err: 'store_full' };
  busy = true; try {
    let op = mem(s).ops[g.id]; if (!op || !/^[\w.-]{8,60}$/.test(op)) { op = `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`; const o = op; mut((x) => { mem(x).ops[g.id] = o; }); G.persist(useStore.getState().save as G.Save, true); }
    const r = await api<any>('POST', '/api/gifts/claim', { id: g.id, op }); if (!r.ok) { const e = r.data?.error || 'offline'; if (['already_claimed', 'cancelled', 'expired', 'unknown'].includes(e)) { mut((x) => { delete mem(x).ops[g.id]; }); useGifts.setState((q) => ({ waiting: q.waiting.filter((x) => x.id !== g.id) })); } return { ok: false, err: e }; }
    const got = (r.data.gift || g) as Gift; const a = mut((x) => applyGift(x, got)); await saveNow(); useGifts.setState((q) => ({ waiting: keep ? q.waiting : q.waiting.filter((x) => x.id !== g.id), claimed: [{ ...got, st: 'claimed' as const }, ...q.claimed.filter((x) => x.id !== g.id)] })); return { ok: true, packs: a.packs };
  } finally { busy = false; }
}
let loading = false;
export async function loadGifts(): Promise<void> {
  const s = useStore.getState().save as G.Save | null; if (loading || !s || !getSess()) return; loading = true;
  try { const r = await api<any>('GET', '/api/gifts'); if (!r.ok || !Array.isArray(r.data?.waiting)) return; const W: Gift[] = r.data.waiting, Cl: Gift[] = r.data.claimed || [];
    /* yarım kalan alma: sunucu vermiş ama kayda işlenmemiş (yanıt kaybolmuş) hediyeler aynı işlem kimliğiyle tamamlanır */
    for (const [id, op] of Object.entries(mem(s).ops)) { const g = Cl.find((x) => x.id === id); if (!g) continue; const q = await api<any>('POST', '/api/gifts/claim', { id, op }); if (q.ok) { mut((x) => applyGift(x, q.data.gift)); await saveNow(); } else if (q.data?.error === 'already_claimed') mut((x) => { delete mem(x).ops[id]; }); }
    useGifts.setState((q) => ({ waiting: [...W, ...q.waiting.filter((x) => x.arena && Cl.some((c) => c.id === x.id) && !W.some((w) => w.id === x.id))], claimed: Cl, loaded: true }));
    const fresh = W.filter((g) => !(((s as any).nlog || []) as any[]).some((x) => x?.id === `giftw:${g.id}`)); if (fresh.length) mut((x) => { for (const g of fresh) NL.addEntry(x, { id: `giftw:${g.id}`, cat: 'system', icon: 'bell', title: g.arena ? 'Arena haftalık ödülün hazır!' : 'Yönetimden hediye!', body: g.title, go: 'giftCode' }); });
  } finally { loading = false; }
}
/** Paket açıldı bilgisi (yalnız rapor). */
export const noteOpened = (pk?: { gift?: string; n?: number }) => { if (pk?.gift && !pk.gift.startsWith('sc-') && getSess()) void api('POST', '/api/gifts/opened', { id: pk.gift, n: pk.n ?? 0 }).catch(() => undefined); };
