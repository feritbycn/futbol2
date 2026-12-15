import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import * as G from '../web-app/src/game/state';
import * as TR from '../web-app/src/game/train';
import { buildWidgetData } from '../web-app/src/game/widget';
import { parseWidgetUrl } from '../web-app/src/game/deepLink';
import { widgetRoute } from '../web-app/src/game/widgetNav';

const A = 'web-app/android/app/src/main/', J = A + 'java/com/futbolimparatorlugu/app/', man = readFileSync(A + 'AndroidManifest.xml', 'utf8'), ren = readFileSync(J + 'WidgetRenderer.java', 'utf8'), plug = readFileSync(J + 'NextMatchWidgetPlugin.java', 'utf8'), act = readFileSync(J + 'MainActivity.java', 'utf8'), tick = readFileSync(J + 'WidgetTickReceiver.java', 'utf8');
const mk = () => G.newSave({ lang: 'tr', username: 'T', guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-1', gender: 'male', colors: ['#123456', '#ffcc00'], emblem: { shape: 1, icon: 1, pattern: 1 }, stadiumName: 'A', slogan: 'x' } } as any);

describe('V4.0.2 Maç widget (veri, yönlendirme, native yapı)', () => {
  it('snapshot gerçek rakip/hafta/hazırlık/kondisyon/antrenman verisinden üretilir', () => {
    const s = mk(); const now = Date.now(); const d = buildWidgetData(s, now); const f = G.myFixture(s)!; expect(['upcoming', 'lineups', 'ready']).toContain(d.state); expect(d.fixtureId).toBe(f.id);
    expect([d.home, d.away].sort()).toEqual([G.clubDef(s, f.home).name, G.clubDef(s, f.away).name].sort()); expect(d.round).toBe(f.round); expect(d.prep).toMatch(/^\d+\/\d+$/); expect(d.fit).toBeGreaterThanOrEqual(0); expect(d.training).toBe(0);
    const p = s.players.find((x) => x.position !== 'GK')!; TR.start(s, [p.id], 'shoot', undefined, 'light', now); expect(buildWidgetData(s, now).training).toBe(1);
  });
  it('takım yok → login, oynanmış maç → finished (skor), gerçek canlı yalnız verilen otoriter canlı durumdan', () => {
    expect(buildWidgetData(null).state).toBe('login'); const s = mk(); const f = G.myFixture(s)!; const live = { fixtureId: f.id, hScore: 2, aScore: 1, minute: 63, ht: false };
    const dl = buildWidgetData(s, Date.now(), live); expect(dl.state).toBe('live'); expect([dl.hScore, dl.aScore, dl.minute]).toEqual([2, 1, 63]); expect(buildWidgetData(s, Date.now(), { ...live, fixtureId: 'baska' }).state).not.toBe('live');
    (s as any).cups = { rights: [], eds: [], archive: [] }; /* Aşama 60: yakın kupa maçı varsa o gösterilir; bu test yalnız lig sonucunu sınar */ (f as any).played = true; (f as any).hg = 3; (f as any).ag = 0; const df = buildWidgetData(s); expect(df.state).toBe('finished'); expect([df.hScore, df.aScore]).toEqual([3, 0]);
  });
  it('snapshot gizli veri içermez', () => { const s: any = mk(); s.email = 'a@b.c'; s.token = 'SECRET'; s.deviceId = 'dev'; const j = JSON.stringify(buildWidgetData(s)); expect(j).not.toMatch(/SECRET|a@b\.c|dev|token|email|money|gems/i); });
  it('hesap kimliği (owner) farklı kulüp/kullanıcıda değişir', () => { const a = buildWidgetData(mk()).owner; const s2: any = mk(); s2.username = 'Baska'; expect(buildWidgetData(s2).owner).not.toBe(a); });
  it('widget bağlantısı: yalnız futbolimp://match, bilinen hedef ve güvenli fixture kimliği', () => {
    expect(parseWidgetUrl('futbolimp://match?to=prep&fixture=F_1')).toEqual({ to: 'prep', fixture: 'F_1' }); expect(parseWidgetUrl('futbolimp://match')).toEqual({ to: 'matches', fixture: '' });
    for (const bad of ['futbolimp://evil?to=prep', 'https://match?to=prep', 'futbolimp://match?to=delete', 'futbolimp://match?to=prep&fixture=<script>']) expect(parseWidgetUrl(bad)).toBeNull();
  });
  it('rota: güncel fixture → ekran; eski/oynanmış fixture → Maçlar; canlı yalnız aktifse; antrenman her zaman', () => {
    const s = mk(); const f = G.myFixture(s)!; expect(widgetRoute(s, { to: 'prep', fixture: f.id })).toBe('prematch'); expect(widgetRoute(s, { to: 'start', fixture: f.id })).toBe('prematch'); expect(widgetRoute(s, { to: 'lineups', fixture: f.id })).toBe('lineups');
    expect(widgetRoute(s, { to: 'prep', fixture: 'eski' })).toBe('matches'); expect(widgetRoute(s, { to: 'live', fixture: f.id }, false)).toBe('matches'); expect(widgetRoute(s, { to: 'live', fixture: f.id }, true)).toBe('live'); expect(widgetRoute(s, { to: 'training', fixture: '' })).toBe('training');
    (f as any).played = true; expect(widgetRoute(s, { to: 'prep', fixture: f.id })).toBe('matches');
  });
  it('Android: üç provider + alıcı dışa kapalı, widget bilgisi/preview, futbolimp şeması, eklenti kaydı', () => {
    for (const k of ['2x2', '4x2', '4x3']) { expect(man).toContain(`.Widget${k}Provider`); expect(man).toContain(`@xml/widget_info_${k}`); expect(existsSync(A + `res/layout/widget_${k}.xml`)).toBe(true); const i = readFileSync(A + `res/xml/widget_info_${k}.xml`, 'utf8'); expect(i).toContain('previewLayout'); expect(i).toContain('onResize' && 'resizeMode'); }
    expect(man).toMatch(/WidgetTickReceiver"\s+android:exported="false"/); expect(man).toMatch(/android:scheme="futbolimp" android:host="match"/); expect(act.indexOf('registerPlugin(NextMatchWidgetPlugin.class)')).toBeGreaterThan(-1);
    expect(man).not.toMatch(/SCHEDULE_EXACT_ALARM|USE_EXACT_ALARM|FOREGROUND_SERVICE/);
  });
  it('native: okuma amaçlı çizim, IMMUTABLE PendingIntent, elapsedRealtime geri sayım, API24 koruması, canlı bayat kontrolü, tek inexact alarm', () => {
    expect(ren).toContain('FLAG_IMMUTABLE'); expect(ren).toContain('SystemClock.elapsedRealtime()'); expect(ren).toMatch(/SDK_INT >= 24/); expect(ren).toContain('setChronometerCountDown'); expect(ren).toContain('Math.max(0, left)'); expect(ren).toContain('age < 120_000L'); expect(ren).toContain('am.set(AlarmManager.RTC'); expect(ren).not.toMatch(/setExact|setAlarmClock|setRepeating/);
    expect(ren).toMatch(/"login"/); expect(ren).toMatch(/"nodata"/); expect(ren).toContain('"lineups"'); expect(ren).toContain('"ready"'); expect(ren).toContain('"finished"'); expect(ren).toContain('"live"');
    expect(tick).toContain('5_000'); expect(tick).not.toMatch(/HttpURLConnection|okhttp|URL\(/);
  });
  it('eklenti: alan beyaz listesi, uzunluk sınırı, clear ile veri+arma silme, pin yalnız API26+ ve destek varsa', () => {
    expect(plug).toContain('cut(call.getString(k), 40)'); expect(plug).toContain('"wg_h.png"'); expect(plug).toMatch(/clear\(PluginCall/); expect(plug).toContain('isRequestPinAppWidgetSupported'); expect(plug).toContain('SDK_INT >= 26'); expect(plug).not.toMatch(/token|email|password/i);
  });
  it('widget oyun motoruna dokunmaz: web tarafı yalnız okuma/anlık görüntü (maç/takvim/ödül fonksiyonu çağrılmaz)', () => { const w = readFileSync('web-app/src/game/widget.ts', 'utf8'); expect(w).not.toMatch(/finishMyMatch|autoPlayDue|beginMatch|speedUpMatch|mutate\(|\.go\(|grant|reward/i); });
});

describe('V4.0.2 Akıllı toplu antrenman', () => {
  it('öneri mevkiye göre: kaleci→kaleci özelliği, forvet→bitiricilik ailesi, stoper→savunma; hepsine bitiricilik atanmaz', () => {
    const s = mk(); const by = (pos: string) => s.players.find((p) => p.position === pos);
    const gk = by('GK')!; expect(TR.recommend(gk).area).toBe('keeper');
    const kinds = new Set(s.players.filter((p) => p.position !== 'GK').map((p) => TR.recommend(p).attr)); expect(kinds.size).toBeGreaterThan(2);
    for (const p of s.players) { const r = TR.recommend(p); expect(TR.allowedAttrs(p).some((o) => o.attr === r.attr)).toBe(true); expect(TR.ATTR_AREA[r.attr]).toBe(r.area); expect(r.why.length).toBeGreaterThan(5); if (p.position === 'GK') expect(r.area).toBe('keeper'); else expect(r.area).not.toBe('keeper'); }
  });
  it('öneri belirleyici (rastgele değil) ve veriyle değişir', () => { const s = mk(); const p = s.players.find((x) => x.position === 'CB')!; const a = TR.recommend(p).attr; expect(TR.recommend(p).attr).toBe(a); const keys = TR.allowedAttrs(p).map((o) => o.attr); for (const k of keys) p.attrs[k] = 90; p.attrs[keys[2]] = 40; expect(TR.recommend(p).attr).toBe(keys[2]); });
  it('uygunluk: sakat / antrenmanda / aşırı yorgun / kilitli kadro + maçtan sonra biten antrenman engellenir', () => {
    const s = mk(); const now = Date.now(); const p = s.players.find((x) => x.position !== 'GK')!; expect(TR.eligibility(s, p, { now }).ok).toBe(true);
    expect(TR.eligibility(s, p, { now, squad: true, locked: true, kickoffAt: now + 3600_000, endAt: now + 7200_000 })).toMatchObject({ ok: false, blocked: 'lock' }); expect(TR.eligibility(s, p, { now, squad: true, locked: true, kickoffAt: now + 3 * 3600_000, endAt: now + 3600_000 }).ok).toBe(true); expect(TR.eligibility(s, p, { now, squad: true, live: true })).toMatchObject({ ok: false, blocked: 'live' });
    TR.start(s, [p.id], 'shoot', undefined, 'light', now); const e = TR.eligibility(s, p, { now }); expect(e.ok).toBe(false); expect(e.left).toBeGreaterThan(0);
    const q = s.players.find((x) => x.id !== p.id)!; (q as any).injury = { days: 3, type: 'x' }; expect(TR.eligibility(s, q, { now }).ok).toBe(false);
  });
  it('maç sonrası plan: oynanmadan başlamaz, oynanınca uygunluk yeniden doğrulanır, iki kez başlamaz, iptal edilebilir', () => {
    const s = mk(); const f = G.myFixture(s)!; const p = s.players.find((x) => x.position !== 'GK')!; const rec = TR.recommend(p); const pl = TR.schedulePlan(s, f.id, [p.id], { [p.id]: { area: rec.area, attr: rec.attr } }, 'light')!; expect(pl.status).toBe('pending');
    expect(TR.schedulePlan(s, f.id, [p.id], { [p.id]: { area: rec.area, attr: rec.attr } }, 'light')).toBeNull(); TR.runPlans(s); expect(TR.jobs(s).length).toBe(0); expect(pl.status).toBe('pending');
    (f as any).played = true; TR.runPlans(s); expect(pl.status).toBe('started'); expect(TR.jobs(s).length).toBe(1); TR.runPlans(s); expect(TR.jobs(s).length).toBe(1);
    const s2 = mk(); const f2 = G.myFixture(s2)!; const p2 = s2.players[5]; const x = TR.schedulePlan(s2, f2.id, [p2.id], {}, 'normal')!; expect(TR.cancelPlan(s2, x.id)).toBe(true); (f2 as any).played = true; TR.runPlans(s2); expect(TR.jobs(s2).length).toBe(0); expect(TR.cancelPlan(s2, x.id)).toBe(false);
  });
  it('planlayıcı kaynağı: ortak bileşen, seçili açılır, uygun olmayanlar ayrı, onayda yeniden doğrulama, çift gönderim kilidi, geri tuşu/arka plan kilidi', () => {
    const src = readFileSync('web-app/src/screens/trainPlanner.tsx', 'utf8'), tsx = readFileSync('web-app/src/screens/training.tsx', 'utf8'); expect(tsx).toContain('<TrainPlanner'); expect(src).toContain('Uygun olmayanlar'); expect(src).toContain('Durum değişti'); expect(src).toContain('busyRef.current'); expect(src).toContain("document.body.style.overflow = 'hidden'"); expect(src).toContain("addEventListener('popstate'"); expect(src).toContain('Sadece uygun yedekleri seç'); expect(src).toContain('Maç sonrasına planla'); expect(src).toContain('Antrenmanı Başlat'); expect(src).toContain('Elle yapılan');
  });

  it('Capacitor eklenti Proxy\'si Promise\'ten çıplak döndürülmez (.then hatası) ve klan onay kutusu kendi stilini kullanır', () => {
    const w = readFileSync('web-app/src/game/widget.ts', 'utf8'); expect(w).toMatch(/\{ p: registerPlugin/); expect(w).not.toMatch(/\bb\.(update|clear|status|pin)\(/);
    expect(readFileSync('web-app/src/screens/clanApplyUi.tsx', 'utf8')).toContain('cl3-ck'); expect(readFileSync('web-app/src/styles.css', 'utf8')).toContain('.cl3-ck{');
  });
});
