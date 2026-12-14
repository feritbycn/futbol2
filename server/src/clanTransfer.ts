// V4.0.3 — Klan transfer merkezi: klan kadrosu (c:<id> sahipliği), AYRI klan transfer bütçesi, yetkili transfer görevlileri ve büyük tutar için lider onayı.
// Kural: kullanıcı kişisel bakiyesi ile klan bütçesi karışmaz; klandan ayrılan üye hiçbir oyuncu/para götürmez (kadro klan sahipliğindedir).
import * as S from '@fi/shared';
import type { Store } from './store';
import type { ClanService, Clan } from './clan';
import type { PartyKey, WalletPort } from './transferDeals';

export interface ClanTcfg { agents: number[]; approvalAbove: number; budget: number }
export const CT = { defaultApprovalAbove: 500_000, permitMs: 3600_000, maxAgents: 3 } as const;
export interface Approval { id: string; clanId: number; by: number; amount: number; status: 'pending' | 'approved' | 'rejected' | 'used' | 'expired'; at: number; decidedBy?: number; decidedAt?: number; exp?: number; note?: string }
const cid = (p: PartyKey) => Number(p.slice(2));

export class ClanTransfer implements WalletPort {
  private chain: Promise<unknown> = Promise.resolve(); private seq = 0;
  constructor(private store: Store, private now: () => number, private clans: ClanService) {}
  private lock<T>(fn: () => Promise<T>): Promise<T> { const r = this.chain.then(fn, fn); this.chain = r.catch(() => undefined); return r; }
  private async clan(id: number): Promise<Clan | undefined> { return this.store.kvGet(`clan:${id}`); }
  async cfg(id: number): Promise<ClanTcfg> { const v = ((await this.store.kvGet(`ct:cfg:${id}`)) ?? {}) as Partial<ClanTcfg>; return { agents: v.agents ?? [], approvalAbove: v.approvalAbove ?? CT.defaultApprovalAbove, budget: v.budget ?? 0 }; }
  private async saveCfg(id: number, c: ClanTcfg) { await this.store.kvPut(`ct:cfg:${id}`, c); }
  private async log(id: number, e: Record<string, unknown>) { const at = this.now(); await this.store.kvPut(`ct:log:${id}:${String(at).padStart(15, '0')}:${++this.seq}`, { at, ...e }); }
  async logs(id: number, limit = 100) { return (await this.store.kvList(`ct:log:${id}:`)).map((r) => r.value as any).sort((a, b) => b.at - a.at).slice(0, limit); }
  /** Yetki: lider her zaman; diğerleri yalnız lider tarafından açıkça atanan transfer görevlisi VE klanın üyesi. Üyelik bitince yetki de biter. */
  async canAct(clanId: number, uid: number): Promise<'leader' | 'agent' | null> { const c = await this.clan(clanId); if (!c || !c.members[uid]) return null; if (c.leaderId === uid || c.members[uid].role === 'leader') return 'leader'; return (await this.cfg(clanId)).agents.includes(uid) ? 'agent' : null; }
  async setAgents(clanId: number, actor: number, agents: number[]): Promise<{ ok: true } | { ok: false; err: string }> {
    return this.lock(async () => { if ((await this.canAct(clanId, actor)) !== 'leader') return { ok: false, err: 'forbidden' }; const c = (await this.clan(clanId))!; const uniq = [...new Set(agents.map(Number))].filter((u) => u !== c.leaderId); if (uniq.length > CT.maxAgents || uniq.some((u) => !c.members[u])) return { ok: false, err: 'bad_input' };
      const cf = await this.cfg(clanId); const before = cf.agents; cf.agents = uniq; await this.saveCfg(clanId, cf); await this.log(clanId, { type: 'agents', actor, before, after: uniq }); return { ok: true }; });
  }
  async setApprovalLimit(clanId: number, actor: number, amount: number): Promise<{ ok: true } | { ok: false; err: string }> {
    return this.lock(async () => { if ((await this.canAct(clanId, actor)) !== 'leader') return { ok: false, err: 'forbidden' }; const a = Math.round(amount); if (!(a >= 0 && a <= 100_000_000)) return { ok: false, err: 'bad_input' }; const cf = await this.cfg(clanId); const before = cf.approvalAbove; cf.approvalAbove = a; await this.saveCfg(clanId, cf); await this.log(clanId, { type: 'approval_limit', actor, before, after: a }); return { ok: true }; });
  }
  // ---- bütçe: kasadan bütçeye AÇIK aktarım (lider/görevli; kasa rezerv tabanı korunur) ve geri
  async fund(clanId: number, actor: number, amount: number, opKey: string): Promise<{ ok: true; budget: number } | { ok: false; err: string }> {
    return this.lock(async () => { const role = await this.canAct(clanId, actor); if (role !== 'leader') return { ok: false, err: 'forbidden' }; const a = Math.round(amount); if (!(a > 0) || !opKey) return { ok: false, err: 'bad_input' }; if (!(await this.store.kvPutIfAbsent(`ct:op:${clanId}:${opKey}`, 1))) return { ok: false, err: 'already' };
      const c = (await this.clan(clanId))!; const r = await this.clans.debitPublic(c, a, `ct:fund:${clanId}:${opKey}`, 'transfer_budget', 'Transfer bütçesine aktarım', { actor }); if (r !== 'ok') { await this.store.kvDel(`ct:op:${clanId}:${opKey}`); return { ok: false, err: r }; }
      const cf = await this.cfg(clanId); cf.budget += a; await this.saveCfg(clanId, cf); await this.log(clanId, { type: 'fund', actor, amount: a, budget: cf.budget }); return { ok: true, budget: cf.budget }; });
  }
  async defund(clanId: number, actor: number, amount: number, opKey: string): Promise<{ ok: true; budget: number } | { ok: false; err: string }> {
    return this.lock(async () => { if ((await this.canAct(clanId, actor)) !== 'leader') return { ok: false, err: 'forbidden' }; const a = Math.round(amount); const cf = await this.cfg(clanId); if (!(a > 0) || a > (await this.free(clanId))) return { ok: false, err: 'no_funds' }; if (!(await this.store.kvPutIfAbsent(`ct:op:${clanId}:${opKey}`, 1))) return { ok: false, err: 'already' };
      const c = (await this.clan(clanId))!; await this.clans.creditPublic(c, a, `ct:defund:${clanId}:${opKey}`, 'transfer_budget', 'Transfer bütçesinden kasaya iade'); cf.budget -= a; await this.saveCfg(clanId, cf); await this.log(clanId, { type: 'defund', actor, amount: a, budget: cf.budget }); return { ok: true, budget: cf.budget }; });
  }
  private async heldSum(id: number) { return (await this.store.kvList(`ct:hold:${id}:`)).reduce((s, r) => s + ((r.value as any).amount || 0), 0); }
  private async free(id: number) { return (await this.cfg(id)).budget - (await this.heldSum(id)); }
  // ---- büyük tutar onayı
  async requestApproval(clanId: number, by: number, amount: number): Promise<{ ok: true; approval: Approval } | { ok: false; err: string }> {
    return this.lock(async () => { if ((await this.canAct(clanId, by)) !== 'agent') return { ok: false, err: 'forbidden' }; const a = Math.round(amount); if (!(a > 0)) return { ok: false, err: 'bad_input' }; const id = `${clanId}-${this.now().toString(36)}${++this.seq}`; const ap: Approval = { id, clanId, by, amount: a, status: 'pending', at: this.now() }; await this.store.kvPut(`ct:appr:${clanId}:${id}`, ap); await this.log(clanId, { type: 'approval_request', actor: by, amount: a, approvalId: id }); return { ok: true, approval: ap }; });
  }
  async approvals(clanId: number): Promise<Approval[]> { return (await this.store.kvList(`ct:appr:${clanId}:`)).map((r) => r.value as Approval).sort((a, b) => b.at - a.at); }
  async decide(clanId: number, leader: number, id: string, accept: boolean): Promise<{ ok: true } | { ok: false; err: string }> {
    return this.lock(async () => { if ((await this.canAct(clanId, leader)) !== 'leader') return { ok: false, err: 'forbidden' }; const ap = (await this.store.kvGet(`ct:appr:${clanId}:${id}`)) as Approval | undefined; if (!ap || ap.status !== 'pending') return { ok: false, err: 'bad_state' };
      ap.status = accept ? 'approved' : 'rejected'; ap.decidedBy = leader; ap.decidedAt = this.now(); ap.exp = this.now() + CT.permitMs; await this.store.kvPut(`ct:appr:${clanId}:${id}`, ap); await this.log(clanId, { type: accept ? 'approval_granted' : 'approval_rejected', actor: leader, approvalId: id, amount: ap.amount, forAgent: ap.by }); return { ok: true }; });
  }
  private async usePermit(clanId: number, by: number, amount: number): Promise<boolean> { for (const ap of await this.approvals(clanId)) if (ap.status === 'approved' && ap.by === by && amount <= ap.amount && (ap.exp ?? 0) > this.now()) { ap.status = 'used'; await this.store.kvPut(`ct:appr:${clanId}:${ap.id}`, ap); await this.log(clanId, { type: 'approval_used', actor: by, approvalId: ap.id, amount }); return true; } return false; }
  // ---- WalletPort (klan tarafı)
  async balance(p: PartyKey) { return this.free(cid(p)); }
  async hold(p: PartyKey, amt: number, ref: string, by?: string): Promise<boolean | 'unauthorized'> {
    return this.lock(async () => { const id = cid(p); const uid = Number(by); const role = Number.isFinite(uid) ? await this.canAct(id, uid) : null; if (!role) return 'unauthorized'; if (!(amt > 0)) return false;
      if (await this.store.kvGet(`ct:hold:${id}:${ref}`)) return true; const cf = await this.cfg(id); if (role === 'agent' && amt > cf.approvalAbove && !(await this.usePermit(id, uid, amt))) { await this.log(id, { type: 'needs_approval', actor: uid, amount: amt, ref }); return 'unauthorized'; }
      if ((await this.free(id)) < amt) return false; await this.store.kvPut(`ct:hold:${id}:${ref}`, { amount: amt, by: uid, at: this.now() }); await this.log(id, { type: 'hold', actor: uid, amount: amt, ref }); return true; });
  }
  async held(p: PartyKey, ref: string) { return (((await this.store.kvGet(`ct:hold:${cid(p)}:${ref}`)) as any)?.amount ?? 0) as number; }
  async release(p: PartyKey, ref: string) { return this.lock(async () => { const id = cid(p); const h = (await this.store.kvGet(`ct:hold:${id}:${ref}`)) as any; if (!h) return 0; await this.store.kvDel(`ct:hold:${id}:${ref}`); await this.log(id, { type: 'release', amount: h.amount, ref }); return h.amount as number; }); }
  async capture(p: PartyKey, ref: string) { return this.lock(async () => { const id = cid(p); const h = (await this.store.kvGet(`ct:hold:${id}:${ref}`)) as any; if (!h) return 0; await this.store.kvDel(`ct:hold:${id}:${ref}`); const cf = await this.cfg(id); cf.budget -= h.amount; await this.saveCfg(id, cf); await this.log(id, { type: 'spend', amount: h.amount, ref, budget: cf.budget }); return h.amount as number; }); }
  async credit(p: PartyKey, amt: number, ref: string, kind: 'sale' | 'sellon' | 'refund' | 'loan') { return this.lock(async () => { const id = cid(p); if (!(amt > 0) || !(await this.store.kvPutIfAbsent(`ct:cr:${id}:${ref}:${kind}`, amt))) return false; const cf = await this.cfg(id); cf.budget += amt; await this.saveCfg(id, cf); await this.log(id, { type: 'income', kind, amount: amt, ref, budget: cf.budget }); return true; }); }
  /** Klan transfer merkezi özeti (Klan Merkezi sekmeleri bunu kullanır). */
  async overview(clanId: number, uid: number) { const role = await this.canAct(clanId, uid); const cf = await this.cfg(clanId); return { role, budget: cf.budget, free: await this.free(clanId), held: await this.heldSum(clanId), agents: cf.agents, approvalAbove: cf.approvalAbove, canTrade: !!role, pendingApprovals: role === 'leader' ? (await this.approvals(clanId)).filter((a) => a.status === 'pending') : [], myApprovals: (await this.approvals(clanId)).filter((a) => a.by === uid).slice(0, 10) }; }
}
void S;
