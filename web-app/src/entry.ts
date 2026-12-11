// Masaüstü tarayıcı: oyun, telefon yatay ekranı gibi (sabit mantıksal yükseklik) çalışır ve pencereyi tam kaplar.
// Dokunmatik cihaz / Android uygulaması / ?nostage=1 → doğrudan uygulama.
import { needStage, mountStage } from './stage';
if (needStage()) mountStage(); else import('./main');
