import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('5/20: Android tam ekran yapılandırması (statik; gerçek cihaz testi ayrı)', () => {
  it('tema: lacivert pencere/çubuklar, tam ekran, çentik shortEdges; açılış teması da aynı', () => {
    const st = rd('web-app/android/app/src/main/res/values/styles.xml'); expect(st).toContain('gameNavy'); expect(st).toContain('windowLayoutInDisplayCutoutMode'); expect((st.match(/windowFullscreen/g) || []).length).toBeGreaterThanOrEqual(2); expect(rd('web-app/android/app/src/main/res/values/colors.xml')).toContain('#081326');
  });
  it('MainActivity: edge-to-edge + immersive sticky; resume/focus ile yeniden uygulanır', () => {
    const j = rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/MainActivity.java'); expect(j).toContain('setDecorFitsSystemWindows(w, false)'); expect(j).toContain('BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE'); expect(j).toContain('onResume'); expect(j).toContain('onWindowFocusChanged'); expect(j).toContain('setBackgroundColor');
  });
  it('Capacitor: koyu lacivert arka plan, splash CENTER_CROP (esneme yok) ve tam ekran', () => { const c = JSON.parse(rd('web-app/capacitor.config.json')); expect(c.backgroundColor).toBe('#081326'); expect(c.plugins.SplashScreen).toMatchObject({ androidScaleType: 'CENTER_CROP', splashFullScreen: true, splashImmersive: true, backgroundColor: '#081326' }); });
  it('manifest: yatay iki yön (sensorLandscape)', () => { expect(rd('web-app/android/app/src/main/AndroidManifest.xml')).toContain('sensorLandscape'); });
});
describe('6/20: web tam ekran / viewport (statik)', () => {
  it('koyu lacivert zemin, 100dvh, safe-area, yatay splash', () => {
    const c = rd('web-app/src/styles.css'); expect(c).toContain('--navy:#081326'); expect(c).toContain('100dvh'); expect(c).toMatch(/safe-area-inset-left/); expect(c).toContain('var(--sp)');
    expect(rd('web-app/index.html')).toContain('viewport-fit=cover'); expect(rd('web-app/src/screens/onboarding.tsx')).toContain('launch-16x9.webp');
  });
  it('Android splash artık varsayılan beyaz yer tutucu değil (boyut sınırı)', async () => { const fs = await import('node:fs'); const sz = fs.statSync(new URL('../web-app/android/app/src/main/res/drawable-xxhdpi/splash.webp', import.meta.url)).size; expect(sz).toBeGreaterThan(100_000); });
  it('yeniden boyutlandırma maç/otomatik zamanlayıcıyı tetiklemez (resize dinleyicisi yalnız yerleşim)', () => { const m = rd('web-app/src/game/matchservice.ts'); expect(m).not.toMatch(/addEventListener\('resize'/); });
});
describe('7/20: üst header yapısı (statik)', () => {
  it('zil header sağında (gerçek okunmamış sayı), thead içinde zil yok; bakiyede kompakt + tam tutar', () => {
    const c = rd('web-app/src/ui/common.tsx'); expect(c).toContain('hdr-bell'); expect(c).toMatch(/notifCount/); expect(c).toContain('fullNum(s.money)'); expect(c).toContain('aria-expanded={open}');
    const head = c.slice(c.indexOf('export function TopBar')); expect(head).not.toContain("go('notifications')");
  });
  it('yatay dokunmatik: tek satır, sol/orta/sağ sırası, Ayarlar üstten kalkar', () => { const s = rd('web-app/src/styles.css'); expect(s).toContain('.thead .rbtn.set{display:none}'); expect(s).toContain('.hdr-club{order:1'); expect(s).toContain('.hdr-bell{order:4}'); });
});
describe('8/20: sol menü (statik)', () => {
  it('menü sırası kesin; Ayarlar ayrı ve altta; rozet gerçek kayıttan', () => {
    const c = rd('web-app/src/ui/common.tsx'); const m = c.match(/export const NAV_ITEMS[^\n]*\n/)![0]; const ids = [...m.matchAll(/'([a-z]+)', '[a-z]+', 'nav\.[a-zA-Z]+'/g)].map((x) => x[1]).concat(m.includes("['center'") ? [] : []);
    expect(m).toMatch(/TABS, FRIENDS_ITEM, \['arena', 'arena', 'nav\.arena'\], \['transfer', 'swap', 'nav\.market'\], \['center', 'grid', 'nav\.center'\]/); expect(c).toContain("const FRIENDS_ITEM: [string, string, string] = ['friends', 'friends', 'nav.friends']"); /* V4.0.6: Klan ile Kulüp Merkezi arasında Arkadaşlarım */ void ids;
    expect(rd('web-app/src/ui/common.tsx')).toMatch(/TABS[^\n]*\['home'[^\n]*\['team'[^\n]*\['matches'[^\n]*\['clan'/); expect(c).toContain('nav-set'); expect(c).toContain("NL.pending(s).filter((x) => x.cat === 'transfer')");
    expect(rd('web-app/src/styles.css')).toContain('.nav-main{flex-direction:column;overflow-y:auto');
  });
});
describe('9/20: ana sayfa (statik)', () => {
  it('iki gerçek sütun, Transfer kısayolu yerine Stadyum, devam eden maç kartı aynı kartta, ayrı resume kutusu yok', () => {
    const m = rd('web-app/src/screens/main.tsx'); const h = m.slice(m.indexOf('export function Home()'), m.indexOf('function Assistant()'));
    expect(h).toContain('home2'); expect(h).toContain('hcol-l'); expect(h).toContain('hcol-r'); expect(h).toContain("['stadium', 'stadium', 'more.stadium']"); expect(h).not.toContain("['transfer', 'swap', 'nav.transfer']"); expect(h).toContain('hero-live'); expect(h).not.toMatch(/liveMatchId\(\) && <div className="card"/);
    expect(h).toContain('openMatch(lvm.id)'); expect(h).not.toContain("go('matchsummary'"); /* V4.3.217: süren maç özet ekranına gitmez */ expect(h).toContain('<HomeMatchCard />'); expect(rd('web-app/src/ui/HomeMatchCard.tsx')).toContain("go('seasonEnd')");
  });
});
describe('13/20: genel yatay denetim kuralları (statik)', () => {
  it('başlıklar tam satır, sarmalayıcı div tam genişlik', () => { const s = rd('web-app/src/styles.css'); expect(s).toContain('.content>.set-h,.content>.sec'); expect(s).toContain('.content>div:not([class])'); });
});

import { readFileSync as __rf, existsSync as __ex } from 'node:fs';
describe('çökme raporu kaldırıldı', () => {
  it('CrashApp/CrashReportActivity yok, manifest temiz', () => {
    const d = '../web-app/android/app/src/main/'; expect(__ex(new URL(d + 'java/com/futbolimparatorlugu/app/CrashApp.java', import.meta.url))).toBe(false); expect(__ex(new URL(d + 'java/com/futbolimparatorlugu/app/CrashReportActivity.java', import.meta.url))).toBe(false);
    const mf = __rf(new URL(d + 'AndroidManifest.xml', import.meta.url), 'utf8'); expect(mf).not.toContain('Crash');
  });
});

describe('klan bölümü seviye kilidi', () => {
  it('menajer seviyesi minLevel (5) altında klan ekranı kilitli; seviye gerekçesi yazılır; sunucuya istek atılmaz', () => {
    const c = __rf(new URL('../web-app/src/screens/clanv2.tsx', import.meta.url), 'utf8'); expect(c).toContain('saveLv < C.CLAN.minLevel'); expect(c).toContain("t('clan.lockedLevel'");
    const i = c.indexOf('saveLv < C.CLAN.minLevel'); expect(i).toBeLessThan(c.indexOf("if (!sess) return")); const tr = JSON.parse(__rf(new URL('../localization/tr.json', import.meta.url), 'utf8')); expect(tr['clan.lockedLevel']).toContain('{n}');
    const cl = __rf(new URL('../web-app/src/game/club.ts', import.meta.url), 'utf8'); expect(cl).toContain('minLevel: 5');
  });
});
