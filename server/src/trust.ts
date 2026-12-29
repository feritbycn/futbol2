// V4.3.130: istemci özeti telemetridir; çevrimiçi Altın yalnız sunucu kaynaklı işlemlerle artar.
import type { Store } from './store';
import { DEFAULT_ECONOMY } from '@fi/shared';
export interface Trust { money: number; lastM: number; day: string; dayGain: number; quar: number; v: 1; credits?: Record<string, 1>; /** V4.3.247: gelirden önce düşülmüş/ödenmemiş harcama dengesi (kazanç doğrulaması net artışı bulur) */ owe?: number; abs?: number }
const key = (uid: number | string) => `trust:${uid}`;
const dayOf = (t: number) => new Date(t + 3 * 3_600_000).toISOString().slice(0, 10);
export const TRUST_DEFAULTS = { maxGainPerSync: 0, maxGainPerDay: 0 };
const fresh = (now = Date.now()): Trust => ({ money: 0, lastM: 0, day: dayOf(now), dayGain: 0, quar: 0, v: 1 });
export async function pendingGold(store: Store, uid: number | string): Promise<number> { let s = 0; for (const x of await store.kvList(`gm:inb:${uid}:gold-`)) { const a = Number(x.value?.amount); if (Number.isSafeInteger(a)) s += a; } return s; }
export async function getTrust(store: Store, uid: number | string): Promise<Trust | undefined> { return (await store.kvGet(key(uid))) as Trust | undefined; }
export async function spendableGold(store: Store, uid: number | string): Promise<number> { return Math.max(0, Math.floor((await getTrust(store, uid))?.money || 0)); }
/** Tek sunucu ödül kimliği = tek kredi. İstemciden çağrılmaz. */
export async function creditVerified(store: Store, uid: number | string, amount: number, ref: string): Promise<boolean> {
  if (!Number.isSafeInteger(amount) || amount <= 0 || !ref) return false;
  let ok = false;
  await store.kvUpdate<Trust>(key(uid), (c) => { const t = c || fresh(); if (t.credits?.[ref] || !Number.isSafeInteger(t.money + amount)) return t; ok = true; return { ...t, money: t.money + amount, lastM: t.lastM + amount, credits: { ...(t.credits || {}), [ref]: 1 } }; });
  return ok;
}
/** Başlangıç yalnız gerçekte sunucuda kayıtlı kulüp için bir kez; eski, hiç doğrulanmamış profil yükseltilmez. */
export async function initVerifiedClub(store: Store, uid: number): Promise<void> {
  if (!(await store.clubOf(uid))) return;
  await creditVerified(store, uid, DEFAULT_ECONOMY.startBudget, 'initial');
}
/** Her harcamada aynı kayıtta atomik kontrol ve düşüm; eşzamanlı pazar/klan borçları eksiye düşemez. */
export async function debitTrust(store: Store, uid: number | string, amount: number): Promise<boolean> {
  if (!Number.isSafeInteger(amount) || amount <= 0) return false; let ok = false;
  await store.kvUpdate<Trust>(key(uid), (c) => { if (!c || c.money < amount) return c; ok = true; return { ...c, money: c.money - amount, lastM: Math.max(0, c.lastM - amount) }; }); return ok;
}
export async function adjustTrust(store: Store, uid: number | string, delta: number): Promise<void> {
  if (!Number.isSafeInteger(delta) || delta === 0) return;
  if (delta < 0) { if (!(await debitTrust(store, uid, -delta))) throw new Error('insufficient_verified_gold'); return; }
  await store.kvUpdate<Trust>(key(uid), (c) => { const t = c || fresh(); if (!Number.isSafeInteger(t.money + delta)) throw new Error('unsafe_gold'); return { ...t, money: t.money + delta, lastM: t.lastM + delta }; });
}
/** Yönetici açık tutar belirler, şüpheyi kapatmak otomatik bir kredi vermez. */
export async function adminTrustPatch(store: Store, uid: number, p: { set?: Record<string, number>; add?: Record<string, number>; capMoney?: number }): Promise<void> {
  if (p.set?.money === undefined && p.add?.money === undefined && p.capMoney === undefined) return;
  await store.kvUpdate<Trust>(key(uid), (c) => { const t = c || fresh(); const n = Math.max(0, Math.min(p.capMoney ?? Number.MAX_SAFE_INTEGER, (p.set?.money ?? t.money) + (p.add?.money ?? 0))); return { ...t, money: n, lastM: Math.max(0, t.lastM + n - t.money), quar: Math.max(0, t.quar - Math.max(0, n - t.money)) }; });
}
export interface SyncResult { trusted: number; quarantined: number; newExcess: number; gainAccepted: number }
export async function applySync(store: Store, uid: number, claimed: number, _prev: { money?: number } | undefined, now: number, _openJumpDelta: number, _lim = TRUST_DEFAULTS): Promise<SyncResult> {
  const pend = await pendingGold(store, uid); const m = Math.max(0, Math.floor(claimed + pend));
  const dirs: any[] = (await store.kvGet(`dir:${uid}`)) || []; const pendingAdminGrant = dirs.some(d => d.status === 'pending' && d.type === 'patch' && (d.params?.set?.money !== undefined || d.params?.add?.money > 0)); const out: SyncResult = { trusted: 0, quarantined: 0, newExcess: 0, gainAccepted: 0 };
  await store.kvUpdate<Trust>(key(uid), (c) => {
    const t = { ...(c || fresh(now)) }; const oldExcess = t.quar;
    // Düşüş, yerel harcamanın çevrimiçi kullanılabilir tutarı yeniden canlandırmasını önler.
    // Sunucu kredileri ve bekleyen teslimatlar lastM ile izlenir; artış asla istemciden kabul edilmez.
    if (!pendingAdminGrant && m < t.money) { t.abs = (t.abs || 0) + t.money - m; t.money = m; } t.lastM = m; t.quar = Math.max(0, m - t.money); t.day = dayOf(now); t.dayGain = 0;
    out.trusted = t.money; out.quarantined = t.quar; out.newExcess = Math.max(0, t.quar - oldExcess); return t;
  }); return out;
}

