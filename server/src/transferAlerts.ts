// V4.0.3 (16): Transfer dönemi uyarı olayları — online/klan için sunucu saatine bağlı, dönem yapılandırmasından TÜRETİLEN eşikler (ayrı sabit zamanlayıcı yok).
// Eşikler: 5g,3g,2g,1g,1sa,10dk + açıldı + kapandı. Eşik dönem süresinden uzunsa uygulanmaz (72 saatlik dönemde 5 gün yok); eşik açılışla çakışıyorsa (72sa'te 3 gün) açılış bildirimine BİRLEŞİR.
// Tarih atlama / sunucu kesintisinde yalnız GÜNCEL en anlamlı olay gönderilir; eskiler kayıt altına alınır, kapanmış döneme "2 gün kaldı" denmez.
import * as S from '@fi/shared';
import type { Store } from './store';
import type { TransferWindows, Scope } from './transferWindows';
import type { PushService } from './push';

export const THRESHOLDS = [['5d', 5 * S.DAY], ['3d', 3 * S.DAY], ['2d', 2 * S.DAY], ['1d', S.DAY], ['1h', 3600_000], ['10m', 600_000]] as const;
export interface AlertEvent { type: 'open' | 'closing' | 'closed'; thr?: string; at: number; leftMs: number }
export function eventsFor(openAt: number, closeAt: number): AlertEvent[] {
  const L = closeAt - openAt; const ev: AlertEvent[] = [{ type: 'open', at: openAt, leftMs: L }];
  for (const [k, ms] of THRESHOLDS) if (ms < L) ev.push({ type: 'closing', thr: k, at: closeAt - ms, leftMs: ms });
  ev.push({ type: 'closed', at: closeAt, leftMs: 0 }); return ev;
}
const fmtLeft = (ms: number, en: boolean) => { const d = Math.round(ms / S.DAY * 100) / 100; if (ms >= S.DAY && ms % S.DAY === 0) return en ? `${ms / S.DAY} day${ms / S.DAY > 1 ? 's' : ''}` : `${ms / S.DAY} gün`; if (ms >= 3600_000 && ms % 3600_000 === 0) return en ? `${ms / 3600_000} hour${ms >= 7200_000 ? 's' : ''}` : `${ms / 3600_000} saat`; if (ms >= 3600_000) return en ? `${Math.round(ms / 3600_000)} hours` : `${Math.round(ms / 3600_000)} saat`; void d; return en ? `${Math.round(ms / 60_000)} minutes` : `${Math.round(ms / 60_000)} dakika`; };
const fmtDate = (t: number) => new Date(t + 3 * 3600_000).toISOString().slice(8, 10) + '.' + new Date(t + 3 * 3600_000).toISOString().slice(5, 7) + ' ' + new Date(t + 3 * 3600_000).toISOString().slice(11, 16);
export function compose(scope: Scope, periodId: string, e: AlertEvent, closeAt: number, pending: number): { tr: string; en: string } {
  const mk = scope === 'clan' ? ['Klan', 'Clan'] : ['Online', 'Online']; const pt = pending > 0 ? [` Bekleyen teklif: ${pending}.`, ` Pending offers: ${pending}.`] : ['', '']; const end = [` Bitiş: ${fmtDate(closeAt)} (İstanbul).`, ` Ends: ${fmtDate(closeAt)} (Istanbul time).`]; void periodId;
  if (e.type === 'closed') return { tr: `${mk[0]} transfer dönemi kapandı. Sonraki dönemde yeni işlem yapabilirsin; ön anlaşma ve takip açık.`, en: `The ${mk[1]} transfer window has closed. You can still scout, watch and pre-agree.` };
  if (e.type === 'open') return { tr: `${mk[0]} transfer dönemi açıldı. Kapanmasına ${fmtLeft(e.leftMs, false)} var.${end[0]}${pt[0]}`, en: `The ${mk[1]} transfer window is open. ${fmtLeft(e.leftMs, true)} left.${end[1]}${pt[1]}` };
  return { tr: `${mk[0]} transfer döneminin kapanmasına ${fmtLeft(e.leftMs, false)} kaldı.${end[0]}${pt[0]}`, en: `The ${mk[1]} transfer window closes in ${fmtLeft(e.leftMs, true)}.${end[1]}${pt[1]}` };
}
export interface AlertDeps { store: Store; now: () => number; win: TransferWindows; push: () => PushService | undefined; recipients: (scope: Scope) => Promise<number[]>; pending: (scope: Scope, uid: number) => Promise<number>; enabled: () => Promise<boolean> }

export class TransferAlerts {
  constructor(private d: AlertDeps) {}
  /** Bir kapsamın "güncel dönemi": açıksa içindeki dönem; kapalıysa son 6 saatte kapanan dönem (kapandı olayı için). */
  private async period(scope: Scope, now: number) {
    const st = await this.d.win.status(scope, now); if (st.open) return { periodId: st.periodId, openAt: st.openAt!, closeAt: st.closeAt! };
    for (let h = 1; h <= 6; h++) { const s2 = await this.d.win.status(scope, now - h * 3600_000); if (s2.open && s2.closeAt! <= now) return { periodId: s2.periodId, openAt: s2.openAt!, closeAt: s2.closeAt! }; }
    return undefined;
  }
  async run(): Promise<{ sent: string[]; logged: string[] }> {
    const out = { sent: [] as string[], logged: [] as string[] }; if (S.transferMode.alwaysOpen) return out; /* V4.3.47: dönem yok → dönem bildirimi yok */ const push = this.d.push(); if (!push || !(await this.d.enabled())) return out; const now = this.d.now();
    for (const scope of ['online', 'clan'] as Scope[]) {
      const p = await this.period(scope, now); if (!p) continue; const evs = eventsFor(p.openAt, p.closeAt).filter((e) => e.at <= now); if (!evs.length) continue;
      const cur = evs[evs.length - 1]; if (now - cur.at > (cur.type === 'closed' ? 6 * 3600_000 : Math.max(5 * 60_000, Math.min(cur.leftMs / 2, 3600_000)))) { for (const e of evs) await this.d.store.kvPutIfAbsent(`twn:${p.periodId}:${e.type}${e.thr || ''}`, { at: now, sent: false }); continue; } // bayat: yalnız kayda al
      for (const e of evs.slice(0, -1)) await this.d.store.kvPutIfAbsent(`twn:${p.periodId}:${e.type}${e.thr || ''}`, { at: now, sent: false }); out.logged.push(`${p.periodId}`);
      const key = `twn:${p.periodId}:${cur.type}${cur.thr || ''}`; if (!(await this.d.store.kvPutIfAbsent(key, { at: now, sent: true }))) continue;
      for (const uid of await this.d.recipients(scope)) { const pend = cur.type === 'closed' ? 0 : await this.d.pending(scope, uid); const t = compose(scope, p.periodId, cur, p.closeAt, pend); await push.notify(uid, `${p.periodId}:${scope}:${cur.type}${cur.thr || ''}`, { tpl: 'transferWin', go: scope === 'clan' ? 'clan' : 'gmarket', params: { tr: t.tr, en: t.en }, ack: true }).catch(() => undefined); }
      out.sent.push(key);
    }
    return out;
  }
}
