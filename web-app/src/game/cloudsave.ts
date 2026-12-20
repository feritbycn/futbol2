import * as SG from './saveguard';
const on = () => import('./online');
export type CloudMeta = { rev: number; ts: number; device: string; sum: string; size: number; savedAt: number };
export type CloudResult = { ok: boolean; error?: string; remote?: CloudMeta; meta?: CloudMeta; status?: number; size?: number };

export async function cloudMeta(): Promise<CloudMeta | null | 'offline'> { const { api, getSess } = await on(); if (!getSess()) return 'offline'; const r = await api('GET', '/api/cloudsave/meta'); return r.ok ? r.data.meta : 'offline'; }
/** Yerel kaydı buluta yazar. Sunucu sürümü başkası tarafından değişmişse çakışma döner; kullanıcı seçmeden ezilmez. */
/** V4.3.141: hesap değişimi/çıkış sırasında eski hesabın otomatik kayıtları buluta yazılmasın. */
let syncLocked = false; export const lockSync = (v: boolean) => { syncLocked = v; }; export const isSyncLocked = () => syncLocked;
export async function cloudPush(baseRev: number, force = false): Promise<CloudResult> {
  if (syncLocked) return { ok: false, error: 'locked' };
  const { api, getSess } = await on(); if (!getSess()) return { ok: false, error: 'offline' };
  const raw = SG.exportText(); const o = SG.open(raw); if (!o.ok) return { ok: false, error: 'local_invalid' };
  const r = await api('PUT', '/api/cloudsave', { baseRev, force, env: o.env }, undefined, { gzipOver: 150_000 });
  if (r.ok) { try { localStorage.setItem('fi-cloud-rev', String(r.data.meta.rev)); } catch { /* */ } return { ok: true, meta: r.data.meta }; }
  return { ok: false, error: r.data?.error || 'failed', remote: r.data?.remote, status: r.status, size: raw?.length };
}
export const knownRev = () => { try { return Number(localStorage.getItem('fi-cloud-rev') || 0); } catch { return 0; } };
/** Bulut kaydını indirir, doğrular ve YEREL kaydı önce yedekleyip değiştirir. Dönüş: yeni kaydın JSON metni. */
export async function cloudPull(): Promise<{ ok: boolean; json?: string; error?: string }> {
  const { api, getSess } = await on(); if (!getSess()) return { ok: false, error: 'offline' };
  const r = await api('GET', '/api/cloudsave'); if (!r.ok) return { ok: false, error: r.data?.error || 'failed' };
  const chk = SG.open(JSON.stringify({ schema: r.data.schema, rev: r.data.rev, ts: r.data.ts, device: r.data.device, sum: r.data.sum, data: r.data.data })); if (!chk.ok) return { ok: false, error: 'remote_corrupt' };
  const cur = SG.exportText(); if (cur) { /* mevcut yerel kayıt dönen yedeğe girer */ SG.write(JSON.parse(cur).data, { force: true }); }
  let merged = chk.json; try { const loc = cur ? JSON.parse(cur).data : null; if (loc) merged = (await import('./notifLog')).mergeSaveJson(chk.json, typeof loc === 'string' ? loc : JSON.stringify(loc)); } catch { /* */ }
  const w = SG.write(merged, { force: true }); if (!w.ok) return { ok: false, error: w.error };
  try { localStorage.setItem('fi-cloud-rev', String(r.data.meta.rev)); } catch { /* */ }
  return { ok: true, json: merged };
}
/** Açılışta/girişte: yerel ve bulut karşılaştırılır. 'diverged' ise kullanıcıya seçim gösterilir. */
export async function checkConflict(): Promise<{ kind: SG.Conflict['kind'] | 'offline' | 'no_remote'; remote?: CloudMeta }> {
  const m = await cloudMeta(); if (m === 'offline') return { kind: 'offline' }; if (!m) return { kind: 'no_remote' };
  const lm = SG.localMeta(); if (!lm) return { kind: 'remote_newer', remote: m };
  if (lm.sum === m.sum) return { kind: 'same', remote: m };
  const known = knownRev(); if (known === m.rev) return { kind: 'local_newer', remote: m }; // bulut son bildiğimiz sürüm: yerel ilerlemiş
  return { kind: SG.compare(lm, m).kind === 'same' ? 'same' : 'diverged', remote: m };
}
