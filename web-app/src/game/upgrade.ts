// KART GELİŞTİRME (istemci): ayar senkronu, malzeme uygunluğu, atomik uygulama. Kural hesabı @fi/shared'de; sunucu aynı kuralla doğrular.
import { UPG_DEFAULTS, normCfg, planUpgrade, xpOfGen, upgOf, marketValue, computeOvr, type UpgCfg, type UpgGroup, type Player } from '@fi/shared';
import type { Save } from './state';
import { api } from './online';

export const UPG: { cfg: UpgCfg } = { cfg: { ...UPG_DEFAULTS } };
export async function syncUpgCfg() { try { const r = await api('GET', '/api/upg/cfg'); if (r.ok && (r.data as any)?.cfg) UPG.cfg = normCfg((r.data as any).cfg); } catch { /* yerel varsayılan */ } }

const busyIds = (s: Save) => ({ xi: new Set(s.lineupIds), bench: new Set(s.benchIds) });
/** Malzeme olamayacak kartın nedeni (null = uygun). listed: pazarda/bekleyen işlemdeki kart kimlikleri. */
export function blockReason(s: Save, p: Player, targetId: string, listed: Set<string>): string | null {
  const a = p as any; const b = busyIds(s);
  if (p.id === targetId) return 'self'; if (p.locked) return 'locked'; if (b.xi.has(p.id)) return 'xi'; if (b.bench.has(p.id)) return 'bench';
  if (a._loanedOut || a._loanId || a._loanLeft != null) return 'loan'; if (listed.has(p.id)) return 'market';
  return null;
}
export async function listedIds(): Promise<Set<string>> {
  const out = new Set<string>(); try { const r = await api('GET', '/api/gm/mine'); const items = (r.data as any)?.items || []; for (const l of items) if (['checking', 'waiting', 'active'].includes(l.status)) out.add(String(l.assetId)); } catch { /* çevrimdışı */ } return out;
}
export const opId = () => 'U' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export interface UpgResult { ok: boolean; err?: string; gold?: number; before?: number; after?: number; ovrBefore?: number; ovrAfter?: number; used?: number }
/** Doğrula → sunucuya işle (tekil opId) → tek adımda uygula. Herhangi bir hata kartı/altını kaybettirmez. */
export async function runUpgrade(getSave: () => Save, mut: (f: (s: Save) => any) => any, targetId: string, matIds: string[], group: UpgGroup, pts: number): Promise<UpgResult> {
  const cfg = UPG.cfg; const s = getSave(); const t = s.players.find((x) => x.id === targetId); if (!t) return { ok: false, err: 'not_found' };
  const ids = [...new Set(matIds)]; if (ids.length !== matIds.length || ids.length > cfg.maxCards) return { ok: false, err: 'too_many_cards' };
  const listed = await listedIds(); const mats = ids.map((id) => s.players.find((x) => x.id === id)); if (mats.some((m) => !m || blockReason(s, m, targetId, listed))) return { ok: false, err: 'card_blocked' };
  const mxp = mats.reduce((a, m) => a + xpOfGen(cfg, m!.ovr), 0); const plan = planUpgrade(t, cfg, group, pts, mxp); if (!plan.ok) return { ok: false, err: plan.err };
  if (s.money < plan.gold) return { ok: false, err: 'no_gold' };
  const u = upgOf(t); const id = opId();
  const r = await api('POST', '/api/upg/commit', { opId: id, playerId: t.id, position: t.position, group, pts, cards: mats.map((m) => ({ id: m!.id, gen: Math.round(m!.ovr) })), xpBefore: u.xp, totalBefore: u.total, ptsBefore: u.pts[group] || 0, gold: plan.gold });
  if (r.status !== 0 && !r.ok) return { ok: false, err: String((r.data as any)?.err || (r.data as any)?.error || 'server') };
  const done = mut((x: Save) => {
    const tt = x.players.find((q) => q.id === targetId); if (!tt) return false; const rm = new Set(ids); const l = listedLocal(x, rm); if (l) return false;
    if (ids.some((m) => !x.players.some((q) => q.id === m)) || x.money < plan.gold) return false;
    const pl = planUpgrade(tt, cfg, group, pts, mxp); if (!pl.ok) return false;
    tt.attrs = pl.attrs!; tt.ovr = computeOvr(tt.attrs, tt.position); tt.upg = pl.upg as any; tt.marketValue = marketValue(tt.ovr, tt.age, tt.potential, tt.contract.seasonsLeft, tt.form);
    x.players = x.players.filter((q) => !rm.has(q.id)); x.lineupIds = x.lineupIds.filter((q) => !rm.has(q)); x.benchIds = x.benchIds.filter((q) => !rm.has(q)); x.money -= plan.gold; return true;
  });
  if (!done) return { ok: false, err: 'state_changed' };
  return { ok: true, gold: plan.gold, before: plan.before, after: plan.after, ovrBefore: plan.ovrBefore, ovrAfter: plan.ovrAfter, used: ids.length };
}
function listedLocal(x: Save, rm: Set<string>) { return x.lineupIds.some((q) => rm.has(q)) || x.benchIds.some((q) => rm.has(q)); }
