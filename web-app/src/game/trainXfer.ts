// V4.3.22 — Antrenman Aktarımı (istemci): uygunluk, önizleme (paylaşılan saf kurallar), sunucu işlemi (limit/ücret/kayıt) → tek adımda yerel uygulama.
// Menajer XP'si, görev ilerlemesi veya ödül EKLENMEZ. Herhangi bir hata altın/puan/hak kaybettirmez (sunucu kaydı iptal edilir).
import { planTransfer, normXf, type XferCfg, type XferPlan, type Player } from '@fi/shared';
import type { Save } from './state';
import { api } from './online';
import { LIVE } from './live';
import { jobOf } from './train';
import { listedIds } from './upgrade';

export interface XferStatus { enabled: boolean; loss: number; min: number; max: number; tiers: { upTo: number; fee: number }[]; daily: { used: number; limit: number; left: number }; weekly: { used: number; limit: number; left: number }; resetInMs: number; weekResetInMs: number }
export const cfgOf = (st: XferStatus): XferCfg => normXf({ enabled: st.enabled, daily: st.daily.limit, weekly: st.weekly.limit, lossPct: st.loss, min: st.min, max: st.max, tiers: st.tiers });
export async function fetchStatus(): Promise<XferStatus | null> { const r = await api<any>('GET', '/api/trainxfer/status'); return r.ok ? (r.data as XferStatus) : null; }
export async function fetchHistory(): Promise<any[]> { const r = await api<any>('GET', '/api/trainxfer/history'); return r.ok ? r.data.items || [] : []; }

/** Oyuncu aktarıma katılabilir mi? null = uygun. */
export function blockReason(s: Save, p: Player, listed: Set<string>): string | null {
  const a = p as any; if (a._loanedOut || a._loanId || a._loanLeft != null) return 'loan'; if (listed.has(p.id)) return 'market'; if (a.trainBusy || jobOf(s, p.id)?.kind === 'train') return 'training';
  if (LIVE.id && (s.lineupIds.includes(p.id) || s.benchIds.includes(p.id))) return 'live'; return null;
}
export const REASON_TR: Record<string, string> = { loan: 'Kiralık oyuncu', market: 'Pazarda satışta', training: 'Aktif antrenmanda', live: 'Devam eden maçta', same: 'Aynı futbolcu seçilemez', no_points: 'Aktarılabilir antrenman puanı yok', below_min: 'Miktar çok düşük', above_max: 'Miktar çok yüksek', no_room: 'Hedef futbolcu potansiyel sınırında; puan sığmıyor', no_gold: 'Yetersiz altın', daily_limit: 'Günlük aktarım hakkın doldu', weekly_limit: 'Haftalık aktarım hakkın doldu', disabled: 'Antrenman aktarımı şu an kapalı', state_changed: 'Oyuncu durumu değişti, tekrar dene', server: 'Sunucuya ulaşılamadı', bad_cost: 'Ücret doğrulanamadı', bad_loss: 'Kayıp oranı doğrulanamadı', not_found: 'Futbolcu bulunamadı' };
export const opId = () => 'X' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
export interface XferRun { ok: boolean; err?: string; plan?: XferPlan; status?: XferStatus }
export async function runTransfer(getSave: () => Save, mut: (f: (s: Save) => any) => any, srcId: string, tgtId: string, pts: number): Promise<XferRun> {
  const st = await fetchStatus(); if (!st) return { ok: false, err: 'server' }; const cfg = cfgOf(st); if (!cfg.enabled) return { ok: false, err: 'disabled' };
  if (st.weekly.left <= 0) return { ok: false, err: 'weekly_limit' }; if (st.daily.left <= 0) return { ok: false, err: 'daily_limit' };
  const s = getSave(); const src = s.players.find((x) => x.id === srcId), tgt = s.players.find((x) => x.id === tgtId); if (!src || !tgt) return { ok: false, err: 'not_found' };
  const listed = await listedIds(); const br = blockReason(s, src, listed) || blockReason(s, tgt, listed); if (br) return { ok: false, err: br };
  const plan = planTransfer(src, tgt, pts, cfg); if (!plan.ok) return { ok: false, err: plan.err }; if (s.money < plan.fee) return { ok: false, err: 'no_gold' };
  const id = opId(); const r = await api<any>('POST', '/api/trainxfer/commit', { opId: id, srcId, tgtId, srcName: src.name, tgtName: tgt.name, taken: plan.taken, delivered: plan.delivered, lost: plan.lost, gold: plan.fee, srcGen: plan.srcGen, tgtGen: plan.tgtGen });
  if (!r.ok) return { ok: false, err: String((r.data as any)?.err || 'server') };
  const done = mut((x: Save) => {
    const a = x.players.find((q) => q.id === srcId), b = x.players.find((q) => q.id === tgtId); if (!a || !b || x.money < plan.fee) return false;
    if (blockReason(x, a, listed) || blockReason(x, b, listed)) return false; const pl = planTransfer(a, b, pts, cfg); if (!pl.ok || pl.taken !== plan.taken || pl.delivered !== plan.delivered) return false;
    for (const [dst, res] of [[a, pl.src], [b, pl.tgt]] as const) { dst.attrs = res.attrs; (dst as any).tp = (res as any).tp; dst.ovr = res.ovr; dst.xf = res.xf; dst.marketValue = res.marketValue; }
    x.money -= pl.fee; return true;
  });
  if (!done) { await api('POST', '/api/trainxfer/cancel', { opId: id }); return { ok: false, err: 'state_changed' }; }
  return { ok: true, plan, status: (r.data as any).status };
}
