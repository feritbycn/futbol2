// Aşama 14: ana oyun parası etiketi TL → $. Değerler 1:1 aynı kalır (bakiye silinmez/azalmaz); yalnız GÖSTERİM etiketi değişir.
// Eski olaylar (geçiş anından önce) kendi etiketiyle (TL) kalır; asla $ olarak yeniden etiketlenmez. Depolama kimliği 'TL' defter içinde değişmez (geri alma/uyumluluk).
import type { Store } from './store';
export interface CurMig { id: string; since: number; from: 'TL'; symbol: '$'; factor: 1; by: string; reason: string; backupKey: string; players: number; totalBefore: number; totalAfter: number }
export class CurrencyMig {
  constructor(private store: Store, private now: () => number, private audit?: (e: any) => void) {}
  async view(): Promise<CurMig | null> { return ((await this.store.kvGet('eco:currency')) as CurMig | undefined) || null; }
  async since(): Promise<number> { return (await this.view())?.since ?? Number.MAX_SAFE_INTEGER; }
  /** Tekrarlanabilir: aynı kimlikle ikinci çalıştırma hiçbir şey değiştirmez. Önce yedek (oyuncu bakiyeleri), sonra kayıt, sonra doğrulama (toplam aynı). */
  async migrate(by: string, reason: string, id = 'MIG-TL-USD-1'): Promise<{ ok: boolean; err?: string; dup?: boolean; mig?: CurMig }> {
    if ((reason || '').trim().length < 3) return { ok: false, err: 'reason_required' }; const cur = await this.view(); if (cur) return { ok: true, dup: true, mig: cur };
    const profs = (await this.store.kvList('prof:')) as { key: string; value: any }[]; const snap = profs.map((p) => ({ k: p.key, money: Number(p.value?.money) || 0 })); const total = snap.reduce((a, b) => a + b.money, 0);
    const backupKey = `eco:currency:backup:${id}`; await this.store.kvPut(backupKey, { at: this.now(), by, rows: snap });
    const after = ((await this.store.kvList('prof:')) as { key: string; value: any }[]).reduce((a, p) => a + (Number(p.value?.money) || 0), 0); if (after !== total) return { ok: false, err: 'verify_failed' };
    const mig: CurMig = { id, since: this.now(), from: 'TL', symbol: '$', factor: 1, by, reason, backupKey, players: snap.length, totalBefore: total, totalAfter: after };
    if (!(await this.store.kvPutIfAbsent('eco:currency', mig))) return { ok: true, dup: true, mig: (await this.view())! };
    this.audit?.({ method: 'GAME', path: 'eco.currency.migrate', admin: by, before: { label: 'TL' }, after: { label: '$', factor: 1, players: snap.length, total }, reason, status: 200 }); return { ok: true, mig };
  }
  /** Geri alma: yalnız etiket kaydını kaldırır (bakiyelere dokunulmaz; çünkü hiç değişmedi). */
  async rollback(by: string, reason: string): Promise<{ ok: boolean; err?: string }> {
    if ((reason || '').trim().length < 3) return { ok: false, err: 'reason_required' }; const cur = await this.view(); if (!cur) return { ok: false, err: 'not_migrated' };
    await this.store.kvDel('eco:currency'); this.audit?.({ method: 'GAME', path: 'eco.currency.rollback', admin: by, before: { label: '$' }, after: { label: 'TL' }, reason, status: 200 }); return { ok: true };
  }
}
