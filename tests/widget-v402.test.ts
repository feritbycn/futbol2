import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as G from '../web-app/src/game/state';
import { buildWidgetData, WIDGET_URL } from '../web-app/src/game/widget';
import { ingest, takeWidgetGo } from '../web-app/src/game/deepLink';

const A = 'web-app/android/app/src/main/', man = readFileSync(A + 'AndroidManifest.xml', 'utf8'), prov = readFileSync(A + 'java/com/futbolimparatorlugu/app/NextMatchWidgetProvider.java', 'utf8'), plug = readFileSync(A + 'java/com/futbolimparatorlugu/app/NextMatchWidgetPlugin.java', 'utf8'), act = readFileSync(A + 'java/com/futbolimparatorlugu/app/MainActivity.java', 'utf8');
const mk = () => G.newSave({ lang: 'tr', username: 'T', guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-1', gender: 'male', colors: ['#123456', '#ffcc00'], emblem: { shape: 1, icon: 1, pattern: 1 }, stadiumName: 'A', slogan: 'x' } } as any);

describe('V4.0.2 Sonraki maç widget', () => {
  it('kayıttan gerçek rakip/hafta/kalan süre verisi üretir; takım yoksa boş durum', () => {
    const s = mk(); const now = Date.now(); const d = buildWidgetData(s, now); expect(d.has).toBe(true); const f = G.myFixture(s)!;
    expect([d.home, d.away].sort()).toEqual([G.clubDef(s, f.home).name, G.clubDef(s, f.away).name].sort()); expect(d.mine).toBe(f.home === G.MY_ID ? 'home' : 'away'); expect(d.round).toBe(f.round);
    const e = G.nextMatchEta(s, now)!; if (e.realMs > 0) expect(Math.abs(d.kickoffMs - (now + e.realMs))).toBeLessThan(2); else expect(d.ready).toBe(true);
    expect(d.c1).toBe('#123456'); expect(buildWidgetData(null).has).toBe(false); expect(buildWidgetData({ ...(s as any), pendingClub: {} }).has).toBe(false);
  });
  it('oynanmış maçta (sezon sonu) has=false', () => { const s = mk(); const f = G.myFixture(s)!; (f as any).played = true; expect(buildWidgetData(s).has).toBe(false); });
  it('widget bağlantısı yalnız futbolimp://match olarak kabul edilir ve tek seferlik bayrak bırakır', () => {
    const store = new Map<string, string>(); (globalThis as any).sessionStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }; (globalThis as any).window = (globalThis as any).window || { dispatchEvent() { return true; } }; (globalThis as any).Event = (globalThis as any).Event || class {};
    expect(WIDGET_URL).toBe('futbolimp://match'); expect(ingest('futbolimp://match')).toBe(true); expect(takeWidgetGo()).toBe(true); expect(takeWidgetGo()).toBe(false); expect(ingest('futbolimp://evil')).toBe(false); expect(takeWidgetGo()).toBe(false);
  });
  it('Android: receiver (dışa kapalı), widget bilgisi, futbolimp şeması ve eklenti kaydı var', () => {
    expect(man).toMatch(/NextMatchWidgetProvider"\s+android:exported="false"/); expect(man).toContain('@xml/next_match_widget_info'); expect(man).toMatch(/android:scheme="futbolimp" android:host="match"/); expect(act).toContain('registerPlugin(NextMatchWidgetPlugin.class)'); expect(act.indexOf('registerPlugin')).toBeLessThan(act.indexOf('super.onCreate'));
  });
  it('widget tıklaması dahili şemayı açar, PendingIntent değişmez (IMMUTABLE), canlı geri sayım yalnız API 24+ ve <24 saatte', () => {
    expect(prov).toContain('futbolimp://match'); expect(prov).toContain('FLAG_IMMUTABLE'); expect(prov).toMatch(/SDK_INT >= 24/); expect(prov).toContain('86_400_000L'); expect(prov).toContain('setChronometerCountDown');
  });
  it('eklenti alanları sınırlar ve bilinmeyen alanları saklamaz', () => { expect(plug).toContain('cut(call.getString("home"), 40)'); expect(plug).not.toContain('getData().toString()'); expect(plug).toContain('@CapacitorPlugin(name = "NextMatchWidget")'); });
  it('widget gizli veri yazmaz (token/e-posta/para yok)', () => { const w = readFileSync('web-app/src/game/widget.ts', 'utf8'); expect(w).not.toMatch(/token|email|password|money|gems/i); });
});
