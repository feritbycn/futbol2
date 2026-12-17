import { GlobalMarket } from '../server/src/gmarket';
/** V4.3.44: ilan artık teslim edilecek tam kart ister. Eski testler yalnız özet (snap) verir; test için tutarlı bir kart eklenir (üretimde istemci gerçek kartı gönderir, eksik/tutarsız kart 'bad_card' ile reddedilir). */
const orig = (GlobalMarket.prototype as any).list;
if (!(GlobalMarket.prototype as any).__cardPatched) { (GlobalMarket.prototype as any).list = function (uid: string, o: any) { return orig.call(this, uid, o && o.card === undefined && o.snap ? { ...o, card: { id: o.assetId, name: o.snap.name, ovr: o.snap.ovr, position: o.snap.position, portrait: 'x', stars: 1, level: 1 } } : o); }; (GlobalMarket.prototype as any).__cardPatched = true; }
