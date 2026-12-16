// KART GELİŞTİRME: fazla oyuncu kartları geliştirme puanına (XP) çevrilir, seçilen özellik grubuna harcanır.
// Saf fonksiyonlar: sunucu ve istemci aynı kodu kullanır. Taban GEN doğrudan artmaz; özellikler artar, ovr yeniden hesaplanır.
import type { AttrKey, Attrs, Player } from './types';
import { computeOvr } from './ratings';

export type UpgGroup = 'shot' | 'pace' | 'pass' | 'dribble' | 'defense' | 'physical' | 'reflex' | 'handling' | 'gkpos' | 'distr';
export const OUT_GROUPS: UpgGroup[] = ['shot', 'pace', 'pass', 'dribble', 'defense', 'physical'];
export const GK_GROUPS: UpgGroup[] = ['reflex', 'handling', 'gkpos', 'distr'];
export const GROUP_ATTRS: Record<UpgGroup, AttrKey[]> = {
  shot: ['finishing', 'shotPower', 'longShots'], pace: ['pace', 'acceleration'], pass: ['shortPass', 'longPass', 'vision', 'crossing'],
  dribble: ['dribbling', 'ballControl', 'agility'], defense: ['defending', 'marking', 'tackling'], physical: ['strength', 'stamina', 'balance'],
  reflex: ['reflexes', 'diving'], handling: ['handling', 'aerial'], gkpos: ['gkPositioning', 'penaltySaving'], distr: ['distribution'],
};
export const GROUP_TR: Record<UpgGroup, string> = { shot: 'Şut', pace: 'Hız', pass: 'Pas', dribble: 'Dribling', defense: 'Savunma', physical: 'Fizik', reflex: 'Refleks', handling: 'Top Tutma', gkpos: 'Kaleci Konumu', distr: 'Dağıtım' };
export const groupsFor = (pos: string): UpgGroup[] => (pos === 'GK' ? GK_GROUPS : OUT_GROUPS);

