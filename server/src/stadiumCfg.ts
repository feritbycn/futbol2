// Kademeli stadyum ayarları (yönetim paneli): seviye kapasiteleri, geliştirme sayıları, altın maliyetleri, taraftar/memnuniyet etkileri. Kullanıcı ilerlemesi (seviye/ilerleme) burada tutulmaz; ayar değişince silinmez.
import express from 'express';
import * as S from '@fi/shared';
import type { Store } from './store';
export class StadiumCfgService {
  constructor(private store: Store) {}
  async cfg(): Promise<S.StadTierCfg> { return S.mergeStadTierCfg(await this.store.kvGet('stadtiercfg')); }
  async setCfg(o: any): Promise<S.StadTierCfg> { const c = S.mergeStadTierCfg({ ...(await this.cfg()), ...(o || {}) }); await this.store.kvPut('stadtiercfg', c); return c; }
}
export function registerStadiumCfg(app: express.Express, svc: StadiumCfgService, admin: express.RequestHandler) {
  app.get('/api/stadium/config', async (_q, r) => r.json({ cfg: await svc.cfg(), tiers: S.STAD_TIERS.map((t) => ({ lvl: t.lvl, img: t.img, tr: t.tr, en: t.en })) }));
  app.get('/admin/stadium-cfg', admin, async (_q, r) => r.json(await svc.cfg())); app.put('/admin/stadium-cfg', admin, async (q, r) => r.json(await svc.setCfg(q.body)));
}