/** V4.3.247 — Doğrulanmış kazancın güvenilen bakiyeye geçirilmesi (tek atomik işlem). Sonuç asla bildirilen bakiyeyi (claimed) geçmez; güvenilen bakiye yalnız defterdeki gerçek harcama kadar azalır.
 *  Karantinası olan hesapta yerel harcamalar önce doğrulanmış gelirden düşülür: karantinadaki para harcanarak temizlenemez. */
export async function verifyTrust(store: Store, uid: number, o: { claimed: number | null; inc: number; exp: number; /** sunucunun zaten yatırdığı satırlar: yalnız eşitleme sırasında geçici düşmüş tutar geri konur */ srv?: number; /** yedeğe dönüş sonrası yeniden kazanılan (çağıran, düşülen tutar + harcama ile sınırlar) */ re?: number; first: boolean; start: number }): Promise<{ credited: number; money: number; quar: number }> {
  const out = { credited: 0, money: 0, quar: 0 };
  await store.kvUpdate<Trust>(key(uid), (c) => {
    const t = { ...(c || fresh()) }; const cap = o.claimed ?? t.lastM; const m0 = t.money; let want: number;
    if (o.first) { want = Math.max(t.money, o.start + o.inc - o.exp); t.owe = 0; t.abs = 0; } /* ilk değerlendirme: tüm defterin neti; önceki krediler üstüne EKLENMEZ */
    else { const re = o.re || 0; const b = o.inc + re - o.exp - (t.owe || 0) + Math.max(0, (t.abs || 0) - re); const lim = o.inc + re + (o.srv || 0); want = t.money + Math.min(b, lim); t.owe = Math.max(0, -want); t.abs = Math.max(0, b - lim); want = Math.max(0, want); }
    if (!Number.isSafeInteger(want)) want = t.money; t.money = want < m0 ? want : Math.max(m0, Math.min(cap, want)); if (o.claimed !== null) t.lastM = Math.max(t.lastM, cap); t.quar = Math.max(0, (o.claimed ?? t.lastM) - t.money);
    out.credited = t.money - m0; out.money = t.money; out.quar = t.quar; return t;
  }); return out;
}
