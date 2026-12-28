/** Kayıt güvenliği: şema sürümü, sağlama toplamı, çift aşamalı (atomik) yazım, dönen yedekler, bozuk kayıt kurtarma ve cihaz çakışması.
 *  Bağımlılığı yok (state.ts içe aktarır). Eski düz kayıt (fi-save-v1) migration ile aynen okunur ve zarfa dönüştürülür. */
import { checksum } from '@fi/shared';
import { pack, unpack, isPacked, compactNow, compactLater } from './packStore';
export const SCHEMA = 2;
export const MAIN = 'fi-save-v2', TMP = 'fi-save-tmp', LEGACY = 'fi-save-v1', BAK = (i: number) => `fi-bak-${i}`, META = 'fi-save-meta', BACKUPS = 3, BACKUP_EVERY_MS = 5 * 60_000;

export interface Envelope { schema: number; rev: number; ts: number; device: string; sum: string; data: string }
export interface SaveStatus { ok: boolean; lastError: string | null; lastOkAt: number; rev: number; recovered: 'none' | 'backup' | 'legacy'; backups: { slot: number; ts: number; rev: number }[]; failures: number }
export const status: SaveStatus = { ok: true, lastError: null, lastOkAt: 0, rev: 0, recovered: 'none', backups: [], failures: 0 };
const listeners = new Set<(s: SaveStatus) => void>(); export const onStatus = (f: (s: SaveStatus) => void) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => listeners.forEach((f) => f({ ...status }));

export { checksum };

const store = (): Storage | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
export const deviceId = (): string => { const ls = store(); if (!ls) return 'srv'; let d = ls.getItem('fi-device'); if (!d) { d = 'd' + Math.random().toString(36).slice(2, 10); try { ls.setItem('fi-device', d); } catch { /* */ } } return d; };

export function seal(json: string, rev: number, now = Date.now()): Envelope { return { schema: SCHEMA, rev, ts: now, device: deviceId(), sum: checksum(json), data: json }; }
/** Zarfı doğrular; geçerliyse JSON metnini döndürür. */
export function open(raw: string | null): { ok: true; env: Envelope; json: string } | { ok: false; why: string } {
  if (!raw) return { ok: false, why: 'empty' };
  let env: Envelope; try { env = JSON.parse(unpack(raw) ?? ''); } catch { return { ok: false, why: 'corrupt_json' }; }
  if (!env || typeof env !== 'object' || typeof env.data !== 'string' || typeof env.sum !== 'string') return { ok: false, why: 'bad_envelope' };
  if (env.schema > SCHEMA) return { ok: false, why: 'newer_schema' };
  if (checksum(env.data) !== env.sum) return { ok: false, why: 'checksum' };
  try { JSON.parse(env.data); } catch { return { ok: false, why: 'corrupt_data' }; }
  return { ok: true, env, json: env.data };
}

const readMeta = (): { rev: number; lastBackup: number } => { try { return JSON.parse(store()?.getItem(META) || '') || { rev: 0, lastBackup: 0 }; } catch { return { rev: 0, lastBackup: 0 }; } };
const writeMeta = (m: { rev: number; lastBackup: number }) => { try { store()?.setItem(META, JSON.stringify(m)); } catch { /* */ } };

function refreshBackups() { const ls = store(); status.backups = []; if (!ls) return; for (let i = 1; i <= BACKUPS; i++) { const o = open(ls.getItem(BAK(i))); if (o.ok) status.backups.push({ slot: i, ts: o.env.ts, rev: o.env.rev }); } }

/** Dönen yedek: 1 en yeni. Yalnız geçerli ana kayıt yedeklenir (bozuk kayıt iyi yedeği ezmez). */
function rotate(prevRaw: string | null, now: number) {
  const ls = store(); if (!ls || !prevRaw || !open(prevRaw).ok) return;
  const put = (k: string, v: string) => { try { ls.setItem(k, v); } catch { try { ls.setItem(k, isPacked(v) ? v : pack(v)); } catch { /* */ } } }; // yer darsa yedek sıkıştırılarak tutulur
  for (let i = BACKUPS; i > 1; i--) { const v = ls.getItem(BAK(i - 1)); if (v) put(BAK(i), v); }
  put(BAK(1), prevRaw);
  const m = readMeta(); m.lastBackup = now; writeMeta(m);
}