export interface UpgCfg {
  enabled: boolean; maxCards: number;
  xpByGen: { min: number; max: number; xp: number }[];
  xpBase: number; xpGrowth: number;      // bir puanın XP maliyeti = round(xpBase × (1 + xpGrowth × toplamPuan))
  goldBase: number; goldGrowth: number;  // altın maliyeti aynı biçimde
  perAttrMax: number; totalMax: number; attrCap: number;
}
export const UPG_DEFAULTS: UpgCfg = {
  enabled: true, maxCards: 10,
  xpByGen: [{ min: 40, max: 49, xp: 5 }, { min: 50, max: 59, xp: 10 }, { min: 60, max: 69, xp: 20 }, { min: 70, max: 79, xp: 40 }, { min: 80, max: 89, xp: 80 }, { min: 90, max: 99, xp: 160 }],
  xpBase: 20, xpGrowth: 0.1, goldBase: 1000, goldGrowth: 0.1, perAttrMax: 10, totalMax: 25, attrCap: 99,
};
const num = (v: any, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export function normCfg(o: any): UpgCfg {
  const d = UPG_DEFAULTS; o = o && typeof o === 'object' ? o : {};
  let xpByGen = d.xpByGen;
  if (Array.isArray(o.xpByGen) && o.xpByGen.length >= 1 && o.xpByGen.length <= 20 && o.xpByGen.every((r: any) => r && Number.isFinite(r.min) && Number.isFinite(r.max) && r.min <= r.max && Number.isFinite(r.xp) && r.xp >= 0)) xpByGen = o.xpByGen.map((r: any) => ({ min: Math.round(r.min), max: Math.round(r.max), xp: Math.round(r.xp) }));
  return { enabled: typeof o.enabled === 'boolean' ? o.enabled : d.enabled, maxCards: Math.round(num(o.maxCards, d.maxCards, 1, 50)), xpByGen,
    xpBase: num(o.xpBase, d.xpBase, 1, 100000), xpGrowth: num(o.xpGrowth, d.xpGrowth, 0, 10), goldBase: Math.round(num(o.goldBase, d.goldBase, 0, 1e9)), goldGrowth: num(o.goldGrowth, d.goldGrowth, 0, 10),
    perAttrMax: Math.round(num(o.perAttrMax, d.perAttrMax, 1, 50)), totalMax: Math.round(num(o.totalMax, d.totalMax, 1, 200)), attrCap: Math.round(num(o.attrCap, d.attrCap, 50, 99)) };
}
export const xpOfGen = (cfg: UpgCfg, gen: number) => cfg.xpByGen.find((r) => gen >= r.min && gen <= r.max)?.xp ?? 0;
export const xpOfCards = (cfg: UpgCfg, gens: number[]) => gens.reduce((a, g) => a + xpOfGen(cfg, Math.round(g)), 0);
export const pointXp = (cfg: UpgCfg, total: number) => Math.max(1, Math.round(cfg.xpBase * (1 + cfg.xpGrowth * total)));
export const pointGold = (cfg: UpgCfg, total: number) => Math.round(cfg.goldBase * (1 + cfg.goldGrowth * total));

export interface UpgState { xp: number; pts: Partial<Record<UpgGroup, number>>; total: number }
export const upgOf = (p: Pick<Player, 'upg'> | any): UpgState => ({ xp: Math.max(0, p?.upg?.xp || 0), pts: { ...(p?.upg?.pts || {}) }, total: Math.max(0, p?.upg?.total || 0) });
export const groupValue = (attrs: Attrs, g: UpgGroup) => Math.round(GROUP_ATTRS[g].reduce((a, k) => a + (attrs[k] ?? 0), 0) / GROUP_ATTRS[g].length);

/** Bir gruba eklenebilecek en fazla puan (sınırlara göre). */
export function capacity(p: Pick<Player, 'attrs' | 'upg'>, cfg: UpgCfg, g: UpgGroup): number {
  const u = upgOf(p); const byAttr = cfg.perAttrMax - (u.pts[g] || 0); const byTotal = cfg.totalMax - u.total;
  const byCap = Math.min(...GROUP_ATTRS[g].map((k) => cfg.attrCap - (p.attrs[k] ?? 0)));
  return Math.max(0, Math.min(byAttr, byTotal, byCap));
}
export interface UpgPlan { ok: boolean; err?: string; points: number; xpUsed: number; xpLeft: number; gold: number; before: number; after: number; ovrBefore: number; ovrAfter: number; attrs?: Attrs; upg?: UpgState }
/** pts kadar puanı grup üstüne uygular (saf; oyuncuyu değiştirmez). */
export function planUpgrade(p: Player, cfg: UpgCfg, g: UpgGroup, pts: number, materialXp: number): UpgPlan {
  const u = upgOf(p); const bad = (err: string): UpgPlan => ({ ok: false, err, points: 0, xpUsed: 0, xpLeft: u.xp + materialXp, gold: 0, before: groupValue(p.attrs, g), after: groupValue(p.attrs, g), ovrBefore: p.ovr, ovrAfter: p.ovr });
  if (!cfg.enabled) return bad('disabled'); if (!groupsFor(p.position).includes(g)) return bad('bad_group'); if (!Number.isInteger(pts) || pts < 1) return bad('bad_points');
  if (pts > capacity(p, cfg, g)) return bad('capacity');
  let xp = 0, gold = 0; for (let i = 0; i < pts; i++) { xp += pointXp(cfg, u.total + i); gold += pointGold(cfg, u.total + i); }
  if (xp > u.xp + materialXp) return bad('no_xp');
  const attrs = { ...p.attrs } as Attrs; for (const k of GROUP_ATTRS[g]) attrs[k] = Math.min(cfg.attrCap, (attrs[k] ?? 0) + pts);
  const nu: UpgState = { xp: u.xp + materialXp - xp, pts: { ...u.pts, [g]: (u.pts[g] || 0) + pts }, total: u.total + pts };
  return { ok: true, points: pts, xpUsed: xp, xpLeft: nu.xp, gold, before: groupValue(p.attrs, g), after: groupValue(attrs, g), ovrBefore: p.ovr, ovrAfter: computeOvr(attrs, p.position), attrs, upg: nu };
}
/** Eldeki XP ile alınabilecek en fazla puan. */
export function maxAffordable(p: Player, cfg: UpgCfg, g: UpgGroup, materialXp: number, goldHave = Infinity): number {
  const u = upgOf(p); const cap = capacity(p, cfg, g); let xp = u.xp + materialXp, gl = goldHave, n = 0;
  while (n < cap) { const cx = pointXp(cfg, u.total + n), cg = pointGold(cfg, u.total + n); if (xp < cx || gl < cg) break; xp -= cx; gl -= cg; n++; }
  return n;
}
/** İşlem dışı bırakılan kart nedenleri (istemci yan bilgisi). */
export const MATERIAL_BLOCK_TR: Record<string, string> = { locked: 'Kilitli', xi: 'İlk 11', bench: 'Yedek', loan: 'Kiralık', market: 'Pazarda', deal: 'Bekleyen transfer', war: 'Klan savaşı kadrosu', self: 'Hedef kart', match: 'Maçta' };
