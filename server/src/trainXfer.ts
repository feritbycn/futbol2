// V4.3.22 — Antrenman Aktarımı (sunucu): ayar, günlük/haftalık limit (sunucu gün başlangıcı, İstanbul), ücret doğrulama, tekil işlem (opId), geçmiş, istatistik, şüpheli kayıt.
// Oyuncu verisi istemci kaydında durur; sunucu kural uyumunu (limit, ücret, miktar, kayıp oranı) doğrular ve kaydeder. Başarısız işlem hak düşürmez (iptal).
// Ek hak YOKTUR: reklam/elmasla limit artırılamaz (böyle bir uç yok).
import * as S from '@fi/shared';
import { normXf, feeFor, type XferCfg } from '@fi/shared';
import type { Store } from './store';

export interface XferOp { opId: string; uid: number; at: number; day: number; wk: number; srcId: string; srcName: string; tgtId: string; tgtName: string; taken: number; delivered: number; lost: number; gold: number; srcGen: [number, number]; tgtGen: [number, number]; flags: string[]; status: 'ok' | 'cancelled' }
type Err = { ok: false; err: string };
const DAY = 86_400_000;
export class TrainXfer {
  audit?: (e: Record<string, any>) => void | Promise<void>;
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; }
  async cfg(): Promise<XferCfg> { return normXf(await this.store.kvGet('txf:cfg')); }
  async setCfg(o: any, by: string): Promise<{ ok: true; cfg: XferCfg } | Err> {
    if (!o || String(o.reason || '').trim().length < 3) return { ok: false, err: 'reason_required' }; const cur = await this.cfg(); const c = normXf({ ...cur, ...o });
    if (o.daily !== undefined && (!Number.isInteger(o.daily) || o.daily < 0 || o.daily > 50)) return { ok: false, err: 'invalid:daily' }; if (o.weekly !== undefined && (!Number.isInteger(o.weekly) || o.weekly < 0 || o.weekly > 350)) return { ok: false, err: 'invalid:weekly' };
    if (o.lossPct !== undefined && (typeof o.lossPct !== 'number' || o.lossPct < 0 || o.lossPct > 90)) return { ok: false, err: 'invalid:lossPct' }; if (o.min !== undefined && (!Number.isInteger(o.min) || o.min < 1)) return { ok: false, err: 'invalid:min' }; if (o.max !== undefined && (!Number.isInteger(o.max) || o.max < 1)) return { ok: false, err: 'invalid:max' };
    if (o.tiers !== undefined && JSON.stringify(c.tiers) !== JSON.stringify(o.tiers.map?.((x: any) => ({ upTo: Math.round(x.upTo), fee: Math.round(x.fee) })).sort?.((a: any, b: any) => a.upTo - b.upTo))) return { ok: false, err: 'invalid:tiers' };
    if (c.min > c.max) return { ok: false, err: 'invalid:range' }; if (c.tiers[c.tiers.length - 1].upTo < c.max) return { ok: false, err: 'tiers_must_cover_max' };
    await this.store.kvPut('txf:cfg', c); try { void this.audit?.({ method: 'GAME', path: 'txf.cfg', admin: by, before: cur, after: c, reason: String(o.reason).slice(0, 200), status: 200 }); } catch { /* */ } return { ok: true, cfg: c };
  }
  private keys(uid: number) { const t = this.now(); const day = S.istDay(t), wk = S.weekKey(t); return { day, wk, dk: `txf:day:${uid}:${day}`, wkk: `txf:wk:${uid}:${wk}`, dayEnd: (day + 1) * DAY - S.TZ_OFFSET_MS, wkEnd: ((wk + 1) * 7 - 3) * DAY - S.TZ_OFFSET_MS }; }
  async status(uid: number) {
    const c = await this.cfg(), k = this.keys(uid), t = this.now(); const du = ((await this.store.kvGet(k.dk)) as number | undefined) || 0, wu = ((await this.store.kvGet(k.wkk)) as number | undefined) || 0;
    return { enabled: c.enabled, loss: c.lossPct, min: c.min, max: c.max, tiers: c.tiers, daily: { used: du, limit: c.daily, left: Math.max(0, Math.min(c.daily - du, c.weekly - wu)) }, weekly: { used: wu, limit: c.weekly, left: Math.max(0, c.weekly - wu) }, resetInMs: Math.max(0, k.dayEnd - t), weekResetInMs: Math.max(0, k.wkEnd - t), serverTime: t };
  }
  /** Aktarımı kaydeder ve hakkı düşer. İstemci bunun ardından yerelde uygular; yerel uygulama başarısızsa cancel() çağrılır. */
  async commit(uid: number, b: any): Promise<{ ok: true; dup?: boolean; flags: string[]; status: any } | Err> {
    const c = await this.cfg(); if (!c.enabled) return { ok: false, err: 'disabled' }; const opId = String(b?.opId || ''); if (!/^[A-Za-z0-9_-]{8,64}$/.test(opId)) return { ok: false, err: 'bad_input' };
    const int = (v: any) => (Number.isInteger(v) ? (v as number) : NaN); const taken = int(b?.taken), delivered = int(b?.delivered), lost = int(b?.lost), gold = int(b?.gold); const srcId = String(b?.srcId || '').slice(0, 80), tgtId = String(b?.tgtId || '').slice(0, 80);
    if (!srcId || !tgtId || ![taken, delivered, lost, gold].every((x) => x >= 0)) return { ok: false, err: 'bad_input' }; if (srcId === tgtId) return { ok: false, err: 'same_player' };
    if (taken < c.min) return { ok: false, err: 'below_min' }; if (taken > c.max) return { ok: false, err: 'above_max' }; if (lost !== taken - delivered) return { ok: false, err: 'bad_loss' };
    if (Math.abs(delivered - Math.round(taken * (1 - c.lossPct / 100))) > 2) return { ok: false, err: 'bad_loss' }; if (gold !== feeFor(c, taken)) return { ok: false, err: 'bad_cost' };
    const gen = (v: any): [number, number] => (Array.isArray(v) && v.length === 2 && v.every((x) => Number.isFinite(x) && x >= 1 && x <= 99) ? [Math.round(v[0]), Math.round(v[1])] : [0, 0]);
    return this.lock(async () => {
      const old = (await this.store.kvGet(`txf:op:${opId}`)) as { uid: number } | undefined; if (old) return old.uid === uid ? { ok: true as const, dup: true, flags: [], status: await this.status(uid) } : ({ ok: false, err: 'bad_input' } as Err);
      const k = this.keys(uid); const du = ((await this.store.kvGet(k.dk)) as number | undefined) || 0, wu = ((await this.store.kvGet(k.wkk)) as number | undefined) || 0;
      if (du >= c.daily) return { ok: false, err: 'daily_limit' } as Err; if (wu >= c.weekly) return { ok: false, err: 'weekly_limit' } as Err;
      const flags: string[] = []; const sg = gen(b?.srcGen), tg = gen(b?.tgtGen); if (taken >= c.max) flags.push('max_points'); if (tg[1] - tg[0] >= 4) flags.push('big_gen_jump'); if (du + 1 >= c.daily) flags.push('daily_limit_reached');
      const recent = ((await this.store.kvGet(`txf:u:${uid}`)) as XferOp[] | undefined) || []; if (recent.some((o) => o.status === 'ok' && o.srcId === tgtId && o.tgtId === srcId && this.now() - o.at < 3_600_000)) flags.push('ping_pong');
      const op: XferOp = { opId, uid, at: this.now(), day: k.day, wk: k.wk, srcId, srcName: String(b?.srcName || '').slice(0, 40), tgtId, tgtName: String(b?.tgtName || '').slice(0, 40), taken, delivered, lost, gold, srcGen: sg, tgtGen: tg, flags, status: 'ok' };
      await this.store.kvPut(`txf:op:${opId}`, { uid }); await this.store.kvPut(k.dk, du + 1); await this.store.kvPut(k.wkk, wu + 1);
      await this.store.kvPut(`txf:u:${uid}`, [...recent, op].slice(-200)); await this.store.kvPut(`txf:h:${String(op.at).padStart(15, '0')}:${opId}`, op);
      const st: any = ((await this.store.kvGet('txf:stats')) as any) || { ops: 0, gold: 0, taken: 0, delivered: 0, lost: 0, flagged: 0 }; st.ops++; st.gold += gold; st.taken += taken; st.delivered += delivered; st.lost += lost; if (flags.some((f) => f !== 'daily_limit_reached')) st.flagged++; await this.store.kvPut('txf:stats', st);
      try { void this.audit?.({ method: 'GAME', path: 'txf.commit', admin: String(uid), target: `${srcId}->${tgtId}`, reason: `${taken} puan`, before: null, after: { taken, delivered, gold }, status: 200 }); } catch { /* */ }
      return { ok: true as const, flags, status: await this.status(uid) };
    });
  }
  /** Yerel uygulama başarısız oldu: hak ve istatistik geri alınır (yalnız son 15 dk, kendi işlemi, bir kez; kötüye kullanım işaretlenir). */
  async cancel(uid: number, opId: string): Promise<{ ok: true; status: any } | Err> {
    return this.lock(async () => {
      const l = ((await this.store.kvGet(`txf:u:${uid}`)) as XferOp[] | undefined) || []; const op = l.find((o) => o.opId === opId); if (!op) return { ok: false, err: 'not_found' } as Err; if (op.status !== 'ok') return { ok: false, err: 'already_cancelled' } as Err; if (this.now() - op.at > 15 * 60_000) return { ok: false, err: 'too_late' } as Err;
      const day = S.istDay(this.now()); const nOk = l.filter((o) => o.status === 'cancelled' && o.day === day).length; if (nOk >= 10) return { ok: false, err: 'cancel_limit' } as Err;
      op.status = 'cancelled'; await this.store.kvPut(`txf:u:${uid}`, l); await this.store.kvPut(`txf:h:${String(op.at).padStart(15, '0')}:${opId}`, op);
      const dk = `txf:day:${uid}:${op.day}`, wk = `txf:wk:${uid}:${op.wk}`; await this.store.kvPut(dk, Math.max(0, (((await this.store.kvGet(dk)) as number) || 0) - 1)); await this.store.kvPut(wk, Math.max(0, (((await this.store.kvGet(wk)) as number) || 0) - 1));
      const st: any = ((await this.store.kvGet('txf:stats')) as any) || { ops: 0, gold: 0, taken: 0, delivered: 0, lost: 0, flagged: 0, cancelled: 0 }; st.ops = Math.max(0, st.ops - 1); st.gold = Math.max(0, st.gold - op.gold); st.taken = Math.max(0, st.taken - op.taken); st.delivered = Math.max(0, st.delivered - op.delivered); st.lost = Math.max(0, st.lost - op.lost); st.cancelled = (st.cancelled || 0) + 1; await this.store.kvPut('txf:stats', st);
      return { ok: true as const, status: await this.status(uid) };
    });
  }
  async history(uid: number, limit = 50) { return (((await this.store.kvGet(`txf:u:${uid}`)) as XferOp[] | undefined) || []).filter((o) => o.status === 'ok').slice(-limit).reverse(); }
  async adminView(limit = 100) {
    const all = (await this.store.kvList('txf:h:')).map((r) => r.value as XferOp).filter((o) => o && o.opId).sort((a, b) => b.at - a.at);
    const stats: any = ((await this.store.kvGet('txf:stats')) as any) || { ops: 0, gold: 0, taken: 0, delivered: 0, lost: 0, flagged: 0 }; const t = this.now(); const today = S.istDay(t);
    return { cfg: await this.cfg(), stats: { ...stats, cancelled: stats.cancelled || 0, today: all.filter((o) => o.status === 'ok' && o.day === today).length }, recent: all.slice(0, limit), suspicious: all.filter((o) => o.status === 'ok' && o.flags.some((f) => f !== 'daily_limit_reached')).slice(0, 100) };
  }
  async userView(uid: number) { const h = ((await this.store.kvGet(`txf:u:${uid}`)) as XferOp[] | undefined) || []; return { uid, status: await this.status(uid), history: [...h].reverse(), totals: h.filter((o) => o.status === 'ok').reduce((a, o) => ({ ops: a.ops + 1, gold: a.gold + o.gold, taken: a.taken + o.taken, lost: a.lost + o.lost }), { ops: 0, gold: 0, taken: 0, lost: 0 }) }; }
}
