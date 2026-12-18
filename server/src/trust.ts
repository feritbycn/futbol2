// V4.3.125 Aşama 2: Çevrimiçi harcanabilir Altın = sunucunun DOĞRULADIĞI bakiye. İstemcinin bildirdiği (prof.money) artışlar
// yalnız sınırlı izin (eşitleme başına ve günlük) kadar güvenilir sayılır; fazlası KARANTİNAYA alınır (harcanamaz, kayıt düşülür, silinmez).
// Sunucunun kendi kredi/borçları (pazar satışı, iade, satın alma) güveni doğrudan günceller.
import type { Store } from './store';
export interface Trust { money: number; lastM: number; day: string; dayGain: number; quar: number; v: 1 }
const key = (uid: number | string) => `trust:${uid}`;
const dayOf = (t: number) => new Date(t + 3 * 3_600_000).toISOString().slice(0, 10);
export const TRUST_DEFAULTS = { maxGainPerSync: 5_000_000, maxGainPerDay: 100_000_000 };
/** İstemcinin henüz uygulamadığı sunucu Altın kayıtlarının toplamı (alacak +, borç −). */
export async function pendingGold(store: Store, uid: number | string): Promise<number> { let s = 0; for (const x of await store.kvList(`gm:inb:${uid}:gold-`)) { const a = Number(x.value?.amount); if (Number.isFinite(a)) s += a; } return s; }
export async function getTrust(store: Store, uid: number | string): Promise<Trust | undefined> { return (await store.kvGet(key(uid))) as Trust | undefined; }
/** Harcanabilir üst sınır: kayıt varsa min(istemci bakiyesi, güvenilen); yoksa (henüz bootstrap edilmemiş eski hesap) istemci bakiyesi — ilk eşitlemede bootstrap edilir. */
export async function spendableGold(store: Store, uid: number | string): Promise<number> {
  const pr = (await store.kvGet(`prof:${uid}`)) as { money?: number } | undefined; const pm = Math.max(0, Math.floor(Number(pr?.money) || 0)); const t = await getTrust(store, uid);
  return t ? Math.max(0, Math.min(pm, t.money)) : pm;
}
/** Sunucu kaynaklı değişiklik (doğrulanmış gelir/gider): güveni aynı miktarda günceller (negatife düşmez). */
export async function adjustTrust(store: Store, uid: number | string, delta: number): Promise<void> {
  if (!Number.isSafeInteger(delta) || delta === 0) return; await store.kvUpdate<Trust>(key(uid), (c) => (c ? { ...c, money: Math.max(0, c.money + delta), lastM: Math.max(0, c.lastM + delta) } : undefined));
}
export interface SyncResult { trusted: number; quarantined: number; newExcess: number; gainAccepted: number }
/** Eşitleme: istemci bakiyesi (bekleyen sunucu kayıtları normalize edilerek) güvenle karşılaştırılır. `sus` yönetici güvenlik kaydı yazar. */
export async function applySync(store: Store, uid: number, claimed: number, prev: { money?: number } | undefined, now: number, openJumpDelta: number, lim = TRUST_DEFAULTS): Promise<SyncResult> {
  const pend = await pendingGold(store, uid); const m = Math.max(0, claimed + pend); const out: SyncResult = { trusted: 0, quarantined: 0, newExcess: 0, gainAccepted: 0 };
  await store.kvUpdate<Trust>(key(uid), (c0) => {
    const d = dayOf(now); let t: Trust;
    if (!c0) { // GEÇİŞ: eski hesaplar kaybolmaz — önceki kabul edilmiş bakiye korunur; açık para-sıçraması şüphelerinin tutarı karantinaya ayrılır
      const base = prev?.money !== undefined ? Math.max(0, Math.floor(prev.money) + pend) : Math.min(m, lim.maxGainPerSync); const money = Math.min(m, Math.max(0, base - Math.max(0, openJumpDelta)));
      t = { money, lastM: m, day: d, dayGain: 0, quar: Math.max(0, m - money), v: 1 }; out.newExcess = prev?.money === undefined ? t.quar : 0; out.gainAccepted = prev?.money === undefined ? money : 0; out.trusted = t.money; out.quarantined = t.quar; return t;
    }
    t = { ...c0 }; if (t.day !== d) { t.day = d; t.dayGain = 0; }
    const delta = m - t.lastM;
    if (delta < 0) { const spent = -delta, fromQ = Math.min(t.quar, spent); t.quar -= fromQ; t.money = Math.max(0, t.money - (spent - fromQ)); } // harcama önce karantinadan düşer; hiçbir zaman reddedilmez
    else if (delta > 0) { const room = Math.max(0, Math.min(lim.maxGainPerSync, lim.maxGainPerDay - t.dayGain)); const acc = Math.min(delta, room); t.money += acc; t.dayGain += acc; out.gainAccepted = acc; const ex = delta - acc; t.quar += ex; out.newExcess = ex; }
    t.lastM = m; t.money = Math.min(t.money, m); out.trusted = t.money; out.quarantined = t.quar; return t;
  });
  return out;
}
/** Yönetici incelemesiyle karantinayı serbest bırak: güvenilen bakiye, istemcinin son bildirdiğine yükselir (denetim kaydı çağıranda). */
export async function releaseQuarantine(store: Store, uid: number): Promise<boolean> {
  const pr = (await store.kvGet(`prof:${uid}`)) as { money?: number } | undefined; if (pr?.money === undefined) return false; let ok = false;
  await store.kvUpdate<Trust>(key(uid), (c) => { if (!c) return undefined; ok = true; return { ...c, money: Math.max(c.money, Math.floor(pr.money!)), quar: 0 }; }); return ok;
}
