// V4.3.125 Aşama 8: yönetici seviyesinin TEK doğruluk kaynağı = sunucuda kabul edilen XP (`mxp:{uid}.accepted`) → `level:{uid}`.
// İstemcinin bildirdiği profil seviyesi (`prof.level`) veya eski `User.managerLevel` alanı ASLA seviye kapısı/gösterim kaynağı değildir.
import * as S from '@fi/shared';
import type { Store } from './store';
export async function levelOf(store: Pick<Store, 'kvGet'>, uid: number): Promise<number> {
  const v = Number(await store.kvGet(`level:${uid}`)); if (Number.isFinite(v) && v >= 1) return Math.min(200, Math.floor(v));
  const m = (await store.kvGet(`mxp:${uid}`)) as { accepted?: number } | undefined; if (m && Number(m.accepted) > 0) { let lv = 1; while (lv < 200 && S.totalXpToReach(lv + 1) <= Number(m.accepted)) lv++; return lv; }
  return 1;
}
