// KART GELİŞTİRME (sunucu): ayar, doğrulama, tekil işlem (opId), geçmiş ve şüpheli işaretleme. Oyuncu verisi istemci kaydında durur;
// sunucu işlemin kural uyumunu (limitler, maliyet, çift kullanım, pazar/transfer kilidi) doğrular ve kaydeder.
import type { Store } from './store';
import { normCfg, UPG_DEFAULTS, pointGold, pointXp, xpOfGen, groupsFor, type UpgCfg, type UpgGroup } from '@fi/shared';
export interface UpgOp { opId: string; uid: string; at: number; playerId: string; group: UpgGroup; pts: number; cards: { id: string; gen: number }[]; xp: number; gold: number; totalBefore: number; flags: string[] }
export class CardUpgradeService {
  constructor(private store: Store, private now: () => number = Date.now, private busy?: (uid: string, assetId: string) => Promise<boolean>) {}
  async cfg(): Promise<UpgCfg> { return normCfg(await this.store.kvGet('upg:cfg')); }
  async setCfg(o: any, by: string): Promise<{ ok: true; cfg: UpgCfg } | { ok: false; err: string }> {
    const cur = await this.cfg(); const c = normCfg({ ...cur, ...(o || {}) });
    if (Array.isArray(o?.xpByGen) && JSON.stringify(c.xpByGen) === JSON.stringify(cur.xpByGen) && JSON.stringify(o.xpByGen) !== JSON.stringify(cur.xpByGen)) return { ok: false, err: 'bad_xp_table' };
    await this.store.kvPut('upg:cfg', c); await this.store.kvPut(`upg:cfglog:${String(this.now()).padStart(15, '0')}`, { by, at: this.now(), before: cur, after: c }); return { ok: true, cfg: c };
  }
  async commit(uid: string, b: any): Promise<{ ok: boolean; err?: string; dup?: boolean; flags?: string[] }> {
    const cfg = await this.cfg(); if (!cfg.enabled) return { ok: false, err: 'disabled' };
    const opId = String(b?.opId || ''); if (!/^[A-Za-z0-9_-]{8,64}$/.test(opId)) return { ok: false, err: 'bad_input' };
    const group = String(b?.group) as UpgGroup; const pts = Number(b?.pts); const pos = String(b?.position || ''); const cards: { id: string; gen: number }[] = Array.isArray(b?.cards) ? b.cards.map((c: any) => ({ id: String(c?.id || ''), gen: Math.round(Number(c?.gen)) })) : [];
    if (await this.store.kvGet(`upg:op:${opId}`)) return { ok: true, dup: true }; // aynı işlem tekrarı: çift harcama yok
    const playerId = String(b?.playerId || ''); const totalBefore = Math.round(Number(b?.totalBefore)); const ptsBefore = Math.round(Number(b?.ptsBefore) || 0); const xpBefore = Math.max(0, Number(b?.xpBefore) || 0); const gold = Math.round(Number(b?.gold));
    if (!playerId || !Number.isInteger(pts) || pts < 1 || !groupsFor(pos).includes(group) || !Number.isFinite(totalBefore) || totalBefore < 0 || !Number.isFinite(gold)) return { ok: false, err: 'bad_input' };
    if (cards.length > cfg.maxCards) return { ok: false, err: 'too_many_cards' }; if (cards.some((c) => !c.id || !Number.isFinite(c.gen) || c.gen < 1 || c.gen > 99)) return { ok: false, err: 'bad_input' };
    if (new Set(cards.map((c) => c.id)).size !== cards.length || cards.some((c) => c.id === playerId)) return { ok: false, err: 'duplicate_card' };
    if (ptsBefore + pts > cfg.perAttrMax || totalBefore + pts > cfg.totalMax) return { ok: false, err: 'limit' };
    let xpNeed = 0, goldNeed = 0; for (let i = 0; i < pts; i++) { xpNeed += pointXp(cfg, totalBefore + i); goldNeed += pointGold(cfg, totalBefore + i); }
    const matXp = cards.reduce((a, c) => a + xpOfGen(cfg, c.gen), 0); if (xpBefore + matXp < xpNeed) return { ok: false, err: 'no_xp' }; if (gold !== goldNeed) return { ok: false, err: 'bad_cost' };
    if (this.busy) for (const c of cards) if (await this.busy(uid, c.id)) return { ok: false, err: 'card_busy' };
    for (const c of cards) if (await this.store.kvGet(`upg:used:${uid}:${c.id}`)) return { ok: false, err: 'card_used' };
    if (!(await this.store.kvPutIfAbsent(`upg:op:${opId}`, { uid, at: this.now() }))) return { ok: true, dup: true };
    const flags: string[] = []; const day = Math.floor(this.now() / 86_400_000); const dk = `upg:day:${uid}:${day}`; const n = (((await this.store.kvGet(dk)) as number) || 0) + 1; await this.store.kvPut(dk, n);
    if (n > 30) flags.push('many_ops_day'); if (cards.length === cfg.maxCards && cards.every((c) => c.gen >= 90)) flags.push('all_elite_cards'); if (pts >= cfg.perAttrMax) flags.push('max_points_one_op');
    for (const c of cards) await this.store.kvPut(`upg:used:${uid}:${c.id}`, { at: this.now(), opId });
    const op: UpgOp = { opId, uid, at: this.now(), playerId, group, pts, cards, xp: xpNeed, gold, totalBefore, flags }; await this.store.kvPut(`upg:h:${String(this.now()).padStart(15, '0')}:${opId}`, op);
    const st: any = ((await this.store.kvGet('upg:stats')) as any) || { ops: 0, cards: 0, gold: 0, xp: 0, flagged: 0 }; st.ops++; st.cards += cards.length; st.gold += gold; st.xp += xpNeed; if (flags.length) st.flagged++; await this.store.kvPut('upg:stats', st);
    return { ok: true, flags };
  }
  async view(limit = 100) { const hist = (await this.store.kvList('upg:h:')).map((r) => r.value as UpgOp).sort((a, b) => b.at - a.at); return { cfg: await this.cfg(), stats: ((await this.store.kvGet('upg:stats')) as any) || { ops: 0, cards: 0, gold: 0, xp: 0, flagged: 0 }, history: hist.slice(0, limit), suspicious: hist.filter((h) => h.flags.length).slice(0, 50), defaults: UPG_DEFAULTS }; }
}
