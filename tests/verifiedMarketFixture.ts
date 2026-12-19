// Sunucu tarafından oluşturulmuş kartları yalnız test belleğine yerleştirir.
import type { GlobalMarket } from '../server/src/gmarket';
export async function seedMarketCard(g: GlobalMarket, uid: string, card: any) {
  const st = (g as any).store;
  if (!await st.kvGet('cardreg:'+card.id)) await st.kvPut('cardreg:'+card.id,{owner:uid,legacy:false,card,hist:[]});
}
