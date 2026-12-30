// V4.3.255 "Bizi Değerlendir": oyunun gerçek Google Play sayfasını açar; puan ve yorum Play'de verilir/değiştirilir. Ödül, zorunluluk ve yönlendirme yoktur, sonuç oyuna dönmez.
import cfg from '../../capacitor.config.json';
import { openStorePage } from './appUpdate';
import { openExternal } from './oauthClient';
/** Paket kimliği tek yerden (Capacitor yapılandırması); Android'de yüklü uygulamanın kendi kimliği kullanılır. */
export const storeUrl = (id: string = cfg.appId): string => `https://play.google.com/store/apps/details?id=${encodeURIComponent(id)}`;
export async function openRating(): Promise<'play' | 'web'> { if (await openStorePage()) return 'play'; openExternal(storeUrl()); return 'web'; }