/** Bu oturumda düz metin sığmadıysa ana kayıt sıkıştırılarak yazılır (yeni oturumda yeniden düz denenir). */
let tight = false;
/** Atomik yazım: önce geçici anahtara yaz, geri okuyup doğrula, sonra ana kayda al. Hata görünür (status + dönüş değeri). */
export function write(json: string, opts: { force?: boolean; now?: number } = {}): { ok: boolean; error?: string } {
  const ls = store(); const now = opts.now ?? Date.now();
  if (!ls) { status.ok = false; status.lastError = 'no_storage'; status.failures++; emit(); return { ok: false, error: 'no_storage' }; }
  const meta = readMeta(); const rev = meta.rev + 1; const env = seal(json, rev, now); const plain = JSON.stringify(env); let raw = tight ? pack(plain) : plain;
  const commit = (viaTmp: boolean) => {
    if (viaTmp) { ls.setItem(TMP, raw); const back = open(ls.getItem(TMP)); if (!back.ok || back.json !== json) throw new Error('verify_failed'); }
    const prev = ls.getItem(MAIN);
    if (viaTmp && prev && (opts.force || now - meta.lastBackup >= BACKUP_EVERY_MS)) { rotate(prev, now); setTimeout(() => { void compactLater(); }, 3000); }
    ls.setItem(MAIN, raw); try { ls.removeItem(TMP); } catch { /* */ }
  };
  const isQuota = (e: any) => e?.name === 'QuotaExceededError' || e?.name === 'NS_ERROR_DOM_QUOTA_REACHED' || /quota|storage/i.test(String(e?.message));
  try {
    try { commit(true); }
    catch (e: any) {
      if (!isQuota(e)) throw e;
      // V4.3.241: depolama dolu → önce hiçbir şey silmeden yer aç: yedek/arşivleri sıkıştır; yetmezse ana kaydı da sıkıştırarak yaz.
      try { ls.removeItem(TMP); } catch { /* */ }
      let fit = false; if (compactNow() > 0) try { commit(true); fit = true; } catch (e1: any) { if (!isQuota(e1)) throw e1; }
      if (!fit) { try { ls.removeItem(TMP); } catch { /* */ } tight = true; raw = pack(plain); try { commit(true); fit = true; } catch (e1: any) { if (!isQuota(e1)) throw e1; } }
      if (!fit) {
      // Depolama dolu: önce eski yedekleri sırayla boşalt (en eskiden), geçici kaydı kaldır, sonra doğrudan ana kayda yaz. Ana kayıt asla önceden silinmez.
      let done = false; try { ls.removeItem(TMP); } catch { /* */ }
      for (let i = BACKUPS; i >= 1 && !done; i--) { try { ls.removeItem(BAK(i)); } catch { /* */ } try { commit(i > 1); done = true; } catch (e2: any) { if (!isQuota(e2)) throw e2; } }
      if (!done) { try { commit(false); done = true; } catch { /* */ } }
      if (!done) throw e;
      }
    }
    writeMeta({ rev, lastBackup: readMeta().lastBackup });
    status.ok = true; status.lastError = null; status.lastOkAt = now; status.rev = rev; refreshBackups(); emit(); return { ok: true };
  } catch (e: any) {
    try { ls.removeItem(TMP); } catch { /* */ }
    const name = isQuota(e) ? 'quota' : String(e?.message || 'write_failed');
    status.ok = false; status.lastError = name; status.failures++; emit(); return { ok: false, error: name };
  }
}

