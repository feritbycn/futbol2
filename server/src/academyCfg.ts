import { ACAD_DEFAULTS, validateAcad, type AcadCfg } from '@fi/shared';
import type { Store } from './store';
/** Aşama 31: akademi ayarı (sürümlü, gerekçeli, denetim kaydı). Oyun ilerlemesi istemcide; sunucu yalnız ayarı dağıtır. */
export class AcademyCfgSvc {
  constructor(private store: Store, private now: () => number, private audit: (e: any) => void) {}
  async cfg(): Promise<AcadCfg> { const c = ((await this.store.kvGet('acad:cfg')) as Partial<AcadCfg> | undefined) || {}; return { ...ACAD_DEFAULTS, ...c } as AcadCfg; }
  async setCfg(p: Partial<AcadCfg> & { reason?: string }, by: string): Promise<{ ok: true; cfg: AcadCfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; const { reason, ...rest } = p; const b = await this.cfg(); const n: AcadCfg = { ...b, ...(rest as any) }; const bad = validateAcad(n); if (bad.length) return { ok: false, err: 'invalid:' + bad.join(',') };
    n.version = b.version + 1; n.updatedAt = this.now(); n.by = by; await this.store.kvPut('acad:cfg', n); this.audit({ method: 'GAME', path: 'acad.cfg', admin: by, before: b, after: n, reason: String(reason).trim().slice(0, 300) }); return { ok: true, cfg: n };
  }
}
