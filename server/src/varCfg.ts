// VAR ayarları (yönetim paneli): açık/kapalı, inceleme süresi, animasyon/ses, inceleme türleri, sıklık dengesi. Tüm kullanıcılara (resmî çevrimiçi maçlar dahil) aynı uygulanır; ücret/reklam/seviyeye bağlı değildir.
import express from 'express';
import type { Store } from './store';
const D = { enabled: true, reviewMs: 3500, decisionMs: 4500, animations: true, sound: true, types: { goal: true, penalty: true, red: true, wrongPlayer: true }, freq: { penVarGive: 0.025, penCheckClear: 0.03, redCheckClear: 0.12, goalQuickCheck: 0.22 }, pause: { on: true, goal: 2000, red: 2000, penalty: 6000, injury: 1500, halftime: 15000, halftimeClosed: 5000, start: 2000, end: 3000 } };
const num = (v: any, a: number, b: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
export function mergeVar(o: any) { const x = o || {}; return { enabled: x.enabled !== false, reviewMs: Math.round(num(x.reviewMs, 3000, 6000, D.reviewMs)), decisionMs: Math.round(num(x.decisionMs, 2500, 8000, D.decisionMs)), animations: x.animations !== false, sound: x.sound !== false,
  types: { goal: x.types?.goal !== false, penalty: x.types?.penalty !== false, red: x.types?.red !== false, wrongPlayer: x.types?.wrongPlayer !== false },
  freq: { penVarGive: num(x.freq?.penVarGive, 0, 0.2, D.freq.penVarGive), penCheckClear: num(x.freq?.penCheckClear, 0, 0.3, D.freq.penCheckClear), redCheckClear: num(x.freq?.redCheckClear, 0, 0.5, D.freq.redCheckClear), goalQuickCheck: num(x.freq?.goalQuickCheck, 0, 0.6, D.freq.goalQuickCheck) },
  pause: { on: x.pause?.on !== false, ...(Object.fromEntries(Object.entries(D.pause).filter(([k]) => k !== 'on').map(([k, d]) => [k, Math.round(num(x.pause?.[k], 0, 60000, d as number))])) as any) } as typeof D.pause }; }
export class VarCfgService { constructor(private store: Store) {}
  async cfg() { return mergeVar(await this.store.kvGet('varcfg')); }
  async setCfg(o: any) { const cur = await this.cfg(); const c = mergeVar({ ...cur, ...(o || {}), types: { ...cur.types, ...(o?.types || {}) }, freq: { ...cur.freq, ...(o?.freq || {}) }, pause: { ...cur.pause, ...(o?.pause || {}) } }); await this.store.kvPut('varcfg', c); return c; } }
export function registerVarCfg(app: express.Express, svc: VarCfgService, admin: express.RequestHandler) {
  app.get('/api/var/config', async (_q, r) => r.json({ cfg: await svc.cfg() }));
  app.get('/admin/var-cfg', admin, async (_q, r) => r.json(await svc.cfg())); app.put('/admin/var-cfg', admin, async (q, r) => r.json(await svc.setCfg(q.body)));
}