/** Yükleme sırası: ana kayıt → yarım kalmış geçici kayıt → dönen yedekler → eski düz kayıt (migration). Hiçbiri yoksa null. */
/** Bekleyen (geciktirilmiş) yazmayı diske indirir; depolamayı okuyan her işlem önce bunu çağırır. */
let flushHook: (() => void) | null = null; let discardHook: (() => void) | null = null; export const setFlushHook = (f: () => void, d?: () => void) => { flushHook = f; discardHook = d || null; };
export function read(): { json: string; from: 'main' | 'tmp' | 'backup' | 'legacy'; slot?: number } | null {
  const ls = store(); if (!ls) return null;
  const tryKey = (k: string) => { const o = open(ls.getItem(k)); return o.ok ? o : null; };
  const m = tryKey(MAIN); const t = tryKey(TMP);
  // elektrik kesintisi: geçici kayıt ana kayıttan yeniyse (yazım tamamlanmamış) onu al
  if (t && (!m || t.env.rev > m.env.rev)) { status.recovered = m ? 'none' : 'backup'; return { json: t.json, from: 'tmp' }; }
  if (m) { status.recovered = 'none'; return { json: m.json, from: 'main' }; }
  for (let i = 1; i <= BACKUPS; i++) { const b = tryKey(BAK(i)); if (b) { status.recovered = 'backup'; status.lastError = 'main_corrupt_recovered'; return { json: b.json, from: 'backup', slot: i }; } }
  const legacy = ls.getItem(LEGACY);
  if (legacy) { try { JSON.parse(legacy); status.recovered = 'legacy'; return { json: legacy, from: 'legacy' }; } catch { status.lastError = 'legacy_corrupt'; } }
  return null;
}
export function init(): SaveStatus { const m = readMeta(); status.rev = m.rev; refreshBackups(); return { ...status }; }
export function restoreBackup(slot: number): string | null { const o = open(store()?.getItem(BAK(slot)) ?? null); if (!o.ok) return null; const r = write(o.json, { force: true }); return r.ok ? o.json : null; }
export function wipeAll() { try { discardHook?.(); } catch { /* */ } const ls = store(); if (!ls) return; for (const k of [MAIN, TMP, LEGACY, META, ...Array.from({ length: BACKUPS }, (_, i) => BAK(i + 1))]) { try { ls.removeItem(k); } catch { /* */ } } status.backups = []; }
export function exportText(): string | null { try { flushHook?.(); } catch { /* */ } const ls = store(); return unpack(ls?.getItem(MAIN) ?? null); }
export function importText(text: string): { ok: boolean; json?: string; why?: string } { const o = open(text); if (o.ok) return { ok: true, json: o.json }; try { JSON.parse(text); return { ok: true, json: text }; } catch { return { ok: false, why: (o as any).why }; } }

/** İki cihaz çakışması: bulut/uzak kayıt ile yerel kayıt karşılaştırılır; sessizce ezilmez. */
export type Conflict = { kind: 'same' | 'local_newer' | 'remote_newer' | 'diverged'; localRev: number; remoteRev: number };
export function compare(local: { rev: number; ts: number; device: string; sum: string }, remote: { rev: number; ts: number; device: string; sum: string }): Conflict {
  if (local.sum === remote.sum) return { kind: 'same', localRev: local.rev, remoteRev: remote.rev };
  const base = { localRev: local.rev, remoteRev: remote.rev };
  if (local.device === remote.device) return { kind: local.rev >= remote.rev ? 'local_newer' : 'remote_newer', ...base };
  // farklı cihazlar farklı içerik: hangisi "ileride" olduğu güvenle söylenemez → kullanıcıya seçim sun
  return { kind: 'diverged', ...base };
}
export const localMeta = (): { rev: number; ts: number; device: string; sum: string } | null => { try { flushHook?.(); } catch { /* */ } const o = open(store()?.getItem(MAIN) ?? null); return o.ok ? { rev: o.env.rev, ts: o.env.ts, device: o.env.device, sum: o.env.sum } : null; };
